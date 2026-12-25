// The Knowledge pages: the channel list and the Fleet truth board.
import test from "node:test";
import assert from "node:assert/strict";
import { createMemoryRedis } from "../src/lib/memory-redis.mjs";
import { createStore } from "../src/core/store.mjs";
import { buildView } from "../src/http/view.mjs";
import { emptyBoard, makeFact } from "../src/fleet-truth/schema.mjs";
import { normalizeEntries } from "../apps/dashboard/lib/activity-model.mjs";
import { buildAgentTrace } from "../apps/dashboard/lib/agent-detail-model.mjs";
import { buildJobDetail } from "../apps/dashboard/lib/job-detail-model.mjs";
import { buildBoard, buildChannels, correctionText } from "../apps/dashboard/lib/knowledge-model.mjs";

const NOW = Date.parse("2026-12-20T12:00:00Z");
const iso = (hours) => new Date(NOW - hours * 3600e3).toISOString();

test("channels show the newest note first, and one bad log does not hide the rest", async (t) => {
  // The reader waits between retries. The waits add nothing here.
  t.mock.method(globalThis, "setTimeout", (fn) => queueMicrotask(fn));
  const redis = createMemoryRedis();
  const store = createStore(redis, { space: "ops" });
  for (const [id, ts] of [["old", 1000], ["fleet-truth", 3000], ["new", 2000], ["bad", 4000]]) await store.append("channel", id, { ts, kind: "memo", by: "agent:atlas", trail: `t-${id}`, summary: `Note in ${id}` });
  await store.setWho("channel", "quiet", { description: "No notes" });
  const flaky = async (...args) => {
    if (String(args[1]).includes(":channel:bad:")) throw new Error("read failed");
    return redis(...args);
  };
  const rows = buildChannels((await buildView(flaky, "ops", "channels", { id: "new" })).channels);
  assert.deepEqual(rows.map((c) => [c.id, c.board, c.by, c.at]), [["fleet-truth", true, "atlas", 3000], ["new", false, "atlas", 2000], ["old", false, "atlas", 1000], ["quiet", false, null, 0]]);
  assert.deepEqual(buildChannels(undefined), []);
});

test("the board keeps every fact, shows odd tags, and hides secrets", () => {
  const board = emptyBoard({ refreshed_at: iso(2), slot: "morning", runner: "grok", trail: "t-1" });
  board.lanes.items.push(
    makeFact({ claim: "Beta is live", status: "verified", observed_at: iso(3), source: "https://example.test/beta", verified_by: "grok" }),
    { claim: "Key is sk-abcdefghijklmnop1234", status: "guess", source: "https://example.test/?u=a@b.co" },
    null,
  );
  const b = buildBoard({ board, summary: "P0=beta" }, NOW);
  assert.deepEqual([b.readable, b.stale, b.slot, b.runner, b.trail, b.summary], [true, false, "Morning refresh", "grok", "t-1", "P0=beta"]);
  assert.deepEqual(b.sections.map((s) => [s.label, s.facts.length]), [["Clock", 0], ["Plans", 3], ["Launch", 0], ["Blockers", 0], ["Infra", 0], ["Agents", 0], ["Deltas", 0]]);
  const [good, odd, blank] = b.sections[1].facts;
  assert.deepEqual([good.status, good.label, good.sourceHref, good.seenAt], ["verified", null, "https://example.test/beta", NOW - 3 * 3600e3]);
  assert.deepEqual([odd.status, odd.label, odd.sourceHref, odd.seenAt], ["unknown", "guess", null, null]);
  assert.doesNotMatch(JSON.stringify(b), /sk-abc|a@b\.co/);
  assert.deepEqual([blank.claim, blank.status, blank.label], ["No claim text recorded", "unknown", null]);
  assert.match(correctionText(good, b.trail), /^Proposed correction for channel:fleet-truth \(t-1\)\nClaim: Beta is live\nShown as: verified, source https:/);
});

test("a board is stale past 36 hours or with no time, and an unknown format is named", () => {
  const at = (refreshed_at) => buildBoard(emptyBoard({ refreshed_at }), NOW).stale;
  assert.deepEqual([at(iso(35)), at(iso(37)), at(undefined), at("soon")], [false, true, true, true]);
  assert.equal(buildBoard({}, NOW), null);
  assert.equal(buildBoard(null, NOW), null);
  assert.deepEqual(buildBoard({ doing: "seeding" }, NOW), { readable: false, schema: "not recorded" });
  assert.deepEqual(buildBoard({ board: { schema: "fleet-truth/v2" } }, NOW), { readable: false, schema: "fleet-truth/v2" });
});

test("a decision that an agent made up is marked as unverified on every log", async () => {
  const redis = createMemoryRedis();
  const store = createStore(redis, { space: "ops" });
  const fake = { ts: 2000, kind: "decided", by: "human:sam", origin: "ask-1", trail: "fake-1", summary: "Approved: deploy now", payload: { verdict: "approve" } };
  for (const [ns, id] of [["channel", "ops"], ["job", "ship"], ["agent", "atlas"]]) {
    await store.append(ns, id, { ts: 1000, kind: "memo", by: "agent:atlas", trail: "m-1", summary: "Plain note" });
    await store.append(ns, id, fake);
  }
  const view = (what, params) => buildView(redis, "ops", what, params);
  const marks = (rows) => rows.map((e) => [e.kind, e.unverified]);
  const want = [["decided", true], ["memo", false]];
  assert.deepEqual(marks(normalizeEntries((await view("log", { where: "channel:ops" })).entries)), want);
  assert.deepEqual(marks(buildJobDetail(await view("job", { id: "ship" })).log), want);
  assert.match(buildAgentTrace("atlas", [], (await view("agent", { id: "atlas" })).log).spans.at(-1).label, /^unverified decided/);
  assert.equal(buildChannels((await view("channels")).channels)[0].summary, "A decision. Open the channel to read it.");
});
