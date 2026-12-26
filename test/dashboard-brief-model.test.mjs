import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  clientMix, countSlots, DAY_MS, gauge, handoffLine, handoffSource, heroTitle, needCards, oldestRequest,
  readReceipt, SLOT_MS, teamWaits, tiles, weekOf, WEEK_READ_MS, whoLabel,
} from "../apps/dashboard/lib/brief-model.mjs";
import { readClients, readLine, readWeek } from "../apps/dashboard/lib/server/brief-reads.mjs";
import { createStore } from "../src/core/store.mjs";
import { createMemoryRedis } from "../src/lib/memory-redis.mjs";
import { readOnly } from "../src/lib/read-only.mjs";
import { agentLogo, LOGOS } from "../apps/dashboard/lib/agent-logo.mjs";

const APP = join(import.meta.dirname, "../apps/dashboard");
const NOW = new Date(2026, 11, 26, 15, 0).getTime();
const H = 3600000;
const ME = "human:user_me";
const decision = { type: "decision", trail: "ask 1", job: "booking", plan: "website", summary: "Publish the new booking page", by: "agent:codex", created_at: NOW - 3 * H, ask: { payload: { action: "Replace the old form." } } };
const task = { type: "task", trail: "t1", job: "pay", summary: "Add the payment key", by: "agent:cursor", created_at: NOW - 5 * H, steps: 3, steps_done: 1, due: "2026-12-30" };
const review = { type: "suggestion", trail: "suggest:photos", job: "photos", summary: "Photo import", owner: "agent:gemini-cli", evidence: "318 of 318 photos.", created_at: NOW - H };
const opts = { base: "/space/s", person: ME, now: NOW };

test("the title is the count in words, and zero never asks for anything", () => {
  assert.equal(heroTitle(0), "Nothing needs you now.");
  assert.equal(heroTitle(1), "One thing needs you.");
  assert.equal(heroTitle(4), "Four things need you.");
  assert.equal(heroTitle(13), "13 things need you.");
});

test("the next item leads the cards, and each card opens the page that takes the answer", () => {
  const cards = needCards([task, review, decision], opts);
  assert.deepEqual(cards.map((c) => c.kind), ["decision", "task", "review"]);
  assert.deepEqual(cards.map((c) => c.href), ["/space/s/decisions/ask%201", "/space/s/tasks/t1", "/space/s/inbox#inbox-reviews"]);
  assert.deepEqual(cards.map((c) => c.body), ["Replace the old form.", "1 of 3 steps done.", "318 of 318 photos."]);
  assert.equal(cards[2].when, "checked 1h ago");
  assert.deepEqual(needCards(undefined, opts), []);
});

test("the tiles use the pages of this app, and a queue that failed is not zero", () => {
  const input = { needs: [decision, task], agents: [{ id: "a", seen: { state: "active" } }, { id: "b", seen: { state: "idle" } }], plans: [{ id: "web site", next_milestone: { id: "m", title: "Live", date: "2027-01-09" } }], base: "/space/s" };
  const open = { items: [{ id: "1", created_at: NOW - 9 * H, deadline: NOW - H }, { id: "2", created_at: NOW - H, deadline: NOW + H }], nextCursor: null };
  const t = tiles({ ...input, queue: open }, NOW);
  assert.deepEqual(t.map((x) => x.value), [2, 1, 1, "Jan 9, 2027"]);
  assert.deepEqual(t.map((x) => x.href), ["/space/s/inbox", "/space/s/inbox#inbox-handoffs", "/space/s/agents", "/space/s/plans/web%20site"]);
  assert.ok(t.every((x) => !x.href.includes("#/")));
  const failed = tiles({ ...input, queue: null }, NOW)[1];
  assert.deepEqual([failed.value, failed.note], ["—", "Inbox unavailable"]);
  assert.equal(oldestRequest(null, NOW), null);
  assert.deepEqual([oldestRequest(open, NOW).id, oldestRequest(open, NOW).tone], ["1", "danger"]);
});

