// Actions a person takes from the Next dashboard: the vanilla write functions, behind the same
// permission, intent, suspension and space rules.
process.env.LOGMEM_DECIDE_SECRET ||= "test-only-decide-key-0123456789abcdef";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createMemoryRedis } from "../src/lib/memory-redis.mjs";
import { createStore } from "../src/core/store.mjs";
import { createCoordItem } from "../src/core/coord.mjs";
import { buildView } from "../src/http/view.mjs";
import { createWorkspace, setMembership } from "../src/http/workspaces.mjs";
import { actionRefusal, actionRule, createJob, runSpaceAction } from "../src/http/space-actions.mjs";
import { resolveDashboardViewer } from "../apps/dashboard/lib/server/viewer.mjs";
import { ActionError, approveProblem, blockedJobAction, decisionLock, sendAction } from "../apps/dashboard/lib/actions-model.mjs";
import { answeredText, filterAnswered, splitDecisions, toTrayItem } from "../apps/dashboard/lib/decisions-model.mjs";
import { normalizeJobs } from "../apps/dashboard/lib/work-model.mjs";
import { buildComments, buildJobDetail, buildTask, recordId, safeHref } from "../apps/dashboard/lib/job-detail-model.mjs";
import { discussion } from "../src/http/interactions.mjs";
import { createPlan } from "../src/core/plans.mjs";
import { agentAssignees, memberAssignees } from "../src/http/assignees.mjs";
import { readWorkspace } from "../src/http/workspaces.mjs";
import { getCoordItem } from "../src/core/coord.mjs";
import { buildRequest, requestHref } from "../apps/dashboard/lib/request-model.mjs";
import { createBlocker, getBlocker, normalizeWalkthrough, WALKTHROUGH_LIMITS, WRITER_STEPS } from "../src/core/blockers.mjs";
import { blankStep, draftProblem, firstOpen, LIMITS, MAX_STEPS, previewSteps, toDraft, toWalkthrough } from "../apps/dashboard/lib/walkthrough-model.mjs";
import { FLEET_WORKSPACE_ID } from "../src/http/fleet-admin.mjs";
import { setRole } from "../src/http/admin-roles.mjs";
import { createLogmem } from "./space-context.mjs";

const OWNER = "user_owner0000000001", GUEST = "user_guest0000000001";
const me = `human:${OWNER}`;

async function setup() {
  const redis = createMemoryRedis();
  const { workspace, space } = await createWorkspace({ userId: OWNER, name: "Acme", firstSpaceName: "Ops", requestId: "req-act-01" }, { redis });
  const viewer = (userId, action) => resolveDashboardViewer({ workspaceId: workspace.id, spaceId: space.id, action }, { redis, env: {}, session: async () => ({ status: "signed-in", userId }) });
  // What the route does: the action picks the permission, the viewer is resolved with it.
  const run = async (op, fields = {}, userId = OWNER) => runSpaceAction(await viewer(userId, actionRule(op).permission), { ...fields, op }, { redis, env: {} });
  return { redis, workspace, space, viewer, run, store: createStore(redis, { space: space.namespace }) };
}

async function ask(t, extra = {}) {
  const lm = createLogmem({ workRules: "warn", redis: t.redis, space: t.space.namespace, surface: "codex", sessionId: "s1" });
  await lm.callTool("logmem_start", { agent: "atlas" });
  await lm.callTool("logmem_assign", { job: "ship", title: "Ship it" });
  await lm.callTool("logmem_ask", { where: "job:ship", question: "Ship the release?", action: "npm publish", ...extra });
  return waiting(t);
}
const waiting = async (t) => (await buildView(t.redis, t.space.namespace, "decisions", { person: me })).waiting[0];
const refused = (code) => (e) => { assert.equal(actionRefusal(e)?.body.code ?? actionRefusal(e)?.status, code); return true; };

test("each action needs its own permission, and an unknown one is refused", () => {
  assert.deepEqual(actionRule("decide"), { permission: "approve", intent: "decide" });
  for (const op of ["confirm_done", "keep_open", "nudge", "unblock", "move_job", "plan_priority", "comment", "task_step", "task_done", "task_cant_do", "create_job"]) assert.deepEqual(actionRule(op), { permission: "write", intent: "work" });
  for (const op of ["lanes", "constructor", "", undefined, {}]) assert.throws(() => actionRule(op), refused("invalid_action"));
});

test("a viewer cannot take any action, and a contributor without approval cannot decide", async () => {
  const t = await setup();
  const role = (r, n) => setMembership({ actorId: OWNER, workspaceId: t.workspace.id, userId: GUEST, role: r, spaces: { [t.space.id]: { role: r === "viewer" ? r : "editor", canApprove: false } }, requestId: `req-member-${n}` }, { redis: t.redis });
  await role("viewer", 1);
  for (const op of ["decide", "confirm_done", "keep_open", "nudge", "unblock", "move_job", "create_job"]) await assert.rejects(t.run(op, { job: "x", title: "X" }, GUEST), { status: 403 });
  await role("contributor", 2);
  await assert.rejects(t.run("decide", {}, GUEST), { status: 403 });
  assert.equal((await t.run("create_job", { job: "task-1", title: "Allowed" }, GUEST)).ok, true);
});

