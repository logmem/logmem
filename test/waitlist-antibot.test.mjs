// Waitlist anti-bot: honeypot, Gmail canonical keys, tighter IP limit, double opt-in.
import { test } from "node:test";
import assert from "node:assert/strict";
import { oauthRedis, mockRes, mockReq } from "./oauth-helpers.mjs";
import {
  createHandler,
  emailKey,
  canonicalEmail,
  normalizeEmail,
  honeypotFilled,
} from "../api/onboarding/waitlist.mjs";
import { createHandler as createConfirmHandler } from "../api/onboarding/waitlist/confirm.mjs";
import { KEYS, WAITLIST_RATE_LIMIT } from "../src/http/onboarding.mjs";

const quiet = () => {};
const call = async (handler, opts) => {
  const res = mockRes();
  await handler(mockReq(opts), res);
  const raw = res.body;
  const ct = String(res.headers["content-type"] || "");
  let body;
  if (typeof raw === "string" && ct.includes("application/json")) {
    body = JSON.parse(raw);
  } else if (typeof raw === "string" && raw.trim().startsWith("{")) {
    try { body = JSON.parse(raw); } catch { body = undefined; }
  }
  return { status: res.statusCode, body, headers: res.headers, raw };
};
const post = (handler, body, ip = "203.0.113.88") =>
  call(handler, { method: "POST", body, headers: { "x-forwarded-for": ip } });

test("canonicalEmail collapses Gmail dots, plus-tags, and googlemail", () => {
  assert.equal(canonicalEmail("j.c.h.ung82.74+x@gmail.com"), "jchung8274@gmail.com");
  assert.equal(canonicalEmail("Ada.Lovelace@googlemail.com"), "adalovelace@gmail.com");
  assert.equal(canonicalEmail("a.b@example.com"), "a.b@example.com");
  assert.equal(emailKey("j.c.h@gmail.com"), emailKey("jch@gmail.com"));
});

test("honeypotFilled detects a filled website field", () => {
  assert.equal(honeypotFilled({ website: "http://spam.test" }), true);
  assert.equal(honeypotFilled({ website: "  " }), false);
  assert.equal(honeypotFilled({ email: "a@b.co" }), false);
});

test("honeypot filled: 200 ok, no store, no mail", async () => {
  const redis = oauthRedis();
  let mailed = 0;
  const h = createHandler({
    redis: () => redis,
    log: quiet,
    blobPut: null,
    sendConfirmRequest: async () => {
      mailed += 1;
      return { sent: true, status: 201 };
    },
  });
  const r = await post(h, { email: "bot@example.com", website: "https://spam.test" });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { ok: true });
  assert.equal([...redis.data.keys()].filter((k) => k.includes("waitlist:")).length, 0);
  assert.equal(mailed, 0);
});

test("Gmail aliases share one waitlist row", async () => {
  const redis = oauthRedis();
  const h = createHandler({
    redis: () => redis,
    log: quiet,
    blobPut: null,
    now: () => 1000,
    sendConfirmRequest: async () => ({ sent: true, status: 201 }),
  });
  assert.equal((await post(h, { email: "j.c.h.ung@gmail.com" }, "198.51.100.10")).status, 200);
  assert.equal((await post(h, { email: "jchung+tag@gmail.com" }, "198.51.100.11")).status, 200);
  const keys = [...redis.data.keys()].filter((k) => /^lm:onboard:waitlist:[0-9a-f]{64}$/.test(k));
  assert.equal(keys.length, 1);
  const row = JSON.parse(redis.data.get(keys[0]).value);
  assert.equal(row.count, 2);
  assert.equal(row.hash, emailKey("jchung@gmail.com"));
});

test("signup stores pending and sends confirm-request, not welcome", async () => {
  const redis = oauthRedis();
  const seen = [];
  const h = createHandler({
    redis: () => redis,
    log: quiet,
    blobPut: null,
    now: () => 2000,
    env: { WAITLIST_PUBLIC_ORIGIN: "https://logmem.si" },
    sendConfirmRequest: async (email, opts) => {
      seen.push({ email, link: opts.link });
      return { sent: true, status: 201 };
    },
  });
  const r = await post(h, { email: "  MixedCase@Example.COM  " }, "198.51.100.20");
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { ok: true });
  assert.equal(seen.length, 1);
  assert.equal(seen[0].email, "mixedcase@example.com");
  assert.match(seen[0].link, /^https:\/\/logmem\.si\/api\/onboarding\/waitlist\/confirm\?token=/);
  const row = JSON.parse(redis.data.get(KEYS.waitlistEntry(emailKey("mixedcase@example.com"))).value);
  assert.equal(row.status, "pending");
  assert.ok(row.confirm_hash);
});

