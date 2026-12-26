// space-actions.mjs — what a signed-in person does in one space from the Next.js dashboard.
//
// Each action names the permission it needs and the X-LogMem-Intent it must carry, then calls the
// same function the vanilla dashboard calls. The caller resolves the viewer with that permission.
// The body never chooses the space, the person or the time: only the fields listed here pass through.

import { webStore } from "./web-store.mjs";
import { isSuspendedSafe } from "./admin-roles.mjs";
import { authorizeSpace, WorkspaceError } from "./workspaces.mjs";
import { nudge, unblock, lane, confirmDone, keepOpen, moveJob } from "./work.mjs";
import { writeDecision } from "../core/tools.mjs";
import { interact } from "./interactions.mjs";
import { disconnectSpaceApp } from "./space-access.mjs";
import { createWorkspaceAgentKey, revokeWorkspaceAgentKey } from "./workspace-agent-keys.mjs";
import { JOB_ID_RE, getBlocker, setStep, markDone, cantDo, normalizeWalkthrough, writeWalkthrough, BlockerError } from "../core/blockers.mjs";
import { linkOpen } from "../core/links.mjs";

/** HTTP status for each DecisionError code. Any other code is a 400. */
export const DECISION_STATUS = { confirm_required: 428, stale_ask: 409, not_pending: 409, forbidden: 403, not_found: 404, bad_request: 400 };

/** A person adds a task: an open job they own, in the general plan. */
export async function createJob(store, { job, title, by, now = Date.now }) {
  if (!JOB_ID_RE.test(job || "") || typeof title !== "string" || !title.trim() || title.length > 120) throw new WorkspaceError("invalid_job");
  const name = title.trim(), trail = "created-" + job;
  const who = await store.getWho("job", job);
  if (who) {
    // A first try can stop after any of the three writes. The same person sending the same task
    // again completes it. A task with its entry is complete.
    const mine = who.created_by === by && who.title === name;
    if (!mine || (await store.readLog("job", job)).some((e) => e.trail === trail)) throw new WorkspaceError("job_exists", 409);
  } else await store.setWho("job", job, { title: name, plan: "general", created_by: by, created_at: now() });
  // An agent may have moved the job since the first try, so a stage that is there stays.
  if (!(await store.getNow("job", job))?.stage) await store.setNow("job", job, { stage: "open", owner: by });
  await store.append("job", job, { ts: now(), kind: "progress", by, via: "web", trail, summary: "Task created: " + name });
  return { ok: true, job };
}

function decide(store, b, by) {
  // The person must answer the exact action they saw, so its digest is required here.
  if (typeof b.expected_hash !== "string" || !b.expected_hash) throw new WorkspaceError("reload_required", 409);
  return writeDecision(store, b.trail, { by, verdict: b.verdict, note: b.note, confirm: b.confirm === "approve", expectedHash: b.expected_hash, reclaim: true, via: "web" });
}

/**
 * A task this person can act on: one that is for them. A fleet admin acts on any task, as on the
 * vanilla operator route (api/blockers.mjs). Anyone else gets "not found".
 */
async function ownTask(store, b, by, operator) {
  const trail = String(b.trail || "");
  const task = await getBlocker(store, trail);
  if (!task || (task.to !== by && !operator)) throw new WorkspaceError("not_found", 404);
  return trail;
}

// The request id makes a second try after a lost answer return the first comment.
// A tab that is older than the server names a job as { job }.
function comment(store, b, by, operator) {
  const target = b.job === undefined ? { type: b.type, id: b.id } : { type: "job", id: b.job };
  if (!["job", "task", "decision", "plan", "coord"].includes(target.type)) throw new WorkspaceError("invalid_request");
  // `manager` here only lets a fleet admin comment on a task of another person, which they may also open.
  return interact(store, { target, manager: operator, action: "comment", text: b.text, requestId: requestId(b.request_id), by });
}

/** Work goes only to a person who can edit this space. Another person could not finish it. */
async function requireEditor(person, viewer, redis) {
  try {
    await authorizeSpace({ userId: person.replace(/^human:/, ""), workspaceId: viewer.workspaceId, spaceId: viewer.spaceId, action: "write" }, { redis });
  } catch (e) {
    if (e instanceof WorkspaceError && [400, 403, 404].includes(e.status)) throw new WorkspaceError("invalid_assignee");
    throw e;
  }
}