test("approve needs the version on screen, and a typed confirmation when it cannot be undone", async () => {
  const t = await setup();
  const a = await ask(t);
  assert.ok(a.ask_digest);
  await assert.rejects(t.run("decide", { trail: a.trail, verdict: "approve", confirm: "approve" }), refused("reload_required"));
  await assert.rejects(t.run("decide", { trail: a.trail, verdict: "approve", confirm: "approve", expected_hash: "0".repeat(64) }), refused("stale_ask"));
  await assert.rejects(t.run("decide", { trail: a.trail, verdict: "approve", expected_hash: a.ask_digest }), refused("confirm_required"));
  assert.ok(await waiting(t), "nothing was decided");
  const r = await t.run("decide", { trail: a.trail, verdict: "approve", confirm: "approve", expected_hash: a.ask_digest, by: "human:forged" });
  assert.equal(r.entry.by, me);
  assert.equal(await waiting(t), undefined);
  await assert.rejects(t.run("decide", { trail: a.trail, verdict: "reject", note: "No", expected_hash: a.ask_digest }), refused("not_pending"));
});

test("the Decisions page sorts asks into open, postponed and answered", async () => {
  const t = await setup();
  const page = async () => splitDecisions(await buildView(t.redis, t.space.namespace, "decisions", { person: me }), "ops");
  const card = (d) => toTrayItem(d, { space: "ops", person: me, canApprove: true, now: Date.now() });
  assert.deepEqual(await page(), { open: [], later: [], answered: [] });
  const a = await ask(t, { reversible: true });
  const open = card((await page()).open[0]);
  assert.deepEqual([open.irreversible, open.deferred, open.locked, open.commentHref], [false, false, null, `/space/ops/decisions/${encodeURIComponent(a.trail)}#comments`]);
  await t.run("decide", { trail: a.trail, verdict: "defer", note: "After lunch", expected_hash: a.ask_digest });
  const after = await page();
  assert.deepEqual([after.open.length, after.later.length], [0, 1]);
  assert.match(card(after.later[0]).deferredText, /^Postponed .+ by .+: After lunch$/);
  await t.run("decide", { trail: a.trail, verdict: "reject", note: "Fix the changelog", expected_hash: open.digest });
  const end = await page();
  assert.deepEqual([end.open.length, end.later.length], [0, 0]);
  const [d] = end.answered;
  assert.deepEqual([d.summary, d.askedBy, d.answeredBy, d.verdict.label, d.note, d.action, d.where, d.href], [a.summary, "atlas", OWNER, "Changes requested", "Fix the changelog", "npm publish", "ship", "/space/ops/work/ship"]);
  const found = (query, agent) => filterAnswered(end.answered, { query, agent }).length;
  assert.deepEqual([found("changelog RELEASE"), found("changelog missing"), found("", "atlas"), found("", "bob")], [1, 0, 1, 0]);
  assert.match(answeredText(end.answered, "ops"), /^LogMem answered decisions\nSpace: ops\n- Ship the release\? \| Changes requested \| user_owner0000000001 \| \d{4}-.+ \| trail \S+$/);
  // An unknown verdict or a missing answer still shows a row.
  assert.deepEqual(splitDecisions({ decided: [{ ask: { trail: "x" }, answer: { payload: { verdict: "constructor" } } }, null] }, "ops").answered.map((r) => [r.summary, r.verdict.label]), [["Untitled decision", "Answered"]]);
});

test("a question that still waits stays in the decisions view after the log moves on", async () => {
  const t = await setup();
  const a = await ask(t);
  for (const [ns, id] of [["job", "ship"], ["agent", "atlas"]]) for (let i = 1; i <= 110; i++) await t.store.append(ns, id, { ts: a.ts + i, kind: "progress", by: "agent:atlas", trail: `p-${ns}-${i}`, summary: `Step ${i}` });
  const old = await waiting(t);
  assert.deepEqual([old?.trail, old?.ask_digest, old?.where], [a.trail, a.ask_digest, a.where]);
  await t.run("decide", { trail: a.trail, verdict: "approve", confirm: "approve", expected_hash: old.ask_digest });
  assert.equal(await waiting(t), undefined);
});

test("reject keeps the note, and decide later keeps the decision open", async () => {
  const t = await setup();
  const a = await ask(t, { reversible: true });
  await t.run("decide", { trail: a.trail, verdict: "defer", expected_hash: a.ask_digest });
  assert.ok((await waiting(t)).deferred);
  const r = await t.run("decide", { trail: a.trail, verdict: "reject", note: "Fix the changelog", expected_hash: a.ask_digest });
  assert.equal(r.entry.payload.note, "Fix the changelog");
  assert.equal(await waiting(t), undefined);
});

