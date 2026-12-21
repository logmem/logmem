// upgrade-intent.test.mjs — ?upgrade survives sign-in and reaches the checkout banner.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  UPGRADE_PLANS,
  UPGRADE_INTERVALS,
  UPGRADE_KEY,
  UPGRADE_TTL_MS,
  BILLING_HASH,
  parseUpgradeIntent,
  storeUpgradeIntent,
  readUpgradeIntent,
  clearUpgradeIntent,
  stripUpgradeParams,
  billingHref,
  captureUpgradeIntent,
} from "../public/app/upgrade-model.js";

const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");

function fakeStorage(seed = {}) {
  const map = new Map(Object.entries(seed));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    dump: () => Object.fromEntries(map),
  };
}

const blockedStorage = {
  getItem() {
    throw new Error("storage blocked");
  },
  setItem() {
    throw new Error("storage blocked");
  },
  removeItem() {
    throw new Error("storage blocked");
  },
};

test("parse: only allow-listed plans are kept", () => {
  assert.deepEqual(parseUpgradeIntent("?upgrade=pro&interval=annual"), { plan: "pro", interval: "annual" });
  for (const plan of UPGRADE_PLANS) assert.equal(parseUpgradeIntent(`?upgrade=${plan}`).plan, plan);
  assert.equal(parseUpgradeIntent("?upgrade=free"), null, "free is not a Square checkout plan");
  assert.deepEqual(parseUpgradeIntent("?upgrade=PRO"), { plan: "pro", interval: "monthly" }, "case does not matter");
  assert.equal(parseUpgradeIntent("?interval=monthly"), null, "no plan, no intent");
  assert.equal(parseUpgradeIntent(""), null);
  assert.equal(parseUpgradeIntent(null), null);
});

test("parse: interval falls back to monthly when it is missing or unknown", () => {
  assert.deepEqual(parseUpgradeIntent("?upgrade=team"), { plan: "team", interval: "monthly" });
  assert.deepEqual(parseUpgradeIntent("?upgrade=team&interval=yearly"), { plan: "team", interval: "monthly" });
  assert.deepEqual(parseUpgradeIntent("?upgrade=team&interval=ANNUAL"), { plan: "team", interval: "annual" });
  assert.ok(UPGRADE_INTERVALS.includes("annual"));
});

test("store and read: round trip inside the 30 minute window", () => {
  const storage = fakeStorage();
  const at = 1_000_000;
  assert.equal(storeUpgradeIntent(storage, { plan: "pro", interval: "monthly" }, at), true);
  assert.deepEqual(readUpgradeIntent(storage, at + UPGRADE_TTL_MS - 1), { plan: "pro", interval: "monthly", at });
  assert.ok(UPGRADE_KEY in storage.dump());
});

test("read: an expired intent is cleared, not served", () => {
  const storage = fakeStorage();
  const at = 1_000_000;
  storeUpgradeIntent(storage, { plan: "pro", interval: "annual" }, at);
  assert.equal(readUpgradeIntent(storage, at + UPGRADE_TTL_MS), null);
  assert.equal(UPGRADE_KEY in storage.dump(), false, "the key is removed");
});

test("read: malformed or off-list storage is cleared", () => {
  const broken = fakeStorage({ [UPGRADE_KEY]: "{not json" });
  assert.equal(readUpgradeIntent(broken, 10), null);
  assert.equal(UPGRADE_KEY in broken.dump(), false);

  const offList = fakeStorage({ [UPGRADE_KEY]: JSON.stringify({ plan: "enterprise", interval: "monthly", at: 10 }) });
  assert.equal(readUpgradeIntent(offList, 11), null);
  assert.equal(UPGRADE_KEY in offList.dump(), false);

  const future = fakeStorage({ [UPGRADE_KEY]: JSON.stringify({ plan: "pro", interval: "monthly", at: 10_000 }) });
  assert.equal(readUpgradeIntent(future, 1), null, "a timestamp in the future is not trusted");
});

test("storage that throws never breaks the page", () => {
  assert.equal(storeUpgradeIntent(blockedStorage, { plan: "pro", interval: "monthly" }, 1), false);
  assert.equal(readUpgradeIntent(blockedStorage, 1), null);
  assert.equal(readUpgradeIntent(null, 1), null);
  assert.doesNotThrow(() => clearUpgradeIntent(blockedStorage));
  assert.doesNotThrow(() => clearUpgradeIntent(null));
});

test("strip: only upgrade and interval leave the URL", () => {
  assert.equal(stripUpgradeParams("/app?upgrade=pro&interval=annual"), "/app");
  assert.equal(stripUpgradeParams("/app?upgrade=pro&invite=abc"), "/app?invite=abc");
  assert.equal(stripUpgradeParams("/app"), "/app");
  assert.equal(stripUpgradeParams("/app?utm_source=x&upgrade=dev"), "/app?utm_source=x");
  assert.equal(billingHref("/app?upgrade=pro&interval=annual#/home"), `/app${BILLING_HASH}`);
  assert.equal(billingHref("/app?invite=abc"), `/app?invite=abc${BILLING_HASH}`);
});

test("capture: stores the intent, cleans the URL and routes to billing", () => {
  const storage = fakeStorage();
  let replaced = null;
  const intent = captureUpgradeIntent({
    search: "?upgrade=pro&interval=annual&utm_source=pricing",
    href: "/app?upgrade=pro&interval=annual&utm_source=pricing#/home",
    storage,
    replace: (next) => {
      replaced = next;
    },
    now: 5_000,
  });
  assert.deepEqual(intent, { plan: "pro", interval: "annual" });
  assert.equal(replaced, `/app?utm_source=pricing${BILLING_HASH}`);
  assert.deepEqual(readUpgradeIntent(storage, 5_000), { plan: "pro", interval: "annual", at: 5_000 });
});

test("capture: a URL without an allow-listed upgrade changes nothing", () => {
  const storage = fakeStorage();
  let replaced = false;
  assert.equal(
    captureUpgradeIntent({ search: "?invite=abc", href: "/app?invite=abc", storage, replace: () => (replaced = true), now: 5_000 }),
    null,
  );
  assert.equal(replaced, false);
  assert.equal(UPGRADE_KEY in storage.dump(), false);
});

test("main.js captures the intent before sign-in, billing-view.js shows the banner", () => {
  const main = read("public/app/main.js");
  assert.match(main, /captureUpgradeIntent\(/);
  assert.match(main, /history\.replaceState/);

  const billing = read("public/app/billing-view.js");
  assert.match(billing, /data-testid="upgrade-banner"/, "the banner exists");
  assert.match(billing, /Continue to checkout/);
  assert.match(billing, /startCheckout\(bannerIntent\.plan, bannerIntent\.interval\)/, "the banner calls startCheckout");
  assert.match(billing, /readUpgradeIntent\(intentStorage\(\)\)/);
  // Four cases: no workspace, non-owner, same plan, 503.
  assert.match(billing, /No workspace yet, so there is nothing to check out/);
  assert.match(billing, /only the workspace owner can check out/);
  assert.match(billing, /samePlan/);
  assert.match(billing, /Square checkout is not available right now/);
});