/** Save a new walkthrough on a job, or with `trail` replace one that nobody has started. */
async function walkthrough(store, b, by, operator, { viewer, redis }) {
  const to = b.to === undefined ? by : b.to;
  if (typeof to !== "string") throw new WorkspaceError("invalid_request");
  // A fleet space has no members, so a fleet admin names any person, as on the vanilla operator route.
  if (to !== by && !operator) await requireEditor(to, viewer, redis);
  const draft = { to, summary: b.summary, walkthrough: b.walkthrough, by };
  if (b.trail !== undefined) {
    const old = await getBlocker(store, b.trail);
    if (!old || old.by !== by) throw new WorkspaceError("not_found", 404);
    if (!Number.isInteger(b.rev)) throw new WorkspaceError("invalid_request");
    // A second try after a lost answer finds its own text, so there is nothing to change.
    const text = (to, summary, w) => JSON.stringify([to, String(summary ?? "").trim(), normalizeWalkthrough(w)]);
    if (text(old.to, old.summary, old.walkthrough) === text(to, b.summary, b.walkthrough || {})) return { ok: true, replayed: true, task: old };
    return { ok: true, task: await writeWalkthrough(store, { ...draft, trail: old.trail, rev: b.rev }) };
  }
  const id = requestId(b.request_id);
  if (!id || typeof b.job !== "string" || !JOB_ID_RE.test(b.job)) throw new WorkspaceError("invalid_request");
  // The request id is part of the trail, so a second try after a lost answer finds the first save.
  const trail = `walkthrough-${b.job}-${id}`;
  const [old, now] = await Promise.all([getBlocker(store, trail), store.getNow("job", b.job)]);
  if (old) {
    if (old.by !== by) throw new WorkspaceError("invalid_request");
    // The first try can stop before the job waits on the task. A job that waited and moved on stays as it is.
    if (!old.done && now?.stage !== "done" && !now?.waits?.some((w) => w.ref === trail)) await linkOpen(store, b.job, { type: "task", ref: trail, note: old.summary });
    return { ok: true, replayed: true, task: old };
  }
  // The task would make a finished job wait again.
  if (now?.stage === "done") throw new BlockerError("this job is finished. Write the walkthrough on an open job");
  // It can also stop after the log entry. The same time gives the same entry, and the log keeps one.
  const sent = (await store.readLog("job", b.job, { reverse: true, limit: 50 })).find((e) => e.trail === trail);
  return { ok: true, task: await writeWalkthrough(store, { ...draft, job: b.job, mint: () => trail, ...(sent ? { now: () => sent.ts } : {}) }) };
}

// These two need the permission to manage members, as in the vanilla dashboard. So `manager` is true.
async function reassign(store, b, by, operator, { viewer, redis }) {
  if (!["job", "task"].includes(b.type)) throw new WorkspaceError("invalid_request");
  if (typeof b.to === "string" && b.to.startsWith("human:")) await requireEditor(b.to, viewer, redis);
  return interact(store, { target: { type: b.type, id: b.id }, manager: true, action: "reassign", text: b.reason, to: b.to, expectedOwner: b.expected_owner, requestId: requestId(b.request_id), by });
}
const resolveRequest = (store, b, by) => interact(store, { target: { type: "coord", id: b.id }, manager: true, action: "resolve", text: b.reply, expectedOwner: b.expected_owner, requestId: requestId(b.request_id), by });

