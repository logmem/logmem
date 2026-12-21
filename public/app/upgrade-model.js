// upgrade-model.js — the ?upgrade and ?interval intent that survives sign-in.
//
// The pricing CTAs link to /app?upgrade=pro&interval=monthly. Nothing in the app
// used to read those params, so a buyer landed in the app with no checkout.
// This module keeps the intent in sessionStorage for 30 minutes, strips the
// params from the URL and points the hash at #/account/billing, where the
// billing panel shows a "Continue to checkout" banner.
//
// Pure on purpose: storage, clock and the URL are arguments, so the tests run
// in node without a browser.

export const UPGRADE_PLANS = ["dev", "pro", "team", "scale"];
export const UPGRADE_INTERVALS = ["monthly", "annual"];
export const UPGRADE_KEY = "lm-upgrade-intent";
export const UPGRADE_TTL_MS = 30 * 60 * 1000;
export const BILLING_HASH = "#/account/billing";

/** The allow-listed intent in a query string, or null when ?upgrade is absent or unknown. */
export function parseUpgradeIntent(search) {
  const q = new URLSearchParams(String(search == null ? "" : search).replace(/^\?/, ""));
  const plan = String(q.get("upgrade") || "").toLowerCase();
  if (!UPGRADE_PLANS.includes(plan)) return null;
  const raw = String(q.get("interval") || "").toLowerCase();
  const interval = UPGRADE_INTERVALS.includes(raw) ? raw : "monthly";
  return { plan, interval };
}

/** Store the intent with its timestamp. Returns false when storage is blocked. */
export function storeUpgradeIntent(storage, intent, now = Date.now()) {
  if (!intent || !storage) return false;
  try {
    storage.setItem(UPGRADE_KEY, JSON.stringify({ plan: intent.plan, interval: intent.interval, at: now }));
    return true;
  } catch {
    return false;
  }
}

/** The stored intent, or null. Clears anything expired or malformed. */
export function readUpgradeIntent(storage, now = Date.now()) {
  if (!storage) return null;
  let raw = null;
  try {
    raw = storage.getItem(UPGRADE_KEY);
  } catch {
    return null;
  }
  if (!raw) return null;
  let saved = null;
  try {
    saved = JSON.parse(raw);
  } catch {
    saved = null;
  }
  const age = saved && Number.isFinite(saved.at) ? now - saved.at : NaN;
  const valid =
    Boolean(saved) &&
    UPGRADE_PLANS.includes(saved.plan) &&
    UPGRADE_INTERVALS.includes(saved.interval) &&
    Number.isFinite(age) &&
    age >= 0 &&
    age < UPGRADE_TTL_MS;
  if (!valid) {
    clearUpgradeIntent(storage);
    return null;
  }
  return { plan: saved.plan, interval: saved.interval, at: saved.at };
}

export function clearUpgradeIntent(storage) {
  try {
    storage && storage.removeItem(UPGRADE_KEY);
  } catch {
    /* storage blocked: nothing to clear */
  }
}

/** The same URL without ?upgrade and ?interval, so the intent never shows twice. */
export function stripUpgradeParams(href) {
  const url = new URL(String(href), "https://logmem.invalid");
  url.searchParams.delete("upgrade");
  url.searchParams.delete("interval");
  const search = url.searchParams.toString();
  return `${url.pathname}${search ? `?${search}` : ""}`;
}

/** Where a captured intent routes: the URL stripped of its params plus #/account/billing. */
export function billingHref(href) {
  return `${stripUpgradeParams(href)}${BILLING_HASH}`;
}

/**
 * Capture the intent on a cold load: store it, strip the params from the address
 * bar and point the hash at billing. replace() does not fire hashchange, so the
 * normal bootstrap still owns the first render.
 */
export function captureUpgradeIntent({ search, href, storage, replace, now = Date.now() } = {}) {
  const intent = parseUpgradeIntent(search);
  if (!intent) return null;
  storeUpgradeIntent(storage, intent, now);
  try {
    replace && replace(billingHref(href));
  } catch {
    /* history blocked: the intent still reaches billing on the next navigation */
  }
  return intent;
}
