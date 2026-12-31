// Live refresh for the Next dashboard: a new entry shows without a reload, and an
// expired 60 s sign-in token renews in place instead of dropping the person at sign-in.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { createLiveLoop, nextDelay, ACTIVE_FOR_MS, ACTIVE_POLL_MS, POLL_MS, MAX_BACKOFF_MS, retryOnce, withTimeout } from "../apps/dashboard/lib/live-model.mjs";
import { hasSessionCookie, renewHref, safeRenewTarget, signInHref } from "../apps/dashboard/lib/server/routes.mjs";

const ROOT = join(import.meta.dirname, "..");
const SPACE_DIR = join(ROOT, "apps/dashboard/app/(workspace)/space/[space]");

function harness(answers, { rev = 5, build, hidden = false, renew = async () => true } = {}) {
  const log = { refreshes: 0, statuses: [], renewals: 0, reads: 0 };
  const timers = [];
  const state = { hidden, refreshing: false, still: false, opening: false, now: 1_000_000 };
  const loop = createLiveLoop({
    rev,
    build,
    read: async () => { log.reads++; const a = answers.shift(); if (a instanceof Error) throw a; return a; },
    renew: async () => { log.renewals++; return renew(); },
    refresh: () => { log.refreshes++; },
    onStatus: (s) => log.statuses.push(s),
    isHidden: () => state.hidden,
    isRefreshing: () => state.refreshing,
    isStill: () => state.still,
    isOpening: () => state.opening,
    setTimer: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
    clearTimer: () => { timers.length = 0; },
    now: () => state.now,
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

test("a new deployment stops the loop and does not refresh, so typed text stays", async () => {
  const { loop, log, tick, timers } = harness([{ rev: 6, build: "b" }], { build: "a" });
  loop.start(); await tick();
  assert.deepEqual([log.refreshes, log.statuses, timers.length], [0, ["outdated"], 0]);
});

test("a refresh that still loads holds the next check, and nothing is missed", async () => {
  const { loop, log, tick, state } = harness([{ rev: 6 }, { rev: 8 }]);
  loop.start(); await tick();
  state.refreshing = true;
  await tick(); await tick();
  assert.deepEqual([log.reads, log.refreshes], [1, 1]);
  state.refreshing = false;
  await tick();
  assert.deepEqual([log.reads, log.refreshes], [2, 2]);
});

test("a page that opens is not held up by a refresh, and the change shows after it", async () => {
  const { loop, log, tick, state } = harness([{ rev: 6 }]);
  loop.start();
  state.opening = true;
  await tick();
  assert.deepEqual([log.reads, log.refreshes], [0, 0]);
  state.opening = false;
  await tick();
  assert.deepEqual([log.reads, log.refreshes], [1, 1]);
});

test("a click during the read also holds the refresh", async () => {
  let release;
  const { loop, log, tick, state } = harness([new Promise((r) => { release = r; }), { rev: 6 }]);
  loop.start();
  const running = tick();
  state.opening = true;
  release({ rev: 6 }); await running;
  assert.equal(log.refreshes, 0);
  state.opening = false;
  await tick();
  assert.equal(log.refreshes, 1);
});

test("Work refreshes without a scroll, and never cancels a page that opens", () => {
  const hook = readFileSync(join(SPACE_DIR, "components/use-refresh.ts"), "utf8");
  assert.match(hook, /!opening && WRITES_ADDRESS\.test\(pathname\)\) r\.replace\(pathname \+ search, \{ scroll: false \}\)/);
  for (const f of ["live-refresh.tsx", "use-space-action.ts"]) {
    const src = readFileSync(join(SPACE_DIR, "components", f), "utf8");
    assert.match(src, /useRefresh\(\)/, f);
    assert.doesNotMatch(src, /router\.refresh\(\)/, f);
  }
});

test("a page with no live data does not refresh, and the next live page does", async () => {
  const { loop, log, tick, state } = harness([{ rev: 6 }, { rev: 6 }]);
  state.still = true;
  loop.start(); await tick();
  assert.equal(log.refreshes, 0);
  state.still = false;
  await tick();
  assert.equal(log.refreshes, 1);
});

test("the wait is 2 s while the person uses the page, and 4 s again a minute later", async () => {
  const { loop, tick, timers, state } = harness([{ rev: 5 }, { rev: 5 }, { rev: 5 }]);
  loop.start();
  assert.equal(timers.at(-1).ms, POLL_MS);
  loop.touch();
  assert.deepEqual([timers.length, timers.at(-1).ms], [1, ACTIVE_POLL_MS]);
  await tick();
  assert.equal(timers.at(-1).ms, ACTIVE_POLL_MS);
  state.now += ACTIVE_FOR_MS;
  await tick();
  assert.equal(timers.at(-1).ms, POLL_MS);
});

test("use of the page never puts off a check that is near", async () => {
  const { loop, timers, state } = harness([]);
  loop.start();
  const first = timers.at(-1);
  state.now += 2500;
  for (let i = 0; i < 20; i++) loop.touch();
  assert.equal(timers.at(-1), first);
});

test("a change makes the next waits short, but not on a page with no live data", async () => {
  const { loop, tick, timers, state } = harness([{ rev: 6 }, { rev: 6 }]);
  loop.start(); await tick();
  assert.equal(timers.at(-1).ms, ACTIVE_POLL_MS);
  state.still = true;
  loop.touch(); await tick();
  assert.equal(timers.at(-1).ms, POLL_MS);
});

test("use of the page does not shorten the wait after a failure, or start a stopped or hidden loop", async () => {
  const failed = harness([new Error("down")]);
  failed.loop.start(); await failed.tick(); failed.loop.touch();
  assert.equal(failed.timers.at(-1).ms, nextDelay(1));
  failed.loop.stop(); failed.loop.touch();
  assert.equal(failed.timers.length, 0);
  const hidden = harness([], { hidden: true });
  hidden.loop.start(); await hidden.tick(); hidden.loop.touch();
  assert.equal(hidden.timers.length, 0);
});

test("a short sign-in check failure gets one more try, and a lasting one still throws", async () => {
  let calls = 0;
  assert.equal(await retryOnce(async () => { if (++calls === 1) throw new Error("short"); return "ok"; }, 1), "ok");
  calls = 0;
  await assert.rejects(retryOnce(async () => { calls++; throw new Error("down"); }, 1), /down/);
  assert.equal(calls, 2);
});

test("sign-in after a failed renewal keeps the settings and agent pages", () => {
  const src = readFileSync(join(ROOT, "apps/dashboard/app/sign-in/[[...sign-in]]/page.tsx"), "utf8");
  assert.match(src, /safeRenewTarget\(/);
  assert.doesNotMatch(src, /safeReturnTo/);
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

test("sign-in returns to the page the person asked for, and only to a dashboard page", () => {
  const back = (path, fallback = "/space/abc/today") => new URLSearchParams(signInHref(path, fallback).split("?")[1]).get("returnTo");
  for (const page of ["/space/abc/inbox", "/space/abc/work", "/space/abc/plans", "/space/abc/work/x", "/space/abc/plans/Old%20plan", "/space/abc/settings"]) assert.equal(back(page), page);
  for (const other of ["//evil.example", "https://evil.example/space/abc/work", "/space/abc/work/a..b", "/api/space/abc/pulse", "/space/denied", "", null, undefined]) assert.equal(back(other), "/space/abc/today", String(other));
  assert.equal(back("/api/x", "https://evil.example"), "/select-space");
});

test("renewal returns only to a dashboard page", () => {
  assert.equal(safeRenewTarget("/space/abc/work"), "/space/abc/work");
  assert.equal(safeRenewTarget("/space/abc/settings"), "/space/abc/settings");
  assert.equal(safeRenewTarget("/space/abc/agents/claude-code"), "/space/abc/agents/claude-code");
  for (const page of ["/space/abc/work/job-1", "/space/abc/plans", "/space/abc/recall", "/space/abc/decisions", "/space/abc/health", "/space/abc/knowledge", "/space/abc/knowledge/fleet-truth", "/space/abc/plans/launch-q1", "/space/abc/plans/Old%20plan", "/space/abc/plans/caf%C3%A9", "/space/abc/decisions/ask-1:2", "/space/abc/requests/ci_0123456789abcdef01234567", "/space/abc/tasks/handoff-1:2", "/space/abc/work/job-1/walkthrough", "/space/abc/tasks/walk-1/edit", "/space/abc/tasks/walk-1/walk", "/space/abc/tasks/handoff-1%3A2", "/space/abc/work/a%40b"]) assert.equal(safeRenewTarget(page), page);
  for (const bad of ["//evil.example", "https://evil.example/space/abc/work", "/space/abc/../x", "/space/abc/agents/a%2f..%2fb",
    "/space/abc/agents/%5cevil", "/space/abc/agents/a/b", "/space/abc/work/a..b", "/space/abc/plans/a%2F..%2Fb", "/space/abc/plans/a%5Cb", "/space/abc/plans/..", "/space/abc/plans/%2e%2e", "/space/abc/plans/%0Aa", "/space/abc/plans/%E0", "/space/abc/tasks/a/b", "/space/abc/tasks/a..b/walk", "/space/abc/work/a/edit", "/space/abc/work/%5c/walkthrough", "/space/abc/plans/a/walk", "/space/abc/knowledge/a/b", "/space/abc/unknown", "/sign-in", "", null]) {
    assert.equal(safeRenewTarget(bad), "/select-space", String(bad));
  }
  assert.equal(renewHref("/space/abc/work"), "/renew?returnTo=%2Fspace%2Fabc%2Fwork");
});

test("the proxy sees every space page, also when a job id contains .js", () => {
  const src = readFileSync(join(ROOT, "apps/dashboard/proxy.ts"), "utf8");
  const rules = [...src.matchAll(/^ {4}'(.+)',$/gm)].map((m) => new RegExp(`^${m[1].replaceAll("\\\\", "\\")}$`));
  const seen = (path) => rules.some((r) => r.test(path));
  assert.equal(rules.length, 3);
  for (const path of ["/space/a/work", "/space/a/work/upgrade-next.js-16", "/space/a/tasks/x.css"]) assert.equal(seen(path), true, path);
  assert.equal(seen("/logo.svg"), false);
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
  assert.match(layout, /<Suspense fallback=\{<PageFallback \/>\}>/);
  assert.match(layout, /<LiveRefresh /);
  assert.ok(existsSync(join(SPACE_DIR, "components/live-refresh.tsx")));
});
