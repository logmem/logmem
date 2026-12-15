// POST /api/onboarding/waitlist {email, agents, plan, attribution, website?} -> {ok:true}
//
// The LogMem Cloud waitlist. Hosted spaces and billing don't exist yet, so
// this is the whole Cloud path for now.
//
// Storage is in src/http/waitlist-store.mjs: one row per canonical email with
// no expiry and no cap, written with SET NX so no global lock is needed. Every
// sign-up is also added to a stream that is never trimmed, and, when a Blob
// store is connected (BLOB_READ_WRITE_TOKEN), written as one private JSON
// file. A failed copy never fails the sign-up.
//
// Abuse limits: body at most 2 KB; email shape-checked, trimmed, lowercased
// and at most 254 chars; Gmail local-part dots and plus-tags collapse for the
// storage key; agents an integer 1-10000 (else null); plan from the pricing
// ladder (else null); attribution cut and cleaned, never a reason to refuse;
// honeypot field "website" silently accepted with no write; 5 requests per IP
// per 10 minutes (lm:onboard:rl:wl:{ip}). New sign-ups stay pending until the
// confirm-link email is clicked; welcome mail sends only after confirm.
// The reply is always {ok:true} on success and never says whether the email
// was already on the list.

import { createHash, randomBytes } from "node:crypto";
import {
  serverRedis,
  readJsonBody,
  BodyError,
  noStore,
  methodNotAllowed,
  clientIp,
  rateLimit,
  WAITLIST_RATE_LIMIT,
  WAITLIST_RATE_WINDOW_S,
  UNAVAILABLE,
  KEYS,
} from "../../src/http/onboarding.mjs";
import { saveSignup, envBlobPut, saveConfirmToken } from "../../src/http/waitlist-store.mjs";
import { logRequest, sendServerError } from "../../src/http/log.mjs";
import { sendWaitlistConfirmRequest } from "../../src/http/waitlist-email.mjs";

export const config = { runtime: "nodejs", maxDuration: 10 };

