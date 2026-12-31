// The sign-in check of every customer request. It asks Clerk for the user and for the session at the same time,
// and it still refuses a session that ended or that cannot be read.
import { test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";

const OWNER = "user_owner0000000001";

// The Clerk package keeps the fetch that it finds when it loads, so the fake comes first. Nothing here reaches the network.
let answer = null;
globalThis.fetch = async (input) => {
  const url = new URL(typeof input === "string" ? input : input.url ?? String(input));
  if (url.hostname !== "api.clerk.com" || !answer) throw new Error(`no network in this test: ${url.hostname}`);
  return answer(url.pathname);
};
const { customerSession } = await import("../src/http/clerk.mjs");

const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const kid = "ins_test";
/** A signed cookie, and Clerk's API in this process. `status` is the state that the session read gives. */
function clerk({ status = "active", fail = false } = {}) {
  const b = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const n = Math.floor(Date.now() / 1000);
  const body = `${b({ alg: "RS256", typ: "JWT", kid, cat: "cl_B7d4PD111AAA" })}.${b({ iss: "https://clerk.example.test", sub: OWNER, sid: "sess_1", azp: "https://app.logmem.test", iat: n - 5, nbf: n - 5, exp: n + 60 })}`;
  const token = `${body}.${sign("RSA-SHA256", Buffer.from(body), privateKey).toString("base64url")}`;
  const seen = { open: 0, peak: 0, paths: [] };
  answer = async (pathname) => {
    seen.paths.push(pathname);
    seen.peak = Math.max(seen.peak, ++seen.open);
    await new Promise((r) => setTimeout(r, 5));
    seen.open--;
    if (pathname.endsWith("/jwks")) return Response.json({ keys: [{ ...publicKey.export({ format: "jwk" }), kid, alg: "RS256", use: "sig" }] });
    if (pathname.includes("/sessions/")) return fail ? Response.json({ errors: [] }, { status: 500 }) : Response.json({ object: "session", id: "sess_1", user_id: OWNER, status });
    return Response.json({ object: "user", id: OWNER, primary_email_address_id: "e1", email_addresses: [{ object: "email_address", id: "e1", email_address: "a@example.test", verification: { status: "verified" }, linked_to: [] }], phone_numbers: [], web3_wallets: [], external_accounts: [] });
  };
  const env = { CLERK_SECRET_KEY: `sk_test_${kid}`, CLERK_PUBLISHABLE_KEY: `pk_test_${Buffer.from("clerk.example.test$").toString("base64")}` };
  const req = { headers: { host: "app.logmem.test", "x-forwarded-proto": "https", cookie: `__session=${token}; __client_uat=${n - 10}; __clerk_db_jwt=dvb_test` } };
  return { seen, ask: () => customerSession(req, { env, url: "https://app.logmem.test/api/session" }) };
}

test("the sign-in check asks Clerk for the user and the session together", async () => {
  const { seen, ask } = clerk();
  const signedIn = await ask();
  assert.equal(signedIn.status, "signed-in");
  assert.equal(signedIn.userId, OWNER);
  assert.equal(seen.peak, 2);
  assert.equal(seen.paths.filter((p) => p.includes("/sessions/")).length, 1);
});

test("an ended session is signed out, and a session that cannot be read never signs in", async () => {
  assert.deepEqual(await clerk({ status: "revoked" }).ask(), { status: "signed-out" });
  await assert.rejects(clerk({ fail: true }).ask());
});