test("confirm link marks confirmed and sends welcome once", async () => {
  const redis = oauthRedis();
  let token = null;
  const signup = createHandler({
    redis: () => redis,
    log: quiet,
    blobPut: null,
    now: () => 3000,
    env: { WAITLIST_PUBLIC_ORIGIN: "https://logmem.si" },
    sendConfirmRequest: async (_email, opts) => {
      token = new URL(opts.link).searchParams.get("token");
      return { sent: true, status: 201 };
    },
  });
  assert.equal((await post(signup, { email: "confirm-me@example.com" }, "198.51.100.30")).status, 200);
  assert.ok(token);

  const welcomes = [];
  const confirm = createConfirmHandler({
    redis: () => redis,
    log: quiet,
    now: () => 4000,
    sendConfirmation: async (email) => {
      welcomes.push(email);
      return { sent: true, status: 201 };
    },
  });
  const first = await call(confirm, {
    method: "GET",
    url: `/api/onboarding/waitlist/confirm?token=${encodeURIComponent(token)}`,
  });
  assert.equal(first.status, 200);
  assert.match(first.raw, /You are on the waitlist/);
  assert.deepEqual(welcomes, ["confirm-me@example.com"]);
  const row = JSON.parse(redis.data.get(KEYS.waitlistEntry(emailKey("confirm-me@example.com"))).value);
  assert.equal(row.status, "confirmed");
  assert.equal(row.confirm_hash, undefined);

  const second = await call(confirm, {
    method: "GET",
    url: `/api/onboarding/waitlist/confirm?token=${encodeURIComponent(token)}`,
  });
  assert.equal(second.status, 200, "confirm link stays idempotent");
  assert.equal(welcomes.length, 1, "welcome mail sends only once");
});

test("waitlist rate limit is 5 per window", () => {
  assert.equal(WAITLIST_RATE_LIMIT, 5);
});

test("normalizeEmail still rejects junk", () => {
  assert.equal(normalizeEmail("not-an-email"), null);
  assert.equal(normalizeEmail("a@b"), null);
});

test("repeat sign-ups of one pending address send one confirm mail per day", async () => {
  const redis = oauthRedis();
  let mailed = 0;
  const h = createHandler({
    redis: () => redis,
    log: quiet,
    blobPut: null,
    sendConfirmRequest: async () => {
      mailed += 1;
      return { sent: true, status: 201 };
    },
  });
  // The Dec 2026 bot pattern: the same address four times in about 15 seconds.
  for (let i = 0; i < 4; i += 1) {
    const r = await post(h, { email: "victim@example.com" });
    assert.equal(r.status, 200);
    assert.deepEqual(r.body, { ok: true });
  }
  assert.equal(mailed, 1);
  // Dot variants of one Gmail address share the same cooldown.
  await post(h, { email: "a.b.c@gmail.com" }, "198.51.100.7");
  await post(h, { email: "abc@gmail.com" }, "198.51.100.8");
  assert.equal(mailed, 2);
});

test("the first mailed link still confirms after bot repeats", async () => {
  const redis = oauthRedis();
  const links = [];
  const h = createHandler({
    redis: () => redis,
    log: quiet,
    blobPut: null,
    sendConfirmRequest: async (_email, { link }) => {
      links.push(link);
      return { sent: true, status: 201 };
    },
  });
  for (let i = 0; i < 4; i += 1) await post(h, { email: "real.person@example.com" });
  assert.equal(links.length, 1);
  let welcomed = 0;
  const confirm = createConfirmHandler({
    redis: () => redis,
    log: quiet,
    sendConfirmation: async () => {
      welcomed += 1;
      return { sent: true, status: 201 };
    },
  });
  const token = new URL(links[0]).searchParams.get("token");
  const r = await call(confirm, { method: "GET", url: `/api/onboarding/waitlist/confirm?token=${encodeURIComponent(token)}` });
  assert.equal(r.status, 200);
  assert.equal(welcomed, 1);
});

test("a stored row from before double opt-in gets no confirm mail on repeat", async () => {
  const redis = oauthRedis();
  const field = emailKey("old@example.com");
  await redis("SET", KEYS.waitlistEntry(field), JSON.stringify({ email: "old@example.com", hash: field, ts: 1, count: 1 }));
  let mailed = 0;
  const h = createHandler({
    redis: () => redis,
    log: quiet,
    blobPut: null,
    sendConfirmRequest: async () => {
      mailed += 1;
      return { sent: true, status: 201 };
    },
  });
  const r = await post(h, { email: "old@example.com" });
  assert.equal(r.status, 200);
  assert.equal(mailed, 0);
});