test("confirm done, keep open, unblock and nudge write as the signed-in person, at server time", async () => {
  const t = await setup();
  for (const id of ["a", "b", "c"]) { await t.store.setWho("job", id, { title: id }); await t.store.setNow("job", id, { stage: "active", owner: "agent:atlas" }); }
  const forged = { by: "human:forged", now: 1, space: "other" };
  const start = Date.now();
  const done = await t.run("confirm_done", { job: "a", ...forged });
  assert.deepEqual([done.entry.by, done.entry.ts >= start], [me, true]);
  assert.equal((await t.store.getNow("job", "a")).stage, "done");
  await assert.rejects(t.run("confirm_done", { job: "a" }), refused(409));

  await t.run("keep_open", { job: "b", ...forged });
  assert.equal((await t.store.getNow("job", "b")).reconcile_dismissed.by, me);

  await t.store.setNow("job", "c", { stage: "blocked", stage_at: 5, blocked_on: { type: "external", note: "vendor" } });
  await assert.rejects(t.run("unblock", { job: "c" }), refused(400));
  await t.run("unblock", { job: "c", note: "The vendor replied" });
  assert.equal((await t.store.getNow("job", "c")).stage, "active");

  assert.equal((await t.run("nudge", { job: "b", ...forged })).to, "atlas");
  assert.equal((await t.store.readLog("agent", "atlas")).at(-1).by, me);
});

test("a handoff nudge replays the same request and refuses a second one for an hour", async () => {
  const t = await setup();
  const ts = Date.now();
  const made = await createCoordItem(t.store, { type: "handoff", from: "atlas", to: "quill", where: "agent:atlas", summary: "Review it", request_trail: "handoff-1", trail: "handoff-1", created_at: ts, ts });
  const item = made.id ?? made.item?.id;
  assert.ok(item, JSON.stringify(made));
  const request_id = "11111111-2222-3333-4444-555555555555";
  const first = await t.run("nudge", { item, request_id });
  assert.deepEqual(await t.run("nudge", { item, request_id }), JSON.parse(JSON.stringify(first)));
  assert.equal((await t.store.readLog("agent", "quill")).filter((e) => e.kind === "ping").length, 1);
  await assert.rejects(t.run("nudge", { item, request_id: request_id.replace("1", "2") }), refused(429));
  await assert.rejects(t.run("nudge", { item, request_id: "bad:key" }), refused("invalid_request"));
});

test("a new task is open, owned by the person, and cannot be added twice", async () => {
  const t = await setup();
  await t.run("create_job", { job: "task-1", title: "  Call the vendor  " });
  assert.equal((await t.store.getWho("job", "task-1")).title, "Call the vendor");
  const now = await t.store.getNow("job", "task-1");
  assert.deepEqual([now.stage, now.owner], ["open", me]);
  await assert.rejects(t.run("create_job", { job: "task-1", title: "Again" }), refused("job_exists"));
  for (const bad of [{ job: "a:b", title: "x" }, { job: "ok", title: " " }, { job: "ok", title: "x".repeat(121) }]) await assert.rejects(t.run("create_job", bad), refused("invalid_job"));
});

test("a second try completes a new task that stopped half way", async () => {
  for (const broken of ["setNow", "append"]) {
    const t = await setup();
    const fails = { ...t.store, [broken]: async () => { throw new Error("storage"); } };
    await assert.rejects(createJob(fails, { job: "task-1", title: "Call", by: me }), /storage/);
    await assert.rejects(createJob(t.store, { job: "task-1", title: "Call", by: `human:${GUEST}` }), refused("job_exists"));
    await createJob(t.store, { job: "task-1", title: "Call", by: me });
    const now = await t.store.getNow("job", "task-1");
    assert.deepEqual([now.stage, now.owner], ["open", me]);
    assert.equal((await t.store.readLog("job", "task-1")).length, 1);
    await assert.rejects(createJob(t.store, { job: "task-1", title: "Call", by: me }), refused("job_exists"));
  }
});

test("a comment lands once on the job log, and a retry returns the first one", async () => {
  const t = await setup();
  await t.run("create_job", { job: "task-1", title: "Call" });
  const send = { job: "task-1", text: "Use the new number", request_id: "11111111-2222-3333-4444-555555555555" };
  await t.run("comment", send);
  assert.equal((await t.run("comment", send)).replayed, true);
  const said = (await t.store.readLog("job", "task-1")).filter((e) => e.kind === "memo");
  assert.deepEqual(said.map((e) => [e.by, e.summary]), [[me, "Use the new number"]]);
  const page = buildComments(await discussion(t.store, { type: "job", id: "task-1" }, { by: me }));
  assert.deepEqual(page.map((c) => c.summary), ["Use the new number"]);
  await assert.rejects(t.run("comment", { ...send, job: "none", request_id: "22222222-2222" }), refused(404));
  await assert.rejects(t.run("comment", { ...send, text: " ", request_id: "33333333-2222" }), refused(400));
  await assert.rejects(t.run("comment", { job: "task-1", text: "x" }), refused(400));
});