test("the line shows the last three authors before the ask, one step for entries in a row", () => {
  const e = (h, by, summary, more = {}) => ({ ts: NOW - h * H, by, summary, trail: `${by}${h}`, ...more });
  const log = [
    e(1, "agent:grok", "After the ask"), { ...e(3, "agent:codex", "The ask"), trail: "ask 1" },
    e(4, "agent:codex", "Built the booking page"), e(6, "agent:codex", "Started the page"),
    e(24, "agent:claude-code", "Wrote the page text"), e(48, "agent:gemini-cli", "Sorted the photos"), e(72, "agent:muse", "Too old to show"),
  ];
  const line = handoffLine([task, decision], log, opts);
  assert.deepEqual(line.steps.map((s) => s.title), ["Sorted the photos", "Wrote the page text", "Built the booking page"]);
  assert.equal(line.steps[2].note, "codex · 4h ago");
  assert.deepEqual(line.you, { title: "Your decision", note: "Waiting 3h" });
  assert.equal(line.asker.note, "codex");
  assert.deepEqual(handoffSource([task, decision]), { job: "booking", before: NOW - 3 * H });
});

test("without an earlier author the line is asker, you, asker, and a review names nobody who waits", () => {
  const line = handoffLine([decision], [], opts);
  assert.deepEqual([line.steps.length, line.steps[0].by, line.asker.by], [1, "agent:codex", "agent:codex"]);
  assert.equal(handoffLine([review], [], opts).asker, null);
  assert.deepEqual(handoffLine([review], [], opts).steps, []);
  assert.equal(handoffLine([], [], opts), null);
  assert.equal(handoffSource([{ ...decision, job: null }]), null);
});

test("a member id is never shown", () => {
  assert.deepEqual([ME, "human:user_other", "agent:codex", null].map((r) => whoLabel(r, ME)), ["You", "A teammate", "codex", null]);
});

test("seven days are counted in the reader's time zone, and the mix counts the same entries", () => {
  const midnight = new Date(2026, 11, 26).getTime();
  const row = (ts, kind = "progress", trail = String(ts)) => ({ ts, kind, trail, summary: "x" });
  const slots = countSlots([
    row(midnight), row(midnight - 1, "handoff"), row(midnight - 6 * DAY_MS, "decided"), row(midnight - 6 * DAY_MS - 1),
    row(midnight + 5, "approval", "twice"), row(midnight + 5, "approval", "twice"),
  ]);
  const week = weekOf(slots, NOW);
  assert.deepEqual(week.days.map((d) => d.count), [1, 0, 0, 0, 0, 1, 2]);
  assert.equal(week.total, 4);
  assert.equal(week.mix.reduce((n, m) => n + m.count, 0), week.total);
  assert.deepEqual(Object.fromEntries(week.mix.map((m) => [m.label, m.count])), { Decisions: 2, Handoffs: 1, Work: 1 });
  // The read must reach back to the start of the first day for every reader.
  assert.ok(midnight - 6 * DAY_MS >= NOW - WEEK_READ_MS);
  assert.equal(SLOT_MS, 900000);
});

test("the gauge counts the jobs of the plans, and the client list needs a recorded client", () => {
  const g = gauge({ plans: [{ jobs: 10, done: 4, blocked: 1 }, { jobs: 2, done: 2, blocked: 0 }] });
  assert.deepEqual([g.mode, g.total, g.done, g.active, g.blocked, g.pct], ["plans", 12, 6, 5, 1, 50]);
  assert.equal(gauge({ agents: [{ seen: { state: "active" } }] }).mode, "agents");
  assert.deepEqual(clientMix(["Codex", "", "Codex"]), [{ label: "Codex", count: 2 }]);
  assert.deepEqual(teamWaits({ blocked: [{ id: "a", blocked_on: { type: "task" } }, { id: "b", blocked_on: { type: "agent" } }, { id: "c" }] }).map((j) => j.id), ["b", "c"]);
});

test("a saved answer is confirmed only when it is whole", () => {
  assert.equal(readReceipt('{"trail":"t","verdict":"approve","summary":"Use the new logo"}').title, "Approval saved. Completion not verified.");
  for (const bad of [null, "", "{", "null", '{"trail":"t","verdict":"constructor"}', '{"verdict":"approve"}']) assert.equal(readReceipt(bad), null);
});

