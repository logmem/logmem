// Live refresh for the Next dashboard: a new entry shows without a reload, and an
// expired 60 s sign-in token renews in place instead of dropping the person at sign-in.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { createLiveLoop, nextDelay, POLL_MS, MAX_BACKOFF_MS, withTimeout } from "../apps/dashboard/lib/live-model.mjs";
import { hasSessionCookie, renewHref, safeRenewTarget } from "../apps/dashboard/lib/server/routes.mjs";

const ROOT = join(import.meta.dirname, "..");
const SPACE_DIR = join(ROOT, "apps/dashboard/app/(workspace)/space/[space]");

function harness(answers, { rev = 5, hidden = false, renew = async () => true } = {}) {
  const log = { refreshes: 0, statuses: [], renewals: 0, reads: 0 };
  const timers = [];
  const state = { hidden };
  const loop = createLiveLoop({
    rev,
    read: async () => { log.reads++; const a = answers.shift(); if (a instanceof Error) throw a; return a; },
    renew: async () => { log.renewals++; return renew(); },
    refresh: () => { log.refreshes++; },
    onStatus: (s) => log.statuses.push(s),
    isHidden: () => state.hidden,
    setTimer: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
    clearTimer: () => { timers.length = 0; },
  });
  const tick = async () => { const t = timers.pop(); await t?.fn(); return t; };
  return { loop, log, timers, tick, state };
}

test("an unchanged version does not refresh, a changed one refreshes once", async () => {
  const { loop, log, tick } = harness([{ rev: 5 }, { rev: 6 }, { rev: 6 }]);
  loop.start();
  await tick(); assert.equal(log.refreshes, 0);
  await tick(); assert.equal(log.refreshes, 1);
  await tick(); assert.equal(log.refreshes, 1);
});

test("an entry written between render and the first read is not missed", async () => {
  const { loop, log, tick } = harness([{ rev: 6 }], { rev: 5 });
  loop.start(); await tick();
  assert.equal(log.refreshes, 1);
});

test("an expired sign-in renews and reads again, without a refresh or a redirect", async () => {
  const { loop, log, tick } = harness([{ signedOut: true }, { rev: 5 }]);
  loop.start(); await tick();
  assert.deepEqual([log.renewals, log.reads, log.refreshes], [1, 2, 0]);
});

test("if renewal does not help, the server decides once and the loop stops", async () => {
  const { loop, log, tick, timers } = harness([{ signedOut: true }, { signedOut: true }]);
  loop.start(); await tick();
  assert.equal(log.refreshes, 1);
  assert.equal(timers.length, 0);
});

test("failures back off, show reconnecting, and recover", async () => {
  const { loop, log, tick, timers } = harness([new Error("down"), new Error("down"), { rev: 5 }]);
  loop.start(); await tick();
  assert.equal(timers.at(-1).ms, nextDelay(1));
  await tick(); await tick();
  assert.equal(timers.at(-1).ms, POLL_MS);
  assert.deepEqual([log.statuses.includes("reconnecting"), log.statuses.at(-1), log.refreshes], [true, "live", 0]);
  assert.ok(nextDelay(1) > POLL_MS);
  assert.equal(nextDelay(50), MAX_BACKOFF_MS);
});

test("a renewal that never answers does not stop the loop", async () => {
  await assert.rejects(withTimeout(new Promise(() => {}), 5), /timeout/);
  assert.equal(await withTimeout(Promise.resolve("token"), 5), "token");
  const { loop, log, tick, timers } = harness([{ signedOut: true }, { rev: 5 }], { renew: async () => { throw new Error("timeout"); } });
  loop.start(); await tick();
  assert.deepEqual([log.statuses.at(-1), log.refreshes, timers.length], ["reconnecting", 0, 1]);
  await tick();
  assert.equal(log.statuses.at(-1), "live");
});

test("a hidden tab stops reading and checks at once when it returns", async () => {
  const { loop, log, tick, state } = harness([{ rev: 7 }], { hidden: true });
  loop.start(); await tick();
  assert.equal(log.reads, 0);
  state.hidden = false;
  await loop.wake();
  assert.deepEqual([log.reads, log.refreshes], [1, 1]);
});

test("stop ends the loop, even with a read in flight", async () => {
  let release;
  const gate = new Promise((r) => { release = r; });
  const { loop, log, tick, timers } = harness([gate]);
  loop.start();
  const running = tick();
  loop.stop(); release({ rev: 99 }); await running;
  assert.deepEqual([log.refreshes, timers.length], [0, 0]);
});

test("renewal returns only to a dashboard page", () => {
  assert.equal(safeRenewTarget("/space/abc/work"), "/space/abc/work");
  assert.equal(safeRenewTarget("/space/abc/settings"), "/space/abc/settings");
  assert.equal(safeRenewTarget("/space/abc/agents/claude-code"), "/space/abc/agents/claude-code");
  for (const bad of ["//evil.example", "https://evil.example/space/abc/work", "/space/abc/../x", "/space/abc/agents/a%2f..%2fb",
    "/space/abc/agents/%5cevil", "/space/abc/agents/a/b", "/space/abc/unknown", "/sign-in", "", null]) {
    assert.equal(safeRenewTarget(bad), "/select-space", String(bad));
  }
  assert.equal(renewHref("/space/abc/work"), "/renew?returnTo=%2Fspace%2Fabc%2Fwork");
});

test("only a browser that had a session is sent to renewal", () => {
  assert.equal(hasSessionCookie("a=1; __session=x.y.z"), true);
  assert.equal(hasSessionCookie("__client_uat=1790000000"), true);
  assert.equal(hasSessionCookie("__client_uat_ab12=1790000000"), true);
  assert.equal(hasSessionCookie("__client_uat=0"), false);
  assert.equal(hasSessionCookie("theme=__session"), false);
  assert.equal(hasSessionCookie(""), false);
});

test("the version route checks read access before it reads", () => {
  const src = readFileSync(join(ROOT, "apps/dashboard/app/api/space/[space]/pulse/route.ts"), "utf8");
  assert.ok(src.indexOf("requireSpace(space, 'read')") > 0);
  assert.ok(src.indexOf("requireSpace(space, 'read')") < src.indexOf("readRev("));
  assert.match(src, /no-store/);
  assert.doesNotMatch(src, /export async function (POST|PUT|PATCH|DELETE)/);
});

test("space pages keep the old screen during a tab change", () => {
  const withLoading = readdirSync(SPACE_DIR, { recursive: true }).filter((f) => String(f).endsWith("loading.tsx"));
  assert.deepEqual(withLoading, [], "a loading.tsx replaces the page with a placeholder on every tab change");
  const layout = readFileSync(join(SPACE_DIR, "layout.tsx"), "utf8");
  assert.match(layout, /<Suspense fallback=\{<PageSkeleton/);
  assert.match(layout, /<LiveRefresh /);
  assert.ok(existsSync(join(SPACE_DIR, "components/live-refresh.tsx")));
});
