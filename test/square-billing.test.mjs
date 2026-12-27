import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { createMemoryRedis } from "../src/lib/memory-redis.mjs";
import { createWorkspace, readWorkspace, setMembership } from "../src/http/workspaces.mjs";
import {
  verifySquareWebhookSignature,
  createSquareCheckoutLink,
  applySquareWebhookEvent,
  parsePaymentNote,
} from "../src/http/square.mjs";
import { createHandler as createWebhookHandler } from "../api/billing/square/webhook.mjs";
import { createHandler as createCheckoutHandler } from "../api/billing/square/checkout.mjs";

function makeRes() {
  const out = { statusCode: 200, headers: {}, body: null };
  return {
    out,
    setHeader(k, v) { out.headers[k] = v; },
    status(c) { out.statusCode = c; return this; },
    json(b) { out.body = b; return this; },
  };
}

test("square: HMAC signature verification fails closed on tamper or missing key", () => {
  const key = "whsec_test_key_123";
  const url = "https://logmem.si/api/billing/square/webhook";
  const body = JSON.stringify({ event_id: "ev_1", type: "subscription.created" });
  const sig = crypto.createHmac("sha256", key).update(`${url}${body}`, "utf8").digest("base64");

  assert.equal(verifySquareWebhookSignature({ rawBody: body, signatureHeader: sig, notificationUrl: url, signatureKey: key }), true);
  assert.equal(verifySquareWebhookSignature({ rawBody: body + " ", signatureHeader: sig, notificationUrl: url, signatureKey: key }), false);
  assert.equal(verifySquareWebhookSignature({ rawBody: body, signatureHeader: sig, notificationUrl: url, signatureKey: "" }), false);
});

test("square: webhook handler fails closed (503) without key and (401) on bad signature", async () => {
  const hNoKey = createWebhookHandler({ env: {} });
  const r1 = makeRes();
  await hNoKey({ method: "POST", headers: {}, rawBody: "{}" }, r1);
  assert.equal(r1.out.statusCode, 503);

  const hWithKey = createWebhookHandler({ env: { SQUARE_WEBHOOK_SIGNATURE_KEY: "sec_1" } });
  const r2 = makeRes();
  await hWithKey({ method: "POST", headers: { host: "logmem.si", "x-square-hmacsha256-signature": "bad" }, rawBody: "{}" }, r2);
  assert.equal(r2.out.statusCode, 401);
});

test("square: checkout link enforces manage role and sends expected Square payload", async () => {
  const redis = createMemoryRedis();
  const { workspace } = await createWorkspace(
    { userId: "user_owner123456", name: "Acme", firstSpaceName: "General", requestId: "req_square_test_1" },
    { redis },
  );

  let captured = null;
  const mockFetch = async (url, init) => {
    captured = { url, body: JSON.parse(init.body) };
    return {
      ok: true,
      json: async () => ({ payment_link: { id: "pl_1", url: "https://square.link/u/test", order_id: "ord_1" } }),
    };
  };

  const env = {
    SQUARE_ACCESS_TOKEN: "sq_tok_test",
    SQUARE_LOCATION_ID: "loc_test",
    SQUARE_PLAN_PRO_ANNUAL: "plan_pro_yr",
  };

  await assert.rejects(
    () => createSquareCheckoutLink({ workspaceId: workspace.id, userId: "user_stranger123", plan: "pro", interval: "annual" }, { redis, env, fetch: mockFetch }),
    (e) => e.status === 403,
  );

  const out = await createSquareCheckoutLink(
    { workspaceId: workspace.id, userId: "user_owner123456", email: "o@acme.test", plan: "pro", interval: "annual" },
    { redis, env, fetch: mockFetch },
  );
  assert.equal(out.ok, true);
  assert.equal(out.url, "https://square.link/u/test");
  assert.equal(captured.body.checkout_options.subscription_plan_id, "plan_pro_yr");
  // Square: exactly one of quick_pay/order; no top-level location_id; price matches the plan variation.
  assert.equal(captured.body.location_id, undefined);
  assert.equal(captured.body.order, undefined);
  assert.deepEqual(captured.body.quick_pay, {
    name: "LogMem Pro (annual)",
    price_money: { amount: 49200, currency: "USD" },
    location_id: "loc_test",
  });
  assert.deepEqual(parsePaymentNote(captured.body.payment_note), { workspaceId: workspace.id, plan: "pro", interval: "annual" });
});