const ROUTE = "/api/onboarding/waitlist";
export const MAX_BODY = 2048;
export const PLANS = ["free", "dev", "pro", "team", "agency", "enterprise"];
export const AUDIENCES = ["agent_fleet", "business_ai", "agency_clients"];
// Kept for importers. The waitlist no longer has a cap or an expiry.
export const WAITLIST_MAX = 10000;
export const WAITLIST_TTL_S = 180 * 24 * 60 * 60;
export const CONFIRM_TTL_S = 7 * 24 * 60 * 60;
// A pending address gets at most one confirm-link mail per day, however many
// times the form is sent for it. This is what stops repeat-submit bots from
// spending the shared Resend daily quota.
export const CONFIRM_RESEND_COOLDOWN_S = 24 * 60 * 60;
const FIELD_RE = /^[0-9a-f]{64}$/;
const EMAIL_RE = /^[^\s@<>()[\]\\,;:"]{1,64}@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;
const GMAIL_DOMAINS = new Set(["gmail.com", "googlemail.com"]);

/** Lowercased, trimmed email if it has a plausible shape, else null. */
export function normalizeEmail(v) {
  if (typeof v !== "string") return null;
  const e = v.trim().toLowerCase();
  if (e.length > 254 || !EMAIL_RE.test(e)) return null;
  if (!/\.[a-z]{2,}$/.test(e)) return null; // TLD of letters
  return e;
}

/**
 * Canonical address for uniqueness. Gmail and Googlemail drop local-part
 * dots and plus-tags, and map googlemail.com to gmail.com. Other domains
 * stay as normalizeEmail left them.
 */
export function canonicalEmail(email) {
  if (typeof email !== "string" || !email.includes("@")) return email;
  const lowered = email.trim().toLowerCase();
  const at = lowered.lastIndexOf("@");
  let local = lowered.slice(0, at);
  let domain = lowered.slice(at + 1);
  if (GMAIL_DOMAINS.has(domain)) {
    const plus = local.indexOf("+");
    if (plus >= 0) local = local.slice(0, plus);
    local = local.replace(/\./g, "");
    domain = "gmail.com";
  }
  return `${local}@${domain}`;
}

export const emailKey = (email) => createHash("sha256").update(canonicalEmail(email)).digest("hex");

function cleanAgents(v) {
  const n = Number(v);
  return Number.isInteger(n) && n >= 1 && n <= 10000 ? n : null;
}

/** True when the honeypot field was filled (bot signal). */
export function honeypotFilled(body) {
  if (!body || typeof body !== "object") return false;
  const v = body.website;
  return typeof v === "string" && v.trim().length > 0;
}

function mintConfirmToken() {
  const token = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  return { token, tokenHash };
}

function publicOrigin(env = process.env) {
  const fromEnv = env.WAITLIST_PUBLIC_ORIGIN || env.LOGMEM_PUBLIC_ORIGIN;
  if (typeof fromEnv === "string" && /^https?:\/\//i.test(fromEnv.trim())) {
    return fromEnv.trim().replace(/\/$/, "");
  }
  if (typeof env.VERCEL_PROJECT_PRODUCTION_URL === "string" && env.VERCEL_PROJECT_PRODUCTION_URL.trim()) {
    return `https://${env.VERCEL_PROJECT_PRODUCTION_URL.trim().replace(/^https?:\/\//i, "")}`;
  }
  return "https://logmem.si";
}

/**
 * `blobPut` left undefined means: use the deployment's Blob store when one is
 * connected. Tests pass a fake, or null for none.
 */
export function createHandler({
  redis: getRedis = () => serverRedis(),
  now = () => Date.now(),
  blobPut,
  log,
  env = process.env,
  sendConfirmRequest = sendWaitlistConfirmRequest,
  // Legacy inject name used by older tests; treated as confirm-request mail.
  sendConfirmation,
} = {}) {
  const sendRequest = sendConfirmation || sendConfirmRequest;
  return async function handler(req, res) {
    const t0 = performance.now();
    noStore(res);
    const done = (status, body) => {
      res.status(status).json(body);
      logRequest({ route: ROUTE, method: req.method, ms: performance.now() - t0, ok: status < 400, status }, log ? { sink: log } : {});
    };
    if (req.method !== "POST") return methodNotAllowed(res, "POST");
    const redis = getRedis();
    if (!redis) return done(503, { error: UNAVAILABLE });
    try {
      const rl = await rateLimit(redis, clientIp(req), {
        bucket: "wl",
        limit: WAITLIST_RATE_LIMIT,
        windowS: WAITLIST_RATE_WINDOW_S,
      });
      if (rl.degraded) {
        logRequest(
          { route: ROUTE, method: req.method, ok: true, status: "degraded", reason: "rate_limit_degraded" },
          log ? { sink: log } : {},
        );
      }
      if (!rl.ok) {
        res.setHeader("Retry-After", String(WAITLIST_RATE_WINDOW_S));
        return done(429, { error: "too many requests" });
      }
      let body;
      try {
        body = readJsonBody(req, MAX_BODY);
      } catch (e) {
        if (e instanceof BodyError) return done(e.status, { error: e.message });
        throw e;
      }
      // Honeypot: look filled-in to bots, silent success, no store, no mail.
      if (honeypotFilled(body)) return done(200, { ok: true });
      const email = normalizeEmail(body.email);
      if (!email) return done(400, { error: "enter a valid email address" });
      const field = emailKey(email);
      if (!FIELD_RE.test(field)) return done(400, { error: "enter a valid email address" });

      // Already confirmed: do not re-open pending or re-mail welcome here.
      let statusNow = "pending";
      try {
        const prevRaw = await redis("GET", KEYS.waitlistEntry(field));
        const prev = prevRaw ? JSON.parse(prevRaw) : null;
        // Rows from before double opt-in have no status: they count as confirmed.
        if (prev && prev.status !== "pending") statusNow = "confirmed";
      } catch {
        /* keep pending */
      }

      // A pending address gets one confirm-link mail per cooldown window.
      let mayMail = false;
      if (statusNow === "pending") {
        try {
          mayMail = (await redis("SET", KEYS.waitlistConfirmSent(field), "1", "NX", "EX", String(CONFIRM_RESEND_COOLDOWN_S))) === "OK";
        } catch {
          mayMail = false;
        }
      }

      const { token, tokenHash } = mintConfirmToken();
      const saved = await saveSignup(redis, {
        email,
        hashEmail: canonicalEmail(email),
        agents: cleanAgents(body.agents),
        plan: PLANS.includes(body.plan) ? body.plan : null,
        audience: AUDIENCES.includes(body.audience) ? body.audience : null,
        attribution: body.attribution,
        status: "pending",
        // Only a mailed token becomes the row's live link.
        confirmHash: mayMail ? tokenHash : null,
        now: now(),
        blobPut: blobPut === undefined ? envBlobPut() : blobPut,
        log,
      });
      if (statusNow === "pending" && !mayMail) {
        logRequest({ route: ROUTE, ok: true, event: "waitlist_confirm_cooldown", created: saved.created }, log ? { sink: log } : {});
      }

      if (mayMail) {
        try {
          await saveConfirmToken(redis, { tokenHash, emailHash: field, ttlS: CONFIRM_TTL_S });
        } catch {
          logRequest({ route: ROUTE, ok: false, err: "confirm token copy failed" }, log ? { sink: log } : {});
        }
        const link = `${publicOrigin(env)}/api/onboarding/waitlist/confirm?token=${encodeURIComponent(token)}`;
        try {
          const mail = await sendRequest(email, { link, env });
          logRequest({ route: ROUTE, ok: mail.sent, event: "waitlist_confirm_request", status: mail.status ?? mail.reason ?? null }, log ? { sink: log } : {});
        } catch {
          logRequest({ route: ROUTE, ok: false, err: "waitlist confirm request failed" }, log ? { sink: log } : {});
        }
      } else if (statusNow !== "pending") {
        // Confirmed repeat: no new welcome mail on this path.
        logRequest({ route: ROUTE, ok: true, event: "waitlist_already_confirmed", created: saved.created }, log ? { sink: log } : {});
      }
      return done(200, { ok: true });
    } catch (e) {
      sendServerError(res, ROUTE, e, log ? { sink: log } : {});
    }
  };
}

export default createHandler();
