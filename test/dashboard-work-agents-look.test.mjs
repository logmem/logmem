// Work, Plans and Agents in the Horizon look: the sentences, the groups and the shared parts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { donePercent, matchesShow, stageCounts, workSentence } from "../apps/dashboard/lib/work-model.mjs";
import { AGENT_FILTERS, agentCounts, agentsSentence, agentStatus, filterAgents } from "../apps/dashboard/lib/agents-model.mjs";
import { plansSentence } from "../apps/dashboard/lib/plans-model.mjs";
import { buildJobDetail } from "../apps/dashboard/lib/job-detail-model.mjs";

const APP = join(import.meta.dirname, "../apps/dashboard");
const read = (f) => readFileSync(join(APP, f), "utf8");
const PARTS = "app/(workspace)/space/[space]/components";

test("the sentence of Work counts the jobs that move and the blocked ones", () => {
  assert.equal(workSentence({ all: 50, active: 9, blocked: 3 }), "Nine jobs are moving. Three are blocked.");
  assert.equal(workSentence({ all: 2, active: 1, blocked: 1 }), "One job is moving. One is blocked.");
  assert.equal(workSentence({ all: 2, active: 0, blocked: 0 }), "No jobs are moving. None is blocked.");
  assert.equal(workSentence({ all: 0, active: 0, blocked: 0 }), "Each job has one owner, one stage and its own log.");
});

test("the share that is done is 100 only when every job is done", () => {
  assert.deepEqual([donePercent(0, 0), donePercent(0, 9), donePercent(1, 900), donePercent(34, 50), donePercent(899, 900), donePercent(5, 5)], [0, 0, 1, 68, 99, 100]);
});

test("every job is in one column of the board, also with a stage nobody knows", () => {
  const jobs = ["open", "active", "blocked", "done", "review"].map((stage, i) => ({ id: `j${i}`, stage }));
  const columns = ["open", "active", "blocked", "done"].map((s) => jobs.filter((x) => matchesShow(x, s)));
  assert.equal(columns.flat().length, jobs.length);
  assert.deepEqual(columns.map((c) => c.length), ["open", "active", "blocked", "done"].map((s) => stageCounts(jobs)[s]));
});

test("the sentence of Plans names the plan with top priority", () => {
  const plans = [{ title: "Launch", status: "p0" }, { title: "Ops", status: "active" }, { title: "General", status: "none", general: true }];
  assert.equal(plansSentence(plans), "Two plans. Launch has top priority.");
  assert.equal(plansSentence(plans.slice(1)), "One plan. None has top priority.");
  assert.equal(plansSentence([]), "Every job belongs to one plan.");
});

const agents = [
  { id: "a", name: "a", state: "active", doing: "Tests the page", blocked: false },
  { id: "b", name: "b", state: "active", doing: null, blocked: true },
  { id: "c", name: "c", state: "recent", doing: null, blocked: false, recapSummary: "Wrote the text" },
  { id: "d", name: "d", state: "silent", doing: null, blocked: false },
];

test("the filter bar of Agents counts the same groups as the tiles", () => {
  const n = Object.fromEntries(AGENT_FILTERS.map(([id]) => [id, filterAgents(agents, { filter: id }).length]));
  const tiles = agentCounts(agents);
  assert.deepEqual([n.all, n.active, n.idle, n.quiet], [tiles.total, tiles.active, tiles.idle, tiles.quiet]);
  assert.deepEqual([n.blocked, n["no-now"]], [1, 3]);
  assert.deepEqual(filterAgents(agents, { query: " WROTE " }).map((a) => a.id), ["c"]);
});

test("an agent shows Blocked first, and the page never says an agent can be reached", () => {
  assert.deepEqual(agents.map((a) => agentStatus(a).label), ["Working", "Blocked", "Idle", "Quiet"]);
  assert.match(agentsSentence({ total: 6, active: 3 }), /^Three of six agents wrote recently\. This does not show/);
  assert.match(agentsSentence({ total: 1, active: 0 }), /^None of one agent wrote recently/);
});

test("the job log keeps who wrote each entry, so a person has no agent logo", () => {
  const job = buildJobDetail({ id: "j", who: { title: "J" }, log: [{ ts: 1, kind: "memo", by: "human:user_1", summary: "x" }] });
  assert.equal(job.log[0].byRef, "human:user_1");
});

test("a log entry keeps its key when a newer entry arrives, and twins get their own", () => {
  const a = { ts: 5, trail: "t", kind: "progress", by: "agent:x", summary: "One" };
  const keys = (log) => buildJobDetail({ id: "j", who: { title: "J" }, log }).log.map((e) => e.key);
  const [first, twin] = keys([a, a]);
  assert.notEqual(first, twin);
  assert.deepEqual(keys([{ ...a, ts: 6, summary: "Two" }, a, a]).slice(1), [first, twin]);
});

test("a job card moves only when a move can be saved", () => {
  const board = read("components/ui/kanban-board.tsx");
  assert.match(board, /const movable = Boolean\(onMove\)/);
  assert.match(board, /Press Space, then use the arrow keys/);
  const view = read(`${PARTS}/work-view.tsx`);
  assert.match(view, /onMove=\{canWrite \? move : undefined\}/);
  assert.match(view, /canWrite && job \? \([\s\S]*?<MoveMenu/);
});

test("the player stands on the landscape, for the task and for the preview", () => {
  for (const f of ["task-walk-view", "walkthrough-writer"]) assert.match(read(`${PARTS}/${f}.tsx`), /<div (data-full )?className="lm-walk font-sans">/);
});
