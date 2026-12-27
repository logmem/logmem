// A person moves a job on the Work board. The rules and the entry are those of logmem_stage.
process.env.LOGMEM_DECIDE_SECRET ||= "test-only-decide-key-0123456789abcdef";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createMemoryRedis } from "../src/lib/memory-redis.mjs";
import { createStore } from "../src/core/store.mjs";
import { buildView } from "../src/http/view.mjs";
import { createSpace, createWorkspace, setMembership } from "../src/http/workspaces.mjs";
import { actionRefusal, actionRule, runSpaceAction } from "../src/http/space-actions.mjs";
import { resolveDashboardViewer } from "../apps/dashboard/lib/server/viewer.mjs";
import { applyMoves, columnOf, matchesShow, normalizeJobs } from "../apps/dashboard/lib/work-model.mjs";
import { createLogmem } from "./space-context.mjs";

const OWNER = "user_owner0000000001", GUEST = "user_guest0000000001";
const me = `human:${OWNER}`;
const STAGES = ["open", "active", "blocked", "done"];
const vendor = { type: "external", note: "The vendor must reply" };

async function setup() {
  const base = createMemoryRedis();
  // `before(command)` runs first, and it can throw. The guard of the viewer wraps each command in a script.
  const t = { before: async () => {} };
  const redis = async (...c) => { await t.before(c.map(String)); return base(...c); };
  const { workspace, space } = await createWorkspace({ userId: OWNER, name: "Acme", firstSpaceName: "Ops", requestId: "req-move-01" }, { redis });
  const viewer = (userId, action, spaceId = space.id) => resolveDashboardViewer({ workspaceId: workspace.id, spaceId, action }, { redis, env: {}, session: async () => ({ status: "signed-in", userId }) });
  const run = async (fields, userId = OWNER, spaceId) => runSpaceAction(await viewer(userId, actionRule("move_job").permission, spaceId), { ...fields, op: "move_job" }, { redis, env: {} });
  const store = createStore(redis, { space: space.namespace });
  const job = async (id, now = {}) => { await store.setWho("job", id, { title: id }); await store.setNow("job", id, { stage: "active", stage_at: 5, owner: "agent:atlas", ...now }); };
  const log = (id) => store.readLog("job", id);
  // The jobs as the page reads them.
  const screen = async () => normalizeJobs((await buildView(redis, space.namespace, "jobs", {})).jobs);
  const seen = async (id) => { const j = (await screen()).find((x) => x.id === id); return { job: id, from: j.stage, seen_at: j.stageAt }; };
  return Object.assign(t, { redis, workspace, space, viewer, run, store, job, log, screen, seen });
}
const extra = (stage) => (stage === "blocked" ? { blocked_on: vendor } : {});
const isMove = (c) => c[0] === "EVAL" && c[1].includes("'blocked_on', ARGV[7]");
const isLogWrite = (c) => c.includes("ZADD") && c.some((x) => x.endsWith(":job:a:log"));
const down = (match) => async (c) => { if (match(c)) throw new Error("storage is down"); };
const refused = (status, text = /./) => (e) => { const r = actionRefusal(e); assert.equal(r?.status, status, e.stack); assert.match(r.body.error, text); return true; };

test("every pair of stages: one entry by the person, the same as logmem_stage writes", async () => {
  const t = await setup();
  const lm = createLogmem({ redis: t.redis, space: t.space.namespace, surface: "codex", sessionId: "s1", defaultAgent: "atlas" });
  for (const from of STAGES) for (const to of STAGES) {
    const id = `${from}-${to}`, now = { stage: from, blocked_on: from === "blocked" ? vendor : null };
    await t.job(id, now);
    const out = await t.run({ ...(await t.seen(id)), stage: to, note: "Because", ...extra(to), by: "human:forged" });
    if (from === to) {
      assert.deepEqual([out.unchanged, (await t.log(id)).length, (await t.store.getNow("job", id)).stage_at], [true, 0, 5], id);
      continue;
    }
    await t.job(`${id}-agent`, now);
    await lm.callTool("logmem_stage", { job: `${id}-agent`, stage: to, note: "Because", ...extra(to) });
    const [mine, ...more] = await t.log(id), [theirs] = await t.log(`${id}-agent`);
    assert.equal(more.length, 0, id);
    assert.deepEqual([mine.kind, mine.summary, mine.payload], [theirs.kind, theirs.summary, theirs.payload], id);
    assert.deepEqual([mine.by, mine.via], [me, "web"], id);
    const [a, b] = await Promise.all([id, `${id}-agent`].map((x) => t.store.getNow("job", x)));
    assert.deepEqual([a.stage, a.blocked_on, a.owner], [b.stage, b.blocked_on, b.owner], id);
    assert.deepEqual([a.stage_at, out.stage_at, mine.ts], [out.stage_at, mine.ts, a.stage_at], id);
  }
});

