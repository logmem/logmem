// The Health page: waiting requests, the daily check and the saved receipts.
import test from "node:test";
import assert from "node:assert/strict";
import { createMemoryRedis } from "../src/lib/memory-redis.mjs";
import { createStore } from "../src/core/store.mjs";
import { buildView } from "../src/http/view.mjs";
import { buildHealth, earliestPass, filterDays, filterRequests, toRequest } from "../apps/dashboard/lib/health-model.mjs";

const NOW = Date.parse("2026-12-20T12:00:00Z");
const H = 3600e3;
const day = (d, extra = {}) => ({ date: `2026-12-${String(d).padStart(2, "0")}`, pass: true, health_pass: true, volume_pass: true, mirror_checked: true, mirror_mismatches: 0, unanswered_24h: 0, degraded_sessions: 0, agents: ["a", "b", "c"], handoffs: 1, accepted: 1, entries: 10, ...extra });

test("a request knows if it is late, old and indexed, and only links to real pages", () => {
  const at = (extra) => toRequest({ id: "i", from: "agent:a", to: "agent:b", created_at: NOW - 100 * H, deadline: NOW - H, ...extra }, "ops", NOW);
  assert.deepEqual([at().overdue, at().old, at().indexed, at().agentHref], [true, false, true, "/space/ops/agents/b"]);
  assert.equal(at({ deadline: NOW - 48 * H }).old, true);
  assert.equal(at({ deadline: NOW + H }).overdue, false);
  assert.equal(at({ deadline: NOW - 200 * H }).overdue, false, "a deadline before the request is a wrong record");
  assert.deepEqual([at({ deadline: undefined }).overdue, at({ deadline: undefined }).deadline], [false, null]);
  assert.equal(at({ read_only: true }).indexed, false);
  assert.equal(at({ to: "human:sam" }).agentHref, null);
  assert.deepEqual([at({ where: "job:ship" }).href, at({ where: "channel:x" }).href], ["/space/ops/work/ship", null]);
  const rows = [at(), at({ deadline: NOW + H, read_only: true })];
  assert.deepEqual(["all", "overdue", "unindexed"].map((f) => filterRequests(rows, f).length), [2, 1, 1]);
});

test("a day shows its result, and a copy check that was off is unknown, not zero", () => {
  const view = { source_status: { audit: "ok" }, days: [day(1), day(2, { pass: false, volume_pass: false }), day(3, { pass: false, health_pass: false, unanswered_24h: 2 }), day(4, { paused: true, mirror_checked: false }), { date: "bad" }] };
  const { days } = buildHealth(view, "ops", NOW).check;
  assert.deepEqual(days.map((d) => d.result.label), ["Paused", "Fail", "Low volume", "Pass"]);
  assert.deepEqual([days[0].signals[0].value, days[3].signals[0].value], [null, 0]);
  assert.deepEqual(["all", "mirror", "unanswered"].map((f) => filterDays(days, f).length), [4, 0, 1]);
});

test("the earliest pass follows the gate: a gap or a fail restarts the run, a pause does not", () => {
  const run = (...days) => earliestPass(days, { pass: false }, Date.parse(`${days.at(-1)?.date ?? "2026-12-01"}T18:00:00Z`));
  assert.deepEqual(run(day(1), day(2), day(3)), { streak: 3, date: "2026-12-07" });
  assert.deepEqual(run(day(1), day(3)), { streak: 1, date: "2026-12-09" });
  assert.deepEqual(run(day(1), day(2, { pass: false })), { streak: 0, date: "2026-12-09" });
  assert.deepEqual(run(day(1), day(2, { paused: true, pass: false }), day(3)), { streak: 2, date: "2026-12-08" });
  assert.equal(run(day(1), day(2, { paused: true })), null);
  assert.equal(run(), null);
  assert.equal(run(...[1, 2, 3, 4, 5, 6, 7].map((d) => day(d))), null);
  assert.equal(earliestPass([day(1)], { pass: true }), null);
});

test("a check that stopped is named, and no pass date is promised", () => {
  const at = (now) => buildHealth({ days: [day(9), day(10)] }, "ops", Date.parse(now)).check;
  assert.deepEqual([at("2026-12-11T23:00:00Z").missed, at("2026-12-11T23:00:00Z").earliest.date], [0, "2026-12-15"]);
  assert.deepEqual([at("2026-12-12T01:00:00Z").missed, at("2026-12-12T01:00:00Z").earliest], [1, null]);
  assert.equal(at("2026-12-25T12:00:00Z").missed, 14);
  assert.equal(buildHealth({ days: [] }, "ops", NOW).check.missed, 0);
});

test("the real audit view fills the page, and a source that failed is not shown as empty", async () => {
  const redis = createMemoryRedis();
  const store = createStore(redis, { space: "ops" });
  await store.setWho("agent", "atlas", { name: "atlas" });
  await store.append("agent", "atlas", { ts: NOW - 60 * H, kind: "handoff", by: "agent:scout", to: "agent:atlas", trail: "h-1", summary: "Check the build", job: "job:ship" });
  const health = buildHealth(await buildView(redis, "ops", "audit", { limit: 200 }, NOW), "ops", NOW);
  assert.deepEqual([health.total, health.complete, health.requests[0].summary, health.requests[0].indexed, health.requests[0].to], [1, false, "Check the build", false, "atlas"]);
  assert.deepEqual([health.check.days, health.receipts], [[], []]);
  const failed = buildHealth({ source_status: { receipts: "error", audit: "error" } }, "ops", NOW);
  assert.deepEqual([failed.check, failed.receipts, failed.requests], [null, null, []]);
});
