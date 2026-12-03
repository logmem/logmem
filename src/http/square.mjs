// square.mjs — Square Checkout Payment Links + Subscriptions webhook control plane.
// Server-side only; never logs or returns access tokens or signature keys.

import crypto from "node:crypto";
import { planFor } from "../../cloud/tenants/index.mjs";
import { getSecret } from "../lib/secrets.mjs";
import { customerRedis } from "./jail.mjs";
import {
  readWorkspace,
  commitWorkspace,
  membership,
  canManage,
} from "./workspaces.mjs";

export const SQUARE_PLANS = new Set(["dev", "pro", "team", "scale"]);
export const SQUARE_INTERVALS = new Set(["monthly", "annual"]);
const EVENT_DEDUP_TTL_SEC = 60 * 60 * 24 * 7;
const ADMIN_AUDIT_KEY = "lm:admin:audit";

function squareError(code, status, message) {
  const err = new Error(message || code);
  err.code = code;
  err.status = status;
  return err;
}

export function squareBaseUrl(env = process.env) {
  return String(env.SQUARE_ENV || "").trim().toLowerCase() === "sandbox"
    ? "https://connect.squareupsandbox.com"
    : "https://connect.squareup.com";
}

export function squarePlanVariationId(plan, interval, env = process.env) {
  const p = String(plan || "").trim().toLowerCase();
  const i = String(interval || "monthly").trim().toLowerCase();
  if (!SQUARE_PLANS.has(p)) {
    throw squareError("invalid_plan", 400, `Unsupported checkout plan: ${plan}`);
  }
  if (!SQUARE_INTERVALS.has(i)) {
    throw squareError("invalid_interval", 400, `Unsupported billing interval: ${interval}`);
  }
  const key = `SQUARE_PLAN_${p.toUpperCase()}_${i.toUpperCase()}`;
  const id = String(env[key] || "").trim();
  if (!id) {
    throw squareError("square_plan_unconfigured", 503, `Missing Square plan variation: ${key}`);
  }
  return { plan: p, interval: i, variationId: id };
}

/**
 * Verifies Square's x-square-hmacsha256-signature header:
 * Base64(HMAC-SHA256(signatureKey, notificationUrl + rawBody)).
 */
export function verifySquareWebhookSignature({
  rawBody,
  signatureHeader,
  notificationUrl,
  signatureKey,
}) {
  if (!signatureKey || !signatureHeader || !notificationUrl || typeof rawBody !== "string") {
    return false;
  }
  const expected = crypto
    .createHmac("sha256", signatureKey)
    .update(`${notificationUrl}${rawBody}`, "utf8")
    .digest("base64");
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(String(signatureHeader).trim(), "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function parsePaymentNote(note) {
  const m = String(note || "").trim().match(/^logmem:([a-zA-Z0-9_-]+):(dev|pro|team|scale):(monthly|annual)$/);
  if (!m) return null;
  return { workspaceId: m[1], plan: m[2], interval: m[3] };
}

export async function createSquareCheckoutLink(
  { workspaceId, userId, email, plan, interval = "monthly", origin = "https://logmem.si", idempotencyKey },
  deps = {},
) {
  const env = deps.env || process.env;
  const redis = deps.redis || customerRedis(env);
  const fetchFn = deps.fetch || globalThis.fetch;

  if (!workspaceId) throw squareError("missing_workspace_id", 400, "workspaceId is required");
  if (!userId) throw squareError("sign_in_required", 401, "Sign in required");

  const accessToken = String(getSecret("SQUARE_ACCESS_TOKEN", env) || "").trim();
  const locationId = String(env.SQUARE_LOCATION_ID || "").trim();
  if (!accessToken || !locationId) {
    throw squareError("square_unconfigured", 503, "Square checkout is not configured");
  }

  const { w } = await readWorkspace(redis, workspaceId);
  try {
    canManage(w, userId);
  } catch {
    throw squareError("forbidden", 403, "Owner or admin access required to manage billing");
  }

  const { plan: cleanPlan, interval: cleanInterval, variationId } = squarePlanVariationId(plan, interval, env);
  const cleanOrigin = String(origin || "https://logmem.si").replace(/\/+$/, "");
  const redirectUrl = `${cleanOrigin}/app?billing=success&plan=${encodeURIComponent(cleanPlan)}`;
  const paymentNote = `logmem:${w.id}:${cleanPlan}:${cleanInterval}`;

  const payload = {
    idempotency_key: idempotencyKey || crypto.randomUUID(),
    description: `LogMem ${planFor(cleanPlan).name || cleanPlan} (${cleanInterval})`,
    checkout_options: {
      redirect_url: redirectUrl,
      ask_for_shipping_address: false,
      subscription_plan_id: variationId,
    },
    payment_note: paymentNote,
    ...(email ? { pre_populated_data: { buyer_email: String(email).trim() } } : {}),
  };

  const resp = await fetchFn(`${squareBaseUrl(env)}/v2/online-checkout/payment-links`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
      "Square-Version": "2024-11-20",
    },
    body: JSON.stringify({ ...payload, location_id: locationId }),
  });

  if (!resp.ok) {
    throw squareError("square_checkout_failed", 502, `Square returned ${resp.status}`);
  }

  const data = await resp.json();
  const link = data?.payment_link;
  if (!link?.url) {
    throw squareError("square_checkout_invalid", 502, "Square did not return a checkout URL");
  }

  if (link.order_id) {
    await redis(
      "SET",
      `lm:square:order:${link.order_id}`,
      JSON.stringify({ workspaceId: w.id, plan: cleanPlan, interval: cleanInterval }),
      "EX",
      EVENT_DEDUP_TTL_SEC,
    );
  }

  return {
    ok: true,
    url: link.url,
    paymentLinkId: link.id || null,
    orderId: link.order_id || null,
    plan: cleanPlan,
    interval: cleanInterval,
  };
}

