// The page behind the waitlist email link may change its look, never its words, links, status or headers.
// The expected values were written against the page before its restyle and passed there.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHandler } from "../api/onboarding/waitlist/confirm.mjs";
import { oauthRedis } from "./oauth-helpers.mjs";
import { emailKey } from "../api/onboarding/waitlist.mjs";
import { createMemoryRedis } from "../src/lib/memory-redis.mjs";
import { createHash } from "node:crypto";
import { saveSignup, saveConfirmToken } from "../src/http/waitlist-store.mjs";

async function open({ method = "GET", token = "", redis = createMemoryRedis() } = {}) {
  const res = { statusCode: 200, headers: {}, setHeader(k, v) { this.headers[k.toLowerCase()] = v; }, end(b) { this.body = String(b); } };
  const handler = createHandler({ redis: () => redis, log: () => {}, env: {}, sendConfirmation: async () => ({ sent: true }) });
  await handler({ method, url: `/api/onboarding/waitlist/confirm?token=${encodeURIComponent(token)}`, headers: { host: "logmem.test" } }, res);
  return res;
}

const words = (html) => html.replace(/<style>[\s\S]*?<\/style>/g, "").replace(/<[^>]+>/g, "\n").split("\n").map((t) => t.trim()).filter(Boolean);
const LINKS = ["Back to LogMem", "·", "Self-host free"];
const HEADERS = { "cache-control": "no-store", "x-content-type-options": "nosniff", "content-type": "text/html; charset=utf-8" };

async function check(res, status, title, lead, extra = {}) {
  assert.equal(res.statusCode, status);
  assert.deepEqual(res.headers, { ...HEADERS, ...extra });
  assert.deepEqual(words(res.body), [`${title} · LogMem`, title, lead, ...LINKS]);
  assert.deepEqual([...res.body.matchAll(/<a\b[^>]*href="([^"]*)"/g)].map((m) => m[1]), ["/", "/start"]);
  assert.doesNotMatch(res.body, /<(script|form|input|button|iframe)\b/i);
  for (const m of res.body.matchAll(/(?:href|src)="([^"]*)"/g)) assert.match(m[1], /^\/(?!\/)/, "only this site's own files");
}

test("waitlist link: every state keeps its words, links, status and headers", async () => {
  await check(await open({ method: "POST" }), 405, "Method not allowed", "Open the link from your email.", { allow: "GET, HEAD" });
  await check(await open({ redis: null }), 503, "Waitlist unavailable", "The waitlist is not open on this deployment.");
  await check(await open({ token: "nope" }), 400, "Link expired or already used", "Request a new confirmation from the waitlist form, or sign up again with the same email.");

  const redis = oauthRedis(), email = "ada@example.com", token = "test-token", tokenHash = createHash("sha256").update(token).digest("hex");
  await saveSignup(redis, { email, hashEmail: emailKey, status: "pending", confirmHash: tokenHash });
  await saveConfirmToken(redis, { tokenHash, emailHash: emailKey(email) });
  for (const visit of ["first", "second"]) {
    const res = await open({ token, redis });
    await check(res, 200, "You are on the waitlist", "This email address is confirmed. We will email you when hosted access opens.");
    assert.ok(!res.body.includes(token) && !res.body.includes(email), `${visit} visit never shows the token or the email`);
  }
});