test("a comment on a decision, a task or a plan lands on its log and changes nothing else", async () => {
  const t = await setup();
  await setMembership({ actorId: OWNER, workspaceId: t.workspace.id, userId: GUEST, role: "contributor", spaces: { [t.space.id]: { role: "editor", canApprove: false } }, requestId: "req-act-02" }, { redis: t.redis });
  const a = await ask(t);
  await createBlocker(t.store, { trail: "t-1", to: me, by: "agent:atlas", where: "job:ship", summary: "Add the token", created_at: 1, walkthrough: normalizeWalkthrough({ steps: [{ title: "Open", go: "Settings" }], reply: "Done" }) });
  await createPlan(t.store, { id: "launch", title: "Launch" });
  const say = (type, id, n, user) => t.run("comment", { type, id, text: `About ${type}`, request_id: `4444444${n}-2222` }, user);
  await say("decision", a.trail, 1);
  await say("task", "t-1", 2);
  await say("plan", "launch", 3);
  for (const [type, id] of [["decision", a.trail], ["task", "t-1"], ["plan", "launch"]]) {
    assert.deepEqual(buildComments(await discussion(t.store, { type, id }, { by: me })).map((c) => c.summary), [`About ${type}`]);
  }
  const memos = async (ns, id) => (await t.store.readLog(ns, id)).filter((e) => e.kind === "memo").map((e) => e.summary).sort();
  assert.deepEqual(await memos("job", "ship"), ["About decision", "About task"]);
  assert.deepEqual(await memos("channel", "plan-launch"), ["About plan"]);
  assert.equal((await waiting(t)).trail, a.trail, "the decision still waits");
  assert.ok(!(await getBlocker(t.store, "t-1")).done, "the task is still open");
  // A person who is not in the task cannot see it, so they cannot comment on it.
  await assert.rejects(say("task", "t-1", 4, GUEST), refused(404));
  await say("decision", a.trail, 5, GUEST);
  for (const [type, id] of [["agent", "atlas"], [undefined, "x"]]) await assert.rejects(say(type, id, 6), refused("invalid_request"));
  await assert.rejects(say("plan", "none", 7), refused(404));
  await assert.rejects(say("coord", "ci_" + "a".repeat(24), 8), refused(404));
});

const VIEWER = "user_viewer000000001";
async function team() {
  const t = await setup();
  const add = (userId, role, space, n) => setMembership({ actorId: OWNER, workspaceId: t.workspace.id, userId, role, spaces: { [t.space.id]: space }, requestId: `req-team-0${n}` }, { redis: t.redis });
  await add(GUEST, "contributor", { role: "editor", canApprove: true }, 1);
  await add(VIEWER, "viewer", { role: "viewer", canApprove: false }, 2);
  await t.store.setWho("agent", "atlas", { name: "Atlas" });
  await t.store.setWho("agent", "nova", { name: "Nova" });
  return t;
}

test("a manager gives a job to an agent or to a person who can edit the space", async () => {
  const t = await team();
  await t.run("create_job", { job: "ship", title: "Ship it" });
  const owner = async () => (await t.store.getNow("job", "ship")).owner;
  const move = (to, expected_owner, n, extra = {}, user) => t.run("reassign", { type: "job", id: "ship", to, expected_owner, reason: "Free this week", request_id: `5555555${n}-2222`, ...extra }, user);
  assert.deepEqual(actionRule("reassign"), { permission: "manage-members", intent: "work" });
  await assert.rejects(move("agent:atlas", me, 1, {}, GUEST), refused("forbidden"));
  await assert.rejects(move("agent:atlas", "agent:nova", 2), refused(409));
  await assert.rejects(move("agent:ghost", me, 3), refused(404));
  await assert.rejects(move(`human:${VIEWER}`, me, 4), refused("invalid_assignee"));
  await assert.rejects(move("human:user_stranger00000001", me, 5), refused("invalid_assignee"));
  await assert.rejects(move("agent:atlas", me, 6, { reason: " " }), refused(400));
  await assert.rejects(move("agent:atlas", me, 7, { type: "decision" }), refused("invalid_request"));
  assert.equal(await owner(), me);
  await move("agent:atlas", me, 8);
  assert.equal((await move("agent:atlas", me, 8)).replayed, true);
  assert.equal(await owner(), "agent:atlas");
  assert.equal((await t.store.readLog("agent", "atlas")).filter((e) => e.kind === "assigned").length, 1);
  await move(`human:${GUEST}`, "agent:atlas", 9);
  assert.equal(await owner(), `human:${GUEST}`);
  const view = buildJobDetail(await buildView(t.redis, t.space.namespace, "job", { id: "ship" }));
  assert.equal(view.ownerRef, `human:${GUEST}`);
});

test("a job with no owner can get one, and only while it still has none", async () => {
  const t = await team();
  const give = (id, n) => t.run("reassign", { type: "job", id, to: "agent:atlas", expected_owner: "", reason: "Nobody has it", request_id: `8888888${n}-2222` });
  await t.store.setWho("job", "bare", { title: "No Now" });
  await t.store.setWho("job", "staged", { title: "Only a stage" });
  await t.store.setNow("job", "staged", { stage: "open" });
  await t.store.setWho("job", "empty", { title: "Null owner", owner: null });
  await t.store.setNow("job", "empty", { stage: "open", owner: null });
  for (const [n, id] of ["bare", "staged", "empty"].entries()) {
    await give(id, n);
    assert.equal((await t.store.getNow("job", id)).owner, "agent:atlas");
    await assert.rejects(give(id, n + 5), refused(409));
  }
});

