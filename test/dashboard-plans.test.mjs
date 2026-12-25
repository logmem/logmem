// The Plans pages of the Next dashboard: the rules, the real server views, and the priority change.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createMemoryRedis } from "../src/lib/memory-redis.mjs";
import { createWorkspace } from "../src/http/workspaces.mjs";
import { actionRefusal, runSpaceAction } from "../src/http/space-actions.mjs";
import { buildView } from "../src/http/view.mjs";
import { createStore } from "../src/core/store.mjs";
import { createPlan } from "../src/core/plans.mjs";
import { resolveDashboardViewer } from "../apps/dashboard/lib/server/viewer.mjs";
import { buildPlanDetail, buildPlanRows, dayText, planName, priorityNotice } from "../apps/dashboard/lib/plans-model.mjs";

const OWNER = "user_owner0000000001";
const NOW = Date.parse("2026-12-25T12:00:00Z");

async function setup() {
  const redis = createMemoryRedis();
  const { workspace, space } = await createWorkspace({ userId: OWNER, name: "Acme", firstSpaceName: "Ops", requestId: "req-plan-01" }, { redis });
  const store = createStore(redis, { space: space.namespace });
  await createPlan(store, { id: "launch", title: "Launch" });
  await createPlan(store, { id: "ops", title: "Ops" });
  const job = async (id, who, now = {}) => { await store.setWho("job", id, { title: id, plan: "launch", ...who }); await store.setNow("job", id, { stage: "open", ...now }); };
  await job("m1", { milestone: true, title: "M1: Beta", date: "2026-12-27", criteria: "Ten users" });
  await job("m2", { milestone: true, title: "Release", date: "2026-12-20" });
  await job("a", { milestone: "m1" }, { stage: "done" });
  await job("b", { milestone: "M1", due: "2026-12-24" }, { stage: "active", owner: "agent:atlas" });
  await job("c", {}, { stage: "blocked", blocked_on: { type: "decision", ref: "x", note: "y" } });
  const view = (what, params) => buildView(redis, space.namespace, what, params, NOW);
  const run = async (fields) => runSpaceAction(await resolveDashboardViewer({ workspaceId: workspace.id, spaceId: space.id, action: "write" }, { redis, env: {}, session: async () => ({ status: "signed-in", userId: OWNER }) }), { op: "plan_priority", ...fields }, { redis, env: {} });
  const rows = async () => buildPlanRows((await view("lanes")).lanes, (await view("jobs")).jobs, NOW);
  return { store, view, run, rows };
}

test("the list counts done, blocked and overdue jobs, and milestones are not jobs", async () => {
  const t = await setup();
  const [launch, ops] = await t.rows();
  assert.deepEqual([launch.id, launch.total, launch.done, launch.percent, launch.blocked, launch.overdue, launch.status], ["launch", 3, 1, 33, 1, 1, "none"]);
  assert.equal(launch.next.title, "Release");
  assert.deepEqual([ops.id, ops.total, ops.percent, ops.next], ["ops", 0, 0, null]);
});

test("one plan shows its milestones in date order, then the jobs in none", async () => {
  const t = await setup();
  const plan = buildPlanDetail(await t.view("plan", { id: "launch" }), "launch", NOW);
  assert.deepEqual(plan.milestones.map((m) => [m.id, m.status, m.days, m.jobs.map((j) => j.id)]), [["m2", "overdue", -5, []], ["m1", "at_risk", 2, ["b", "a"]]]);
  assert.deepEqual(plan.loose.map((j) => [j.id, j.waits]), [["c", "Waits on a decision"]]);
  assert.deepEqual([plan.total, plan.done, plan.blocked, plan.overdue], [3, 1, 1, 1]);
  // The server answers an unknown name with another plan. The page must not show that one.
  assert.equal(buildPlanDetail(await t.view("plan", { id: "nope" }), "nope", NOW), null);
});

test("a person sets the priority, one plan is Top priority, and a pause needs a reason", async () => {
  const t = await setup();
  await t.run({ plan: "ops", status: "p0" });
  const saved = await t.run({ plan: "launch", status: "p0" });
  assert.equal(priorityNotice("Launch", "p0", saved.demoted), "Launch is now Top priority. ops moved to Active.");
  assert.deepEqual((await t.rows()).map((p) => [p.id, p.status]), [["launch", "p0"], ["ops", "active"]]);
  const refused = (status) => (e) => actionRefusal(e)?.status === status;
  await assert.rejects(t.run({ plan: "ops", status: "parked" }), refused(400));
  await assert.rejects(t.run({ plan: "none", status: "active" }), refused(400));
  await assert.rejects(t.run({ plan: "ops", status: "later" }), refused(400));
  await t.run({ plan: "ops", status: "parked", why: "Waits on the sponsor" });
  assert.equal((await t.rows()).find((p) => p.id === "ops").why, "Waits on the sponsor");
  assert.equal((await t.store.readLog("channel", "lanes")).length, 3);
});

test("a paused plan shows why it waits and until when", () => {
  const lane = { status: "parked", why: "Waits on the sponsor", until: "contract signed" };
  assert.equal(buildPlanRows([{ id: "p", lane }], [], NOW)[0].why, "Waits on the sponsor · until contract signed");
  assert.equal(buildPlanDetail({ plan: "p", lane }, "p", NOW).why, "Waits on the sponsor · until contract signed");
});

test("odd names and dates are safe", () => {
  assert.deepEqual(["Old%20plan", "%E0", "", "x".repeat(201)].map(planName), ["Old plan", null, null, null]);
  assert.deepEqual([0, 1, -1, 5, null].map(dayText), ["today", "in 1 day", "1 day ago", "in 5 days", null]);
  assert.equal(buildPlanDetail({ plan: "p", milestones: [{ id: "m", title: "M", date: "2026-99-99" }] }, "p", NOW).milestones[0].days, null);
});
