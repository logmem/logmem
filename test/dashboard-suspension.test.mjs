// A suspended account is refused at the front door of the Next dashboard: every page and every API route.
import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";
import { APP, OWNER, VALID, apiRoutes, call, loadAuth, newSpace, world } from "./dashboard-route-helpers.mjs";
import { suspendUser, unsuspendUser } from "../src/http/admin-roles.mjs";
import { createLiveLoop } from "../apps/dashboard/lib/live-model.mjs";
import { renewHref, signInHref } from "../apps/dashboard/lib/server/routes.mjs";

const auth = await loadAuth();
const routes = await apiRoutes();
const KEY = `lm:admin:suspended:${OWNER}`;
const log = console.log;
afterEach(() => { console.log = log; });

const valid = (route, space) => ({ space, body: VALID[route.path]?.body, headers: { "x-logmem-intent": VALID[route.path]?.intent ?? "none" } });
const suspend = (redis) => suspendUser({ actorId: "user_admin1", userId: OWNER, redis });
const page = (path) => { world.headers = new Headers({ host: "app.logmem.test", cookie: "__session=x", "x-logmem-path": path }); };
const goesTo = async (run, to) => assert.equal((await run().then(() => ({}), (e) => e)).redirect, to);
/** The suspension record cannot be read. Everything else still answers. */
function breakStore() {
  console.log = () => {};
  const redis = world.redis;
  world.redis = async (...cmd) => { if (cmd[1] === KEY) throw new Error("NOPERM secret-host"); return redis(...cmd); };
}

for (const route of routes) {
  test(`suspended owner: ${route.method} ${route.path} answers 403`, async () => {
    const { redis, space } = await newSpace();
    await suspend(redis);
    const answer = await call(route, valid(route, space));
    assert.equal(answer.status, 403);
    assert.deepEqual(answer.json(), { error: "account_suspended" });
  });
  test(`unreadable record: ${route.method} ${route.path} answers 503`, async () => {
    const { space } = await newSpace();
    breakStore();
    const answer = await call(route, valid(route, space));
    assert.equal(answer.status, 503);
    assert.deepEqual(answer.json(), { error: "backend_unavailable" });
  });
}

test("a suspended owner changes nothing", async () => {
  const { redis, space } = await newSpace();
  await suspend(redis);
  world.calls.length = 0;
  for (const route of routes) await call(route, valid(route, space));
  const writes = world.calls.filter(([c]) => /^(SET|DEL|HSET|HDEL|ZADD|ZREM|XADD|LPUSH|RPUSH|INCR|EVAL|SADD|EXPIRE)$/i.test(c));
  assert.deepEqual(writes, []);
});

