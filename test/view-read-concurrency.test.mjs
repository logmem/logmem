// The Agents and Decisions views once read one agent, and one log, at a time. On a real
// space that took seconds and hit the 30 s function limit. These tests pin that the reads
// overlap, that the overlap stays bounded, and that the result order did not change.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createMemoryRedis } from "../src/lib/memory-redis.mjs";
import { createStore } from "../src/core/store.mjs";
import { allEntries, buildView } from "../src/http/view.mjs";

const SPACE = "readtest";
const AGENTS = 30;
const JOBS = 60;
const BASE = 1_790_000_000_000;

async function seeded() {
  const redis = createMemoryRedis();
  const store = createStore(redis, { space: SPACE });
  for (let i = 0; i < AGENTS; i++) {
    await store.setWho("agent", `a${i}`, { name: `Agent ${i}` });
    await store.append("agent", `a${i}`, { ts: BASE + i, kind: "progress", by: `agent:a${i}`, trail: `agentRow-${i}`, summary: `agent row ${i}` });
  }
  for (let i = 0; i < JOBS; i++) {
    await store.append("job", `j${i}`, { ts: BASE + 1000 + i, kind: "progress", by: "agent:a1", trail: `jobRow-${i}`, summary: `job row ${i}` });
  }
  return redis;
}

/** Counts how many Redis calls are open at the same time. */
function counting(redis) {
  const stats = { open: 0, peak: 0 };
  const run = async (...cmd) => {
    stats.open++;
    stats.peak = Math.max(stats.peak, stats.open);
    try {
      await new Promise((r) => setTimeout(r, 1));
      return await redis(...cmd);
    } finally {
      stats.open--;
    }
  };
  return { run, stats };
}

test("allEntries overlaps its log reads, within a bound", async () => {
  const { run, stats } = counting(await seeded());
  const entries = await allEntries(createStore(run, { space: SPACE }), run, SPACE, { limit: 500 });
  assert.equal(entries.length, AGENTS + JOBS);
  assert.ok(stats.peak >= 10, `expected overlapping reads, peak was ${stats.peak}`);
  assert.ok(stats.peak <= 80, `expected a bounded number of reads, peak was ${stats.peak}`);
  assert.deepEqual(entries.map((e) => e.ts), entries.map((e) => e.ts).sort((a, b) => b - a), "newest first");
});

test("allEntries shows an entry in two logs once, where the work lives", async () => {
  const redis = await seeded();
  const store = createStore(redis, { space: SPACE });
  const twin = { ts: BASE + 9999, kind: "handoff", by: "agent:a1", trail: "twinRow-1", summary: "same entry in two logs" };
  await store.append("agent", "a1", twin);
  await store.append("job", "j59", twin);
  const rows = (await allEntries(store, redis, SPACE, { limit: 500 })).filter((e) => e.trail === "twinRow-1");
  assert.equal(rows.length, 1);
  assert.equal(rows[0].where, "job:j59");
});

test("the agents view overlaps its reads and keeps newest-first order", async () => {
  const { run, stats } = counting(await seeded());
  const { agents } = await buildView(run, SPACE, "agents", {});
  assert.equal(agents.length, AGENTS);
  assert.equal(agents[0].id, "a29");
  assert.equal(agents.at(-1).id, "a0");
  assert.ok(stats.peak > 5, `one agent at a time peaks at 5, peak was ${stats.peak}`);
  assert.ok(stats.peak <= 80, `expected a bounded number of reads, peak was ${stats.peak}`);
});

test("the agents view still skips an agent it cannot read", async () => {
  const redis = await seeded();
  const run = async (...cmd) => {
    if (cmd.some((c) => String(c).includes(":agent:a3:"))) throw new Error("unreadable");
    return redis(...cmd);
  };
  const { agents } = await buildView(run, SPACE, "agents", {});
  assert.equal(agents.some((a) => a.id === "a3"), false);
  assert.equal(agents.length, AGENTS - 1);
});