test("Blocked needs a reason, and it cannot name a decision or a task with no record", async () => {
  const t = await setup();
  await t.job("a");
  const at = await t.seen("a");
  await assert.rejects(t.run({ ...at, stage: "blocked" }), refused(400, /blocked needs blocked_on/));
  await assert.rejects(t.run({ ...at, stage: "blocked", blocked_on: { type: "external", note: " " } }), refused(400, /note/));
  for (const type of ["decision", "task"]) await assert.rejects(t.run({ ...at, stage: "blocked", blocked_on: { type, ref: "x", note: "y" } }), refused(400, /on the job/));
  await assert.rejects(t.run({ ...at, stage: "review" }), refused(400, /stage must be one of/));
  await assert.rejects(t.run({ job: "a", stage: "done" }), refused(400, /Reload/));
  await assert.rejects(t.run({ ...at, job: "none", stage: "done" }), refused(404));
  assert.equal((await t.log("a")).length, 0);
  assert.equal((await t.store.getNow("job", "a")).stage, "active");
});

test("a viewer, and a member with no access to the space, are refused on the server", async () => {
  const t = await setup();
  const { space: other } = await createSpace({ userId: OWNER, workspaceId: t.workspace.id, name: "Other", requestId: "req-move-02" }, { redis: t.redis });
  await t.job("a");
  const at = await t.seen("a");
  const member = (role, spaces, n) => setMembership({ actorId: OWNER, workspaceId: t.workspace.id, userId: GUEST, role, spaces, requestId: `req-move-m${n}` }, { redis: t.redis });
  await member("viewer", { [t.space.id]: { role: "viewer", canApprove: false } }, 1);
  await assert.rejects(t.run({ ...at, stage: "done" }, GUEST), { status: 403 });
  await member("contributor", { [other.id]: { role: "editor", canApprove: false } }, 2);
  await assert.rejects(t.run({ ...at, stage: "done" }, GUEST), (e) => [403, 404].includes(e.status));
  assert.equal((await t.store.getNow("job", "a")).stage, "active");
  // An editor of the other space cannot reach this job through that space.
  await assert.rejects(t.run({ ...at, stage: "done" }, GUEST, other.id), refused(404));
  await member("contributor", { [t.space.id]: { role: "editor", canApprove: false } }, 3);
  assert.equal((await t.run({ ...at, stage: "done" }, GUEST)).entry.by, `human:${GUEST}`);
});

test("a job that changed since the screen read it is refused, and nothing is saved", async () => {
  const t = await setup();
  await t.job("a");
  const old = await t.seen("a");
  await t.store.setNow("job", "a", { stage: "done", stage_at: 9 });
  await assert.rejects(t.run({ ...old, stage: "open" }), refused(409, /in Done now.*nothing was saved/));
  // It left the stage and came back, so the stage alone looks the same.
  await t.store.setNow("job", "a", { stage: "active", stage_at: 10 });
  await assert.rejects(t.run({ ...old, stage: "open" }), refused(409, /in Active now/));
  assert.equal((await t.log("a")).length, 0);
  assert.equal((await t.store.getNow("job", "a")).stage_at, 10);
});

test("a change between the read and the write also wins", async () => {
  const t = await setup();
  await t.job("a");
  const at = await t.seen("a");
  let raced = false;
  t.before = async (c) => {
    if (raced || !isMove(c)) return;
    raced = true;
    await t.store.setNow("job", "a", { stage: "blocked", stage_at: 7, blocked_on: vendor });
  };
  await assert.rejects(t.run({ ...at, stage: "done" }), refused(409, /in Blocked now/));
  assert.deepEqual([raced, (await t.store.getNow("job", "a")).stage, (await t.log("a")).length], [true, "blocked", 0]);
});

test("a drag never ends the wait on a decision or a task", async () => {
  const t = await setup();
  const lm = createLogmem({ redis: t.redis, space: t.space.namespace, surface: "codex", sessionId: "s1", defaultAgent: "atlas" });
  await lm.callTool("logmem_assign", { job: "ship", title: "Ship it" });
  await lm.callTool("logmem_ask", { where: "job:ship", question: "Ship the release?", action: "npm publish" });
  const job = (await t.screen()).find((j) => j.id === "ship");
  assert.deepEqual([job.stage, job.waits.map((w) => w.type)], ["blocked", ["decision"]]);
  assert.ok(job.waits[0].ref, "the screen can link to the decision");
  const before = await t.store.getNow("job", "ship"), entries = (await t.log("ship")).length;
  for (const stage of ["open", "active", "done"]) await assert.rejects(t.run({ ...(await t.seen("ship")), stage, open_ok: true }), refused(409, /waits on a decision/));
  assert.deepEqual(await t.store.getNow("job", "ship"), before);
  assert.equal((await t.log("ship")).length, entries);
  // A stage that an agent set by hand names a task without a list of waits.
  await t.job("b", { stage: "blocked", blocked_on: { type: "task", ref: "t1", note: "Sign" } });
  await assert.rejects(t.run({ ...(await t.seen("b")), stage: "active" }), refused(409, /waits on a task/));
});