test("every API route is wrapped, and checks the account", () => {
  const files = globSync(`${APP}/api/**/route.ts`);
  assert.ok(files.length >= 16);
  for (const file of files) {
    const src = readFileSync(file, "utf8");
    assert.doesNotMatch(src, /export (async )?function (GET|HEAD|POST|PUT|PATCH|DELETE|OPTIONS)/, `${file}: use guarded()`);
    for (const [, name, value] of src.matchAll(/export const ([A-Z]+) = (\w+\()/g)) assert.equal(value, "guarded(", `${file}: ${name}`);
    assert.match(src, /await require(Session|Space)\(/, `${file}: no account check`);
  }
});

test("every page checks the account, except the ones that show no account data", () => {
  // Sign-in and renewal come before the account. The root only redirects. The suspended page has its own check.
  const OPEN = ["page.tsx", "renew/page.tsx", "sign-in/[[...sign-in]]/page.tsx", "suspended/page.tsx"].map((p) => `${APP}/${p}`);
  const pages = globSync(`${APP}/**/{page,layout}.tsx`).filter((p) => p !== `${APP}/layout.tsx`);
  assert.ok(pages.length > 30);
  const reads = globSync("apps/dashboard/lib/server/*.ts").map((p) => readFileSync(p, "utf8")).join("\n");
  for (const file of pages) {
    if (OPEN.includes(file)) continue;
    const src = readFileSync(file, "utf8");
    if (/require(Session|Space)\(/.test(src)) continue;
    // Or its first read is a server read that starts with the check.
    const read = src.match(/await (get\w+)\(/)?.[1];
    const body = read && reads.split(new RegExp(`export (?:async function|const) ${read}\\b`))[1];
    assert.match(body?.match(/await [^;]+;/)?.[0] ?? "", /^await require(Session|Space)\(/, `${file}: no account check`);
  }
  assert.match(readFileSync(`${APP}/suspended/page.tsx`, "utf8"), /await requireSuspended\(\)[\s\S]*SignOutButton/);
});

test("pages send a suspended account to its own page, with no loop", async () => {
  const { redis, space } = await newSpace();
  await suspend(redis);
  for (const path of [`/space/${space}/today`, `/space/${space}/work/ship`, "/space/not-mine/today"]) {
    page(path);
    await goesTo(() => auth.requireSpace(path.split("/")[2], "read"), "/suspended");
  }
  for (const path of ["/select-space", "/invite", "/upgrade/pro/annual", "/space/denied", "/admin/billing"]) {
    page(path);
    await goesTo(() => auth.requireSession(path), "/suspended");
    await goesTo(() => auth.listMySpaces(path), "/suspended");
  }
  page("/suspended");
  assert.equal((await auth.requireSuspended()).email, "owner@example.test");
  // Renewal and sign-in never lead back to the suspended page.
  assert.equal(renewHref("/suspended"), "/renew?returnTo=%2Fselect-space");
  assert.equal(signInHref("/suspended"), "/sign-in?returnTo=%2Fselect-space");
  world.session = { status: "signed-out" };
  await goesTo(() => auth.requireSuspended(), "/renew?returnTo=%2Fselect-space");
  world.headers.delete("cookie");
  await goesTo(() => auth.requireSuspended(), "/sign-in?returnTo=%2Fselect-space");
});

test("an unreadable record shows the error page and never says suspended", async () => {
  const { space } = await newSpace();
  breakStore();
  page(`/space/${space}/today`);
  for (const run of [() => auth.requireSpace(space, "read"), () => auth.requireSession("/select-space"), () => auth.requireSuspended()]) {
    await assert.rejects(run, (e) => e.name === "SuspensionStoreError" && !e.redirect);
  }
});

test("one short failure of the store is tried again", async () => {
  console.log = () => {};
  const { redis, space } = await newSpace();
  let failed = 0;
  world.redis = async (...cmd) => { if (cmd[1] === KEY && !failed++) throw new Error("timeout"); return redis(...cmd); };
  page(`/space/${space}/today`);
  assert.equal((await auth.requireSpace(space, "read")).spaceId, space);
});

test("a restored person and a normal person come in", async () => {
  const { redis, space } = await newSpace();
  const pulse = routes.find((r) => r.path.endsWith("/pulse"));
  assert.equal((await call(pulse, { space })).status, 200);
  await suspend(redis);
  assert.equal((await call(pulse, { space })).status, 403);
  await unsuspendUser({ actorId: "user_admin1", userId: OWNER, redis });
  assert.equal((await call(pulse, { space })).status, 200);
  page("/suspended");
  await goesTo(() => auth.requireSuspended(), "/select-space");
  page(`/space/${space}/today`);
  assert.equal((await auth.requireSpace(space, "read")).spaceId, space);
});

test("the check is one small read of the account record", async () => {
  const { space } = await newSpace();
  world.calls.length = 0;
  page(`/space/${space}/today`);
  await auth.requireSpace(space, "read");
  assert.deepEqual(world.calls.filter((c) => c.includes(KEY)), [["EXISTS", KEY]]);
});

test("a tab that is open when the account is suspended stops, and lets the server decide", async () => {
  const timers = [], log = { refreshes: 0, renewals: 0 };
  const answers = [{ rev: 5 }, { refused: true }];
  const loop = createLiveLoop({
    rev: 5, read: async () => answers.shift(), renew: async () => { log.renewals++; return true; }, refresh: () => { log.refreshes++; },
    setTimer: (fn) => timers.push(fn), clearTimer: () => { timers.length = 0; },
  });
  loop.start();
  await timers.pop()();
  assert.equal(log.refreshes, 0);
  await timers.pop()();
  assert.deepEqual([log.refreshes, log.renewals, timers.length], [1, 0, 0]);
  const src = readFileSync(`${APP}/(workspace)/space/[space]/components/live-refresh.tsx`, "utf8");
  assert.match(src, /res\.status === 403 && \(await res\.json\(\)\)\.error === 'account_suspended'\) return \{ refused: true \}/);
});