test("a manager gives a task to another person, and its ticks stay", async () => {
  const t = await team();
  await createBlocker(t.store, { trail: "t-1", to: me, by: "agent:atlas", where: "job:ship", summary: "Add the token", created_at: 1, walkthrough: normalizeWalkthrough({ steps: [{ title: "Open", go: "Settings" }, { title: "Save", go: "Settings" }], reply: "Done" }) });
  await t.run("task_step", { trail: "t-1", step: 0, checked: true, rev: 0 });
  const move = (to, n) => t.run("reassign", { type: "task", id: "t-1", to, expected_owner: me, reason: "On holiday", request_id: `6666666${n}-2222` });
  await assert.rejects(move("agent:nova", 1), refused(400));
  await move(`human:${GUEST}`, 2);
  const rec = await getBlocker(t.store, "t-1");
  assert.deepEqual([rec.to, rec.steps_done], [`human:${GUEST}`, [0]]);
  assert.equal(buildTask(rec, me), null);
  assert.equal(buildTask(rec, `human:${GUEST}`).toRef, `human:${GUEST}`);
});

test("the list of new owners holds registered agents and people who can edit", async () => {
  const t = await team();
  const { w } = await readWorkspace(t.redis, t.workspace.id);
  assert.deepEqual((await agentAssignees(t.store)).map((a) => a.id).sort(), ["agent:atlas", "agent:nova"]);
  assert.deepEqual(memberAssignees(w, t.space.id).map((a) => a.id).sort(), [me, `human:${GUEST}`].sort());
  assert.deepEqual(memberAssignees(w, "another"), []);
  w.members[GUEST].label = "sam@example.com";
  assert.equal(memberAssignees(w, t.space.id).find((a) => a.id === `human:${GUEST}`).label, "sam@example.com");
});

test("a manager resolves a request with a reply, and only once", async () => {
  const t = await team();
  const now = Date.now();
  const { id } = await createCoordItem(t.store, { requestTrail: "hand-1", from: "agent:nova", to: "agent:atlas", where: "job:ship", summary: "Take the build", createdAt: now });
  const read = async (at = now) => buildRequest(await getCoordItem(t.store, t.store.space, id), t.store.space, at);
  assert.deepEqual([(await read()).label, (await read(now + 9e8)).label, (await read()).job], ["Waiting", "Overdue", "ship"]);
  assert.equal(buildRequest(await getCoordItem(t.store, t.store.space, id), "other", now), null);
  await t.run("comment", { type: "coord", id, text: "Is this still needed?", request_id: "77777770-2222" });
  const end = (n, user, expected_owner = "agent:atlas", reply = "Not needed. The build is out.") => t.run("resolve_request", { id, reply, expected_owner, request_id: `7777777${n}-2222` }, user);
  await assert.rejects(end(1, GUEST), refused("forbidden"));
  await assert.rejects(end(2, OWNER, "agent:nova"), refused(409));
  await assert.rejects(end(3, OWNER, "agent:atlas", ""), refused(400));
  assert.equal((await read()).open, true);
  await end(4);
  assert.equal((await end(4)).replayed, true);
  await assert.rejects(end(5), refused(409));
  const done = await read();
  assert.deepEqual([done.open, done.label, done.settledBy, done.note], [false, "Resolved", OWNER, null]);
  const said = buildComments(await discussion(t.store, { type: "coord", id }, { by: me }));
  assert.ok(said.some((c) => c.summary.endsWith("Not needed. The build is out.")));
  assert.equal(said.length, 2);
});

test("a request says how it ended", () => {
  const rec = (response, disposition) => { const r = buildRequest({ id: "ci_1", space: "ops", response, disposition, to: "agent:atlas", from: "agent:nova" }, "ops", 1); return [r.label, r.note]; };
  assert.deepEqual(rec("answered", "accepted"), ["Accepted", null]);
  assert.deepEqual(rec("answered", "answered"), ["Answered", null]);
  assert.deepEqual(rec("declined", "No time"), ["Declined", "No time"]);
  assert.deepEqual(rec("declined", "withdrawn: sent twice"), ["Withdrawn", "sent twice"]);
  assert.deepEqual(rec("answered", "closed: job done"), ["Closed", "job done"]);
  assert.equal(requestHref("ops", { id: "ci_1" }), "/space/ops/requests/ci_1#comments");
  assert.equal(requestHref("ops", { id: "ci_1", source: "agent_log", where: "job:a b" }), "/space/ops/work/a%20b#comments");
  assert.equal(requestHref("ops", { id: "ci_1", source: "agent_log", where: "channel:x" }), "/space/ops/activity");
});

const WALK = { steps: [{ title: "Open the vault", go: "https://vault.example.com" }, { title: "Add the token", see: "A green banner" }], done_when: "It shows", reply: "Done" };