const ACTIONS = {
  decide: { permission: "approve", intent: "decide", run: decide },
  confirm_done: { permission: "write", intent: "work", run: (store, b, by) => confirmDone(store, { job: b.job, note: b.note, by }) },
  keep_open: { permission: "write", intent: "work", run: (store, b, by) => keepOpen(store, { job: b.job, note: b.note, by }) },
  nudge: { permission: "write", intent: "work", run: (store, b, by) => nudge(store, { job: b.job, item: b.item, agent: b.agent, note: b.note, request_id: requestId(b.request_id), by }) },
  unblock: { permission: "write", intent: "work", run: (store, b, by) => unblock(store, { job: b.job, note: b.note, by }) },
  move_job: { permission: "write", intent: "work", run: (store, b, by) => moveJob(store, { job: b.job, stage: b.stage, from: b.from, seen_at: b.seen_at, note: b.note, blocked_on: b.blocked_on, open_ok: b.open_ok, by }) },
  plan_priority: { permission: "write", intent: "work", run: (store, b, by) => lane(store, { plan: b.plan, status: b.status, why: b.why, by }) },
  comment: { permission: "write", intent: "work", run: comment },
  reassign: { permission: "manage-members", intent: "work", run: reassign },
  resolve_request: { permission: "manage-members", intent: "work", run: resolveRequest },
  task_step: { permission: "write", intent: "work", run: async (store, b, by, operator) => ({ ok: true, task: await setStep(store, await ownTask(store, b, by, operator), { by, operator, step: b.step, checked: b.checked === true, rev: b.rev }) }) },
  task_done: { permission: "write", intent: "work", run: async (store, b, by, operator) => ({ ok: true, task: await markDone(store, await ownTask(store, b, by, operator), { by, operator, note: b.note }) }) },
  task_cant_do: { permission: "write", intent: "work", run: async (store, b, by, operator) => ({ ok: true, task: await cantDo(store, await ownTask(store, b, by, operator), { by, operator, reason: b.reason }) }) },
  write_walkthrough: { permission: "write", intent: "work", run: walkthrough },
  create_job: { permission: "write", intent: "work", run: (store, b, by) => createJob(store, { job: b.job, title: b.title, by }) },
  // These change the workspace record or the sign-in store, not the log of the space.
  create_key: { permission: "manage-connections", intent: "agent-keys", access: (at, b, redis) => createWorkspaceAgentKey({ ...at, agent: b.agent, label: b.label, requestId: b.request_id }, { redis }) },
  revoke_key: { permission: "manage-connections", intent: "agent-keys", access: (at, b, redis) => revokeWorkspaceAgentKey({ ...at, id: b.id, requestId: b.request_id }, { redis }) },
  disconnect_app: { permission: "connect-agent", intent: "connections", access: (at, b, redis, viewer) => disconnectSpaceApp(viewer, b.fid) },
};

// It becomes part of a storage key.
function requestId(value) {
  if (value === undefined) return undefined;
  if (typeof value !== "string" || !/^[A-Za-z0-9-]{8,64}$/.test(value)) throw new WorkspaceError("invalid_request");
  return value;
}

/** The permission and intent an action needs. Unknown actions are refused. */
export function actionRule(op) {
  if (typeof op !== "string" || !Object.hasOwn(ACTIONS, op)) throw new WorkspaceError("invalid_action");
  const { permission, intent } = ACTIONS[op];
  return { permission, intent };
}

/**
 * Run one action for a viewer who was resolved with `actionRule(op).permission`.
 * `redis` is the unjailed customer runner. Only the suspension check, the agent-key functions and the
 * check of the person who gets work use it.
 */
export async function runSpaceAction(viewer, body, { redis, env = process.env }) {
  const { op } = body;
  actionRule(op);
  if (await isSuspendedSafe(viewer.userId, redis)) throw new WorkspaceError("account_suspended", 403);
  await viewer.revalidate();
  if (ACTIONS[op].access) {
    const { userId, workspaceId, spaceId } = viewer;
    return ACTIONS[op].access({ userId, workspaceId, spaceId }, body, redis, viewer);
  }
  // The same store the vanilla customer dashboard writes through: no ACMI mirror from this path.
  const store = webStore(viewer.redis, viewer.namespace, { ...env, LOGMEM_MIRROR_ACMI: "" });
  return ACTIONS[op].run(store, body, viewer.person, viewer.isFleetAdmin === true, { viewer, redis });
}

/** The status and body for a refused action, or null when the error is a server fault. */
export function actionRefusal(e) {
  if (e instanceof WorkspaceError) return { status: e.status, body: { error: e.code, code: e.code } };
  if (e?.code === "bad_agent_id") return { status: 400, body: { error: e.message, code: e.code } };
  if (e?.name === "SuspensionStoreError") return { status: 503, body: { error: "backend_unavailable", code: "backend_unavailable" } };
  if (e?.name === "DecisionError") {
    if (e.code === "misconfigured") return { status: 503, body: { error: e.code, code: e.code } };
    return { status: DECISION_STATUS[e.code] || 400, body: { error: e.message, code: e.code } };
  }
  if (e?.name === "InteractionError") return { status: e.status || 400, body: { error: e.message, ...(e.status === 503 ? { code: "delivery_pending" } : {}) } };
  // Most task refusals mean the task changed since the person read it, so the screen reloads it.
  if (e?.name === "BlockerError") return { status: 409, body: { error: e.message } };
  if (e?.name === "WorkError") return { status: e.status || 400, body: { error: e.message } };
  return null;
}