test("square: only an owner or an admin of the workspace opens a checkout, and Square hears nothing from others", async () => {
  const redis = createMemoryRedis();
  const owner = "user_owner123456";
  const { workspace, space } = await createWorkspace({ userId: owner, name: "Acme", firstSpaceName: "General", requestId: "req_square_role_1" }, { redis });
  await createWorkspace({ userId: "user_elsewhere12", name: "Other", firstSpaceName: "General", requestId: "req_square_role_2" }, { redis });
  const members = {
    user_admin123456: ["admin", { role: "editor", canApprove: false }],
    user_editor12345: ["contributor", { role: "editor", canApprove: false }],
    user_approver123: ["contributor", { role: "editor", canApprove: true }],
    user_viewer12345: ["viewer", { role: "viewer", canApprove: false }],
  };
  let n = 0;
  for (const [userId, [role, access]] of Object.entries(members)) {
    await setMembership({ actorId: owner, workspaceId: workspace.id, userId, role, spaces: { [space.id]: access }, requestId: `req_square_member_${++n}` }, { redis });
  }
  let square = 0;
  const env = { LOGMEM_CUSTOMER_DASHBOARD: "1", SQUARE_ACCESS_TOKEN: "sq_tok_test", SQUARE_LOCATION_ID: "loc_test", SQUARE_PLAN_PRO_MONTHLY: "plan_pro_mo" };
  const fetch = async () => { square++; return { ok: true, json: async () => ({ payment_link: { id: "pl_1", url: "https://square.link/u/test" } }) }; };
  const open = async (userId) => {
    square = 0;
    const res = makeRes();
    const handler = createCheckoutHandler({ env, redis, fetch, session: async () => ({ status: "signed-in", userId }) });
    await handler({ method: "POST", url: "/api/billing/square/checkout", headers: { host: "logmem.si" }, body: { workspaceId: workspace.id, plan: "pro", interval: "monthly", requestId: "req_square_open" } }, res);
    return [res.out.statusCode, res.out.body.error ?? res.out.body.url, square];
  };
  for (const userId of [owner, "user_admin123456"]) assert.deepEqual(await open(userId), [200, "https://square.link/u/test", 1], userId);
  for (const userId of ["user_editor12345", "user_approver123", "user_viewer12345", "user_elsewhere12", "user_stranger123"]) {
    assert.deepEqual(await open(userId), [403, "forbidden", 0], userId);
  }
});

test("square: webhook updates workspace plan, handles past_due/canceled, and deduplicates replays", async () => {
  const redis = createMemoryRedis();
  const { workspace } = await createWorkspace(
    { userId: "user_beta123456", name: "BetaCo", firstSpaceName: "General", requestId: "req_square_test_2" },
    { redis },
  );

  const ev1 = {
    event_id: "ev_sub_1",
    type: "subscription.created",
    data: { object: { subscription: { id: "sub_99", customer_id: "cust_99", status: "ACTIVE", note: `logmem:${workspace.id}:dev:monthly` } } },
  };
  const r1 = await applySquareWebhookEvent(ev1, { redis });
  assert.equal(r1.plan, "dev");
  assert.equal(r1.billingStatus, "active");

  const dup = await applySquareWebhookEvent(ev1, { redis });
  assert.equal(dup.duplicate, true);

  const evFail = {
    event_id: "ev_inv_fail",
    type: "invoice.scheduled_charge_failed",
    data: { object: { invoice: { subscription_id: "sub_99", customer_id: "cust_99" } } },
  };
  const r2 = await applySquareWebhookEvent(evFail, { redis });
  assert.equal(r2.billingStatus, "past_due");
  assert.equal(r2.plan, "dev");

  const evCancel = {
    event_id: "ev_sub_cancel",
    type: "subscription.updated",
    data: { object: { subscription: { id: "sub_99", status: "CANCELED" } } },
  };
  const r3 = await applySquareWebhookEvent(evCancel, { redis });
  assert.equal(r3.billingStatus, "canceled");
  assert.equal(r3.plan, "free");

  const { w } = await readWorkspace(redis, workspace.id);
  assert.equal(w.plan, "free");
  assert.equal(w.externalSubscriptionId, "sub_99");
});


test("square: real event flow binds via payment note, then subscription and invoice by customer", async () => {
  const redis = createMemoryRedis();
  const { workspace } = await createWorkspace(
    { userId: "user_flow1234567", name: "FlowCo", firstSpaceName: "General", requestId: "req_square_test_flow" },
    { redis },
  );
  const note = `logmem:${workspace.id}:pro:monthly`;

  // Payment pending: binds the customer, does not change the plan.
  const p0 = await applySquareWebhookEvent(
    { event_id: "ev_pay_0", type: "payment.created", data: { object: { payment: { id: "pay_1", status: "APPROVED", customer_id: "cust_f", order_id: "ord_f", note } } } },
    { redis },
  );
  assert.equal(p0.ignored, true);
  assert.equal(p0.reason, "payment_not_completed");
  assert.equal((await readWorkspace(redis, workspace.id)).w.plan || "free", "free");

  // Payment completed: plan becomes pro. The payment id is not stored as a subscription id.
  const p1 = await applySquareWebhookEvent(
    { event_id: "ev_pay_1", type: "payment.updated", data: { object: { payment: { id: "pay_1", status: "COMPLETED", customer_id: "cust_f", order_id: "ord_f", note } } } },
    { redis },
  );
  assert.equal(p1.plan, "pro");
  assert.equal(p1.billingStatus, "active");
  assert.equal((await readWorkspace(redis, workspace.id)).w.externalSubscriptionId ?? null, null);

  // subscription.created carries no note: it must bind by customer_id.
  const s1 = await applySquareWebhookEvent(
    { event_id: "ev_sub_f", type: "subscription.created", data: { object: { subscription: { id: "sub_f", customer_id: "cust_f", status: "ACTIVE" } } } },
    { redis },
  );
  assert.equal(s1.applied, true);
  assert.equal(s1.plan, "pro");
  assert.equal((await readWorkspace(redis, workspace.id)).w.externalSubscriptionId, "sub_f");

  // Later invoice failure binds by subscription id.
  const i1 = await applySquareWebhookEvent(
    { event_id: "ev_inv_f", type: "invoice.scheduled_charge_failed", data: { object: { invoice: { id: "inv_f", subscription_id: "sub_f", primary_recipient: { customer_id: "cust_f" } } } } },
    { redis },
  );
  assert.equal(i1.billingStatus, "past_due");
});