test("a person writes a walkthrough for a teammate, and a lost answer or a half save gives one task", async () => {
  const t = await team();
  await t.run("create_job", { job: "ship", title: "Ship it" });
  const write = (n, extra = {}, user) => t.run("write_walkthrough", { job: "ship", to: `human:${GUEST}`, summary: "Add the npm token", walkthrough: WALK, request_id: `9999999${n}-2222`, ...extra }, user);
  await assert.rejects(write(1, {}, VIEWER), refused("forbidden"));
  await assert.rejects(write(1, { to: `human:${VIEWER}` }), refused("invalid_assignee"));
  await assert.rejects(write(1, { to: "human:user_stranger00000001" }), refused("invalid_assignee"));
  await assert.rejects(write(1, { request_id: undefined }), refused("invalid_request"));
  await assert.rejects(write(1, { job: "none" }), refused(409));
  await assert.rejects(write(1, { walkthrough: { steps: [{ title: "Paste sk-live-abcdefghijklmnop12" }] } }), refused(409));
  assert.equal((await t.store.getNow("job", "ship")).stage, "open");

  const { task } = await write(1);
  assert.deepEqual([task.to, task.by, task.walkthrough.steps.length], [`human:${GUEST}`, me, 2]);
  assert.equal((await write(1)).replayed, true);
  // Stop after the log entry, and after the record: the next try completes each one.
  await write(2);
  const second = `walkthrough-ship-99999992-2222`;
  await t.redis("DEL", `lm:${t.store.space}:blocker:${second}`);
  await write(2);
  await t.store.setNow("job", "ship", { waits: [], blocked_on: null, stage: "open" });
  await write(2);
  assert.deepEqual((await t.store.getNow("job", "ship")).waits.map((w) => w.ref), [second]);
  assert.equal((await t.store.readLog("job", "ship")).filter((e) => e.kind === "handoff").length, 2);
  // A person who leaves the name out writes it for themself.
  assert.equal((await write(3, { to: undefined }, GUEST)).task.to, `human:${GUEST}`);
});

test("only the writer edits a walkthrough, and only before the first tick", async () => {
  const t = await team();
  await t.run("create_job", { job: "ship", title: "Ship it" });
  const { task } = await t.run("write_walkthrough", { job: "ship", to: `human:${GUEST}`, summary: "One", walkthrough: WALK, request_id: "99999991-2222" });
  const edit = (summary, user, extra = {}) => t.run("write_walkthrough", { trail: task.trail, to: `human:${GUEST}`, summary, walkthrough: { steps: [{ title: "Only step" }] }, rev: 1, ...extra }, user);
  await assert.rejects(edit("Two", GUEST), refused("not_found"));
  await assert.rejects(edit("Two", OWNER, { trail: "" }), refused("not_found"));
  await assert.rejects(edit("Two", OWNER, { rev: undefined }), refused("invalid_request"));
  assert.equal((await edit("Two")).task.rev, 2);
  // A second try after a lost answer changes nothing. Other text on the old version is refused.
  assert.deepEqual([(await edit("Two")).replayed, (await getBlocker(t.store, task.trail)).rev], [true, 2]);
  await assert.rejects(edit("Older"), refused(409));
  const canEdit = async (who) => buildTask(await getBlocker(t.store, task.trail), who).canEdit;
  assert.deepEqual([await canEdit(me), await canEdit(`human:${GUEST}`)], [true, false]);
  await t.run("task_step", { trail: task.trail, step: 0, checked: true, rev: 2 }, GUEST);
  await t.run("task_step", { trail: task.trail, step: 0, checked: false, rev: 2 }, GUEST);
  assert.equal(await canEdit(me), false);
  await assert.rejects(edit("Three", OWNER, { rev: 2 }), refused(409));
});

test("an old edit page cannot take a walkthrough back from its new owner, or reopen a finished job", async () => {
  const t = await team();
  await t.run("create_job", { job: "ship", title: "Ship it" });
  const write = (n) => t.run("write_walkthrough", { job: "ship", to: `human:${GUEST}`, summary: "One", walkthrough: WALK, request_id: `9999999${n}-2222` });
  const { task } = await write(1);
  await t.run("reassign", { type: "task", id: task.trail, to: me, expected_owner: `human:${GUEST}`, reason: "Mine", request_id: "88888888-1111" });
  await assert.rejects(t.run("write_walkthrough", { trail: task.trail, rev: task.rev, to: `human:${GUEST}`, summary: "Two", walkthrough: WALK }), refused(409));
  const now = await getBlocker(t.store, task.trail);
  assert.deepEqual([now.to, now.summary], [me, "One"]);
  // A second try of a saved walkthrough leaves a job that moved on as it is, linked or not.
  for (const moved of [{ stage: "active", blocked_on: null }, { stage: "done", blocked_on: null }, { stage: "done", waits: [] }]) {
    await t.store.setNow("job", "ship", moved);
    assert.equal((await write(1)).replayed, true);
    assert.equal((await t.store.getNow("job", "ship")).stage, moved.stage);
  }
  await assert.rejects(write(2), refused(409));
  assert.equal((await t.store.getNow("job", "ship")).stage, "done");
});