test("an agent gets a logo only for its exact name, and each logo has a file", () => {
  assert.deepEqual(["agent:claude-code", "codex", "codex-helper", "human:claude", "human:user_x", null].map((id) => agentLogo(id).slug), ["claudecode", "codex", null, null, null, null]);
  assert.equal(agentLogo("human:user_x").letter, "T");
  assert.deepEqual([...LOGOS].filter((s) => !existsSync(join(APP, `public/icons/lobehub/${s}.svg`))), []);
});

test("the late reads never hold the page, and a failed one is not zero", () => {
  const page = readFileSync(join(APP, "app/(workspace)/space/[space]/today/page.tsx"), "utf8");
  assert.doesNotMatch(page, /await get(WeekActivity|Clients|HandoffLine)/);
});

// ─── The reads, on a store behind the read-only runner of a viewer ───
const T0 = Date.UTC(2026, 11, 26, 15);
async function space(ns, entries = []) {
  const raw = createMemoryRedis();
  const st = createStore(raw, { space: ns, now: () => T0 });
  for (const e of entries) await st.append(e.ns ?? "job", e.id ?? "booking", { kind: "progress", by: "agent:codex", via: "mcp", ...e });
  const ro = readOnly(raw, { retries: 0 });
  return { raw, ro, store: createStore(ro, { space: ns, now: () => T0 }), at: { workspaceId: "w", namespace: ns } };
}
const count = (week) => week.slots.reduce((n, s) => n + s[2], 0);

test("the week is counted in full, over many pages, and an entry in two logs counts once", async () => {
  const many = Array.from({ length: 2300 }, (_, i) => ({ ts: T0 - 2 * DAY_MS + i, trail: `m${i}`, summary: `Entry ${i}` }));
  const twice = { ts: T0 - 5, trail: "both", summary: "In two logs", kind: "handoff" };
  const s = await space("s-week", [...many, twice, { ...twice, ns: "agent", id: "codex" }, { ts: T0 - 20 * DAY_MS, trail: "old", summary: "Too old" }]);
  const week = await readWeek(s.ro, s.at, T0, true);
  assert.equal(count(week), 2301);
  assert.deepEqual([week.since, week.cut], [null, false]);
});

test("a week that is not complete says so, and a young space is complete", async () => {
  const s = await space("s-part", [{ ts: T0 - 2 * DAY_MS, trail: "a", summary: "First" }]);
  assert.equal((await readWeek(s.ro, s.at, T0, true)).since, T0 - 2 * DAY_MS);
  assert.equal((await readWeek(s.ro, { ...s.at, createdAt: T0 - 2 * DAY_MS - 5 }, T0, true)).since, null);
});

test("a missing index or a failed read is unavailable, never zero", async () => {
  const s = await space("s-none");
  assert.equal(await readWeek(s.ro, s.at, T0, true), null);
  assert.equal(count(await readWeek(s.ro, s.at, T0, false)), 0);
  const broken = async () => { throw new Error("down"); };
  assert.equal(await readWeek(broken, s.at, T0, false), null);
  assert.equal(await readLine({ readLog: broken }, [decision], { person: ME, now: NOW }), null);
  assert.deepEqual(await readClients({ recentShifts: broken }, [{ id: "a" }]), []);
});

test("the line reads one job log of this space and nothing after the ask", async () => {
  const s = await space("s-line", [
    { ts: T0 - 9 * H, trail: "p", summary: "Sorted the photos", by: "agent:gemini-cli" },
    { ts: T0 - 4 * H, trail: "b", summary: "Built the page" },
    { ts: T0 - H, trail: "late", summary: "After the ask", by: "agent:grok" },
    { ts: T0 - 5 * H, trail: "x", summary: "Another job", id: "other", by: "agent:muse" },
  ]);
  const calls = [];
  const spy = createStore(async (...c) => { calls.push(c); return s.ro(...c); }, { space: "s-line", now: () => T0 });
  const line = await readLine(spy, [{ ...decision, created_at: T0 - 3 * H }], { person: ME, now: T0 });
  assert.deepEqual(line.steps.map((x) => x.title), ["Sorted the photos", "Built the page"]);
  assert.equal(calls.length, 1);
  assert.ok(calls[0][1].startsWith("lm:s-line:job:booking:"));
});