test("Done says when a decision or a task is still open, and leaves it open", async () => {
  const t = await setup();
  const waits = [{ type: "decision", ref: "d1", note: "Pick one" }, { type: "task", ref: "t1", note: "Sign" }];
  await t.job("a", { waits });
  const at = await t.seen("a");
  await assert.rejects(t.run({ ...at, stage: "done" }), refused(409, /2 open decisions or tasks/));
  await t.run({ ...at, stage: "done", open_ok: true, note: "PR 12" });
  const now = await t.store.getNow("job", "a");
  assert.deepEqual([now.stage, now.waits], ["done", waits]);
  assert.equal((await t.log("a"))[0].summary, "done: PR 12");
});

test("a job with a log and no profile moves like any other", async () => {
  const t = await setup();
  await t.store.append("job", "loose", { kind: "progress", by: "agent:atlas", summary: "Started" });
  await t.run({ ...(await t.seen("loose")), stage: "done" });
  assert.equal((await t.store.getNow("job", "loose")).stage, "done");
});

test("a double drop writes once", async () => {
  const t = await setup();
  await t.job("a");
  const move = { ...(await t.seen("a")), stage: "done" };
  const both = await Promise.allSettled([t.run(move), t.run(move)]);
  assert.deepEqual(both.map((r) => r.status).sort(), ["fulfilled", "rejected"]);
  refused(409)(both.find((r) => r.status === "rejected").reason);
  assert.equal((await t.log("a")).length, 1);
});

test("Undo is one more move, and it puts the old reason back", async () => {
  const t = await setup();
  const parked = { type: "agent", ref: "codex", note: "The review", parked: true, until: "Friday" };
  await t.job("a", { stage: "blocked", blocked_on: parked });
  const out = await t.run({ ...(await t.seen("a")), stage: "active" });
  assert.deepEqual(out.was, { stage: "blocked", blocked_on: parked });
  await t.run({ job: "a", stage: out.was.stage, from: out.stage, seen_at: out.stage_at, blocked_on: out.was.blocked_on });
  const now = await t.store.getNow("job", "a");
  assert.deepEqual([now.stage, now.blocked_on], ["blocked", parked]);
  assert.deepEqual((await t.log("a")).map((e) => e.by), [me, me]);
  // Another change came first, so Undo is refused too.
  await assert.rejects(t.run({ job: "a", stage: "blocked", from: out.stage, seen_at: out.stage_at, blocked_on: parked }), refused(409));
});

test("a failed save changes nothing, and a lost log entry is written by the next move", async () => {
  const t = await setup();
  await t.job("a");
  t.before = down(isMove);
  await assert.rejects(t.run({ ...(await t.seen("a")), stage: "done" }), /storage is down/);
  t.before = async () => {};
  assert.deepEqual([(await t.store.getNow("job", "a")).stage, (await t.log("a")).length], ["active", 0]);

  t.before = down(isLogWrite);
  await assert.rejects(t.run({ ...(await t.seen("a")), stage: "done" }), /storage is down/);
  t.before = async () => {};
  assert.deepEqual([(await t.store.getNow("job", "a")).stage, (await t.log("a")).length], ["done", 0]);
  await t.run({ ...(await t.seen("a")), stage: "active" });
  assert.deepEqual((await t.log("a")).map((e) => e.summary), ["Stage -> done", "Stage -> active"]);
});

test("the board shows a move at once, keeps it until the server shows it, and then lets go", () => {
  const at = (id, stage, stageAt) => ({ id, stage, stageAt, updatedAt: stageAt, blockedNote: "x", blockedType: "external", blockedRef: null, waits: [] });
  const jobs = [at("a", "blocked", 5), at("b", "active", 6), at("c", "review", 1)];
  assert.equal(applyMoves(jobs, {}), jobs);
  const saving = applyMoves(jobs, { a: { to: "active" } });
  assert.deepEqual([saving[0].id, saving[0].stage, saving[0].blockedNote, saving[0].stageAt], ["a", "active", null, 5]);
  assert.equal(applyMoves(jobs, { a: { to: "active", at: 9 } })[0].stageAt, 9);
  // The server data has the move, or a newer one by somebody else.
  const read = [at("a", "done", 12), jobs[1], jobs[2]];
  assert.deepEqual(applyMoves(read, { a: { to: "active", at: 9 } }), read);
  assert.deepEqual(jobs.map(columnOf), jobs.map((j) => STAGES.find((s) => [j].filter((x) => matchesShow(x, s)).length)));
});

test("the screen offers no Undo the server would refuse, and does not deny a move that may be saved", async () => {
  const t = await setup();
  await t.job("a", { waits: [{ type: "decision", ref: "d1", note: "Pick one" }] });
  const out = await t.run({ ...(await t.seen("a")), stage: "blocked", blocked_on: vendor });
  await assert.rejects(t.run({ job: "a", stage: "active", from: out.stage, seen_at: out.stage_at }), refused(409, /waits on a decision/));
  const source = readFileSync(new URL("../apps/dashboard/app/(workspace)/space/[space]/components/move-job.tsx", import.meta.url), "utf8");
  assert.match(source, /to === 'blocked' && job\.waits\.length > 0\) notify\(.*status: 'restored'/);
  assert.match(source, /failed\.status >= 500 \? `LogMem had a problem\. The move of/);
});