test("the writer's form keeps the server's limits and round-trips a stored walkthrough", () => {
  const { steps, ...max } = LIMITS;
  assert.equal(MAX_STEPS, WRITER_STEPS);
  assert.deepEqual(max, { title: WALKTHROUGH_LIMITS.title, go: WALKTHROUGH_LIMITS.field, detail: WALKTHROUGH_LIMITS.detail, cmd: WALKTHROUGH_LIMITS.cmd, see: WALKTHROUGH_LIMITS.field, doneWhen: WALKTHROUGH_LIMITS.field, reply: WALKTHROUGH_LIMITS.detail });
  const draft = toDraft({ summary: "One", to: me, walkthrough: WALK });
  assert.deepEqual(toWalkthrough(draft), WALK);
  assert.deepEqual(toWalkthrough({ ...draft, reply: " ", steps: [{ ...blankStep(), title: " Go ", key: 4 }] }), { steps: [{ title: "Go" }], done_when: "It shows" });
  assert.equal(draftProblem(draft), null);
  assert.equal(draftProblem({ ...draft, summary: " " }).field, "walk-title");
  assert.equal(draftProblem({ ...draft, to: "atlas" }).field, "walk-to");
  assert.equal(draftProblem({ ...draft, steps: [draft.steps[0], blankStep()] }).field, "walk-step-1");
  assert.deepEqual(previewSteps(draft).map((s) => [s.href, s.see]), [["https://vault.example.com/", null], [null, "A green banner"]]);
  assert.deepEqual([[], [{ done: true }], [{ done: true }, { done: false }]].map(firstOpen), [0, 1, 1]);
});

test("a finished job takes no walkthrough", () => {
  const can = (id, stage, who = {}) => buildJobDetail({ id, who, now: { stage }, log: [{}] }).canWalk;
  assert.deepEqual([can("a", "open"), can("a", "done"), can("a:b", "open"), can("a", "open", null)], [true, false, false, false]);
});

test("only the person a task is for can tick, finish or send it back", async () => {
  const t = await setup();
  await t.run("create_job", { job: "task-1", title: "Call" });
  const make = (trail, to = me) => createBlocker(t.store, { trail, to, by: "agent:atlas", where: "job:task-1", summary: "Add the token", created_at: 1, walkthrough: normalizeWalkthrough({ steps: [{ title: "Open", go: "https://x.test" }, { title: "Save", go: "Settings" }], reply: "Done" }) });
  await make("t-1"); await make("t-2"); await make("t-3", `human:${GUEST}`);
  for (const op of ["task_step", "task_done", "task_cant_do"]) await assert.rejects(t.run(op, { trail: "t-3", step: 0, checked: true, reason: "x" }), refused("not_found"));
  assert.equal(buildTask(await getBlocker(t.store, "t-3"), me), null);
  await t.run("task_step", { trail: "t-1", step: 1, checked: true, rev: 0 });
  const seen = buildTask(await getBlocker(t.store, "t-1"), me);
  assert.deepEqual(seen.steps.map((s) => [s.done, s.href]), [[false, "https://x.test/"], [true, null]]);
  await assert.rejects(t.run("task_step", { trail: "t-1", step: 0, checked: true, rev: 5 }), refused(409));
  await t.run("task_done", { trail: "t-1", note: "All set" });
  assert.deepEqual(buildTask(await getBlocker(t.store, "t-1"), me).closed, { cantDo: false, note: "All set" });
  await assert.rejects(t.run("task_cant_do", { trail: "t-2", reason: " " }), refused(409));
  await t.run("task_cant_do", { trail: "t-2", reason: "No access" });
  assert.deepEqual(buildTask(await getBlocker(t.store, "t-2"), me).closed, { cantDo: true, note: "No access" });
});

test("a fleet admin can open and finish a task that names another person", async () => {
  const redis = createMemoryRedis(), fleetRedis = createMemoryRedis(), env = { LOGMEM_CUSTOMER_DASHBOARD: "1", LOGMEM_VIEW_SPACES: "madez", LOGMEM_REST_URL: "https://fleet.example.test", LOGMEM_REST_TOKEN: "t" };
  await setRole({ actorId: "break-glass", userId: OWNER, role: "admin", redis });
  const viewer = await resolveDashboardViewer({ workspaceId: FLEET_WORKSPACE_ID, spaceId: "madez", action: "write" }, { redis, fleetRedis, env, session: async () => ({ status: "signed-in", userId: OWNER }) });
  const store = createStore(fleetRedis, { space: "madez" });
  await createBlocker(store, { trail: "t-1", to: "human:mikey", by: "agent:atlas", where: "job:task-1", summary: "Add the token", created_at: 1, walkthrough: normalizeWalkthrough({ steps: [{ title: "Open" }] }) });
  const page = async () => buildTask(await getBlocker(store, "t-1"), viewer.person, viewer.isFleetAdmin);
  assert.deepEqual([(await page()).mine, (await page()).canFinish], [false, true]);
  await runSpaceAction(viewer, { op: "task_step", trail: "t-1", step: 0, checked: true, rev: 0 }, { redis, env });
  await runSpaceAction(viewer, { op: "task_done", trail: "t-1" }, { redis, env });
  assert.equal((await getBlocker(store, "t-1")).done_by, viewer.person);
});

test("the job page shows the stored job, and nothing for an unknown one", async () => {
  const t = await setup();
  const ask1 = await ask(t);
  const view = async (id) => buildJobDetail(await buildView(t.redis, t.space.namespace, "job", { id }));
  const job = await view("ship");
  assert.deepEqual([job.title, job.stage, job.blockedType, job.decisions.map((d) => d.trail)], ["Ship it", "blocked", "decision", [ask1.trail]]);
  assert.equal(await view("none"), null);
  assert.deepEqual(["a%20b", "%E0", "../x", "", "job-1", "t%3A1", "a%40b%2B1"].map(recordId), [null, null, null, null, "job-1", "t:1", "a@b+1"]);
  assert.equal(safeHref("javascript:alert(1)"), null);
});