function mapSquareStatus(type, objStatus) {
  const s = String(objStatus || "").toUpperCase();
  if (type === "invoice.payment_failed" || s === "PAST_DUE" || s === "UNPAID") return "past_due";
  if (s === "CANCELED" || s === "DEACTIVATED") return "canceled";
  if (s === "ACTIVE" || type === "invoice.payment_made" || type === "subscription.created") return "active";
  return null;
}

export async function applySquareWebhookEvent(event, deps = {}) {
  const env = deps.env || process.env;
  const redis = deps.redis || customerRedis(env);
  const now = deps.now || Date.now;
  const eventId = String(event?.event_id || "").trim();
  const type = String(event?.type || "").trim();

  if (!eventId || !type) {
    throw squareError("invalid_event", 400, "Missing event_id or type");
  }

  const dedupKey = `lm:square:event:${eventId}`;
  const claimed = await redis("SET", dedupKey, String(now()), "NX", "EX", EVENT_DEDUP_TTL_SEC);
  if (claimed !== "OK") {
    return { ok: true, duplicate: true, eventId, type };
  }

  const obj = event?.data?.object?.subscription || event?.data?.object?.invoice || event?.data?.object || {};
  const subId = String(obj.id || obj.subscription_id || "").trim() || null;
  const custId = String(obj.customer_id || obj.primary_recipient?.customer_id || "").trim() || null;
  const noteMeta = parsePaymentNote(obj.note || obj.payment_note || obj.description || "");

  let meta = noteMeta;
  if (!meta && subId) {
    const rawSub = await redis("GET", `lm:square:sub:${subId}`);
    if (rawSub) {
      try {
        meta = JSON.parse(rawSub);
      } catch {
        meta = null;
      }
    }
  }
  if (!meta && obj.order_id) {
    const rawOrder = await redis("GET", `lm:square:order:${obj.order_id}`);
    if (rawOrder) {
      try {
        meta = JSON.parse(rawOrder);
      } catch {
        meta = null;
      }
    }
  }

  if (!meta?.workspaceId) {
    return { ok: true, ignored: true, reason: "no_workspace_binding", eventId, type };
  }

  const { w } = await readWorkspace(redis, meta.workspaceId);
  const nextStatus = mapSquareStatus(type, obj.status) || w.billingStatus || "active";
  const nextPlan = nextStatus === "canceled" ? "free" : (meta.plan ? planFor(meta.plan).id : w.plan || "free");

  const ts = now();
  const auditEntry = {
    at: ts,
    actor: "square:webhook",
    action: `square_${type.replace(/\./g, "_")}`,
    workspaceId: w.id,
    workspaceName: w.name,
    before: { plan: w.plan || "free", billingStatus: w.billingStatus || "active" },
    after: { plan: nextPlan, billingStatus: nextStatus },
    eventId,
  };
  const updated = {
    ...w,
    version: (w.version || 1) + 1,
    plan: nextPlan,
    billingStatus: nextStatus,
    externalCustomerId: custId || w.externalCustomerId || null,
    externalSubscriptionId: subId || w.externalSubscriptionId || null,
    billingUpdatedAt: ts,
    billingUpdatedBy: "user_squarewebhook",
    audit: [...(w.audit || []), auditEntry],
  };

  const reqId = `sq_${eventId.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 64).padEnd(8, "0")}`;
  await commitWorkspace(
    {
      before: w,
      after: updated,
      userId: "user_squarewebhook",
      requestId: reqId,
      operation: "square_billing_update",
      fingerprint: JSON.stringify({ workspaceId: w.id, nextPlan, nextStatus, subId, custId }),
      result: { ok: true, workspaceId: w.id, plan: nextPlan, billingStatus: nextStatus },
    },
    { redis },
  );
  if (subId) {
    await redis(
      "SET",
      `lm:square:sub:${subId}`,
      JSON.stringify({ workspaceId: w.id, plan: meta.plan || nextPlan, interval: meta.interval || "monthly" }),
    );
  }

  return {
    ok: true,
    applied: true,
    eventId,
    type,
    workspaceId: w.id,
    plan: updated.plan,
    billingStatus: updated.billingStatus,
  };
}