test("a suspended account and a changed membership cannot write", async () => {
  const t = await setup();
  const old = await t.viewer(OWNER, "write");
  await setMembership({ actorId: OWNER, workspaceId: t.workspace.id, userId: GUEST, role: "viewer", spaces: { [t.space.id]: { role: "viewer", canApprove: false } }, requestId: "req-member-9" }, { redis: t.redis });
  await assert.rejects(runSpaceAction(old, { op: "create_job", job: "x", title: "X" }, { redis: t.redis, env: {} }), { status: 404 });
  await t.redis("SET", `lm:admin:suspended:${OWNER}`, "{}");
  await assert.rejects(t.run("create_job", { job: "x", title: "X" }), refused("account_suspended"));
  assert.equal(await t.store.getWho("job", "x"), null);
});

test("a server fault is not described to the browser", () => {
  assert.equal(actionRefusal(new Error("redis://user:pass@host failed")), null);
});

test("the route checks the intent and origin first, and lets access redirects through", () => {
  const src = readFileSync(join(import.meta.dirname, "../apps/dashboard/app/api/space/[space]/actions/route.ts"), "utf8");
  const post = src.slice(src.indexOf("export const POST = guarded("));
  assert.ok(post.indexOf("requireIntent(") < post.indexOf("requireSpace("));
  // Not inside a try: a caught redirect would look like a server fault.
  assert.match(post, /\}\n\n {2}\/\/[^\n]*\n {2}const viewer = await requireSpace\(space, permission\);\n {2}try \{/);
});

const reply = (status, body) => ({ type: "basic", ok: status < 400, status, json: async () => { if (body === undefined) throw new Error("html"); return body; } });

test("sending: renews an expired sign-in once, and explains each failure", async () => {
  const calls = [];
  const via = (...answers) => ({ fetch: async (url, init) => { calls.push({ url, init }); const a = answers.shift(); if (a instanceof Error) throw a; return a; }, renew: async () => { calls.push("renew"); } });
  assert.deepEqual(await sendAction("s 1", "decide", { op: "nudge", trail: "t" }, via({ type: "opaqueredirect" }, reply(200, { ok: true }))), { ok: true });
  assert.equal(calls[1], "renew");
  assert.equal(calls.length, 3);
  assert.equal(calls[0].url, "/api/space/s%201/actions");
  assert.equal(calls[0].init.headers["X-LogMem-Intent"], "decide");
  assert.equal(JSON.parse(calls[0].init.body).op, "decide");

  const fail = async (...answers) => { try { await sendAction("s", "nudge", {}, via(...answers)); } catch (e) { assert.ok(e instanceof ActionError); return e; } assert.fail("expected an error"); };
  assert.equal((await fail({ type: "opaqueredirect" }, { type: "opaqueredirect" })).status, 401);
  assert.equal((await fail(new Error("offline"))).unknown, true);
  assert.equal((await fail(reply(409, { error: "this job is not blocked" }))).message, "this job is not blocked");
  assert.match((await fail(reply(500, { error: "internal error", ref: "abc" }))).message, /ref abc/);
  assert.match((await fail(reply(500))).message, /Try again/);
  assert.match((await fail(reply(403, { error: "account_suspended", code: "account_suspended" }))).message, /suspended/);
});

test("the screen offers only what the person can do", () => {
  const can = { person: me, canApprove: true };
  assert.equal(decisionLock({ by: "agent:a" }, can), null);
  assert.equal(decisionLock({ by: "agent:a", to: me }, can), null);
  assert.match(decisionLock({ by: "agent:a", to: "human:sam" }, can), /Only sam/);
  assert.match(decisionLock({ by: "agent:a", to: `human:${GUEST}` }, can), /^Another person/);
  assert.match(decisionLock({ by: me }, can), /different person/);
  assert.match(decisionLock({ by: "agent:a" }, { ...can, canApprove: false }), /role/);
  assert.equal(approveProblem({ ask_digest: "h", payload: { action: "x" } }), null);
  assert.match(approveProblem({ ask_digest: "h", payload: {} }), /exact action/);
  assert.match(approveProblem({ payload: { action: "x" } }), /Reload/);
  const op = (job) => blockedJobAction({ stage: "blocked", ...job })?.op ?? null;
  assert.deepEqual([op({ blockedType: "external" }), op({ blockedType: "agent" }), op({ owner: "quill" }), op({ blockedType: "decision" }), op({ blockedType: "task" }), op({ stage: "active" })], ["unblock", "nudge", "nudge", null, null, null]);
  assert.equal(blockedJobAction({ stage: "blocked", blockedType: "agent", blockedRef: "agent:quill" }).agent, "quill");
  // Only an agent can be nudged.
  const [person, agent] = normalizeJobs([{ id: "a", stage: "blocked", owner: me }, { id: "b", stage: "blocked", owner: "agent:quill" }]);
  assert.deepEqual([op(person), op(agent), op({})], ["unblock", "nudge", "unblock"]);
});
