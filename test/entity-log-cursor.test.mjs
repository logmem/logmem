// Cursor paging for agent / job / channel log views.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createMemoryRedis } from "../src/lib/memory-redis.mjs";
import { createStore } from "../src/core/store.mjs";
import { buildView } from "../src/http/view.mjs";

const seed = async (n = 150) => {
  const redis = createMemoryRedis();
  let t = 1792687760000;
  const store = createStore(redis, { space: "fieldnotes", now: () => ++t });
  for (let i = 0; i < n; i++) {
    await store.append("agent", "quill", { kind: "progress", summary: `Agent step ${i}.`, by: "agent:quill", ts: 1792687760000 + i });
    await store.append("job", "issue-14", { kind: "progress", summary: `Job step ${i}.`, by: "agent:quill", ts: 1792687760000 + i });
    await store.append("channel", "ops", { kind: "memo", summary: `Channel step ${i}.`, by: "agent:quill", ts: 1792687760000 + i });
  }
  return redis;
};

test("agent log returns next_cursor when more entries exist", async () => {
  const redis = await seed(150);
  const page1 = await buildView(redis, "fieldnotes", "agent", { id: "quill", limit: "100" });
  assert.equal(page1.log.length, 100);
  assert.ok(page1.next_cursor);
  const page2 = await buildView(redis, "fieldnotes", "agent", { id: "quill", limit: "100", cursor: page1.next_cursor });
  assert.ok(page2.log.length > 0);
  const keys1 = new Set(page1.log.map((e) => `${e.ts}|${e.summary}`));
  for (const e of page2.log) assert.equal(keys1.has(`${e.ts}|${e.summary}`), false);
});

test("job log pages with cursor without duplicates", async () => {
  const redis = await seed(120);
  const page1 = await buildView(redis, "fieldnotes", "job", { id: "issue-14", limit: "50" });
  assert.equal(page1.log.length, 50);
  assert.ok(page1.next_cursor);
  const page2 = await buildView(redis, "fieldnotes", "job", { id: "issue-14", limit: "50", cursor: page1.next_cursor });
  const keys1 = new Set(page1.log.map((e) => `${e.ts}|${e.summary}`));
  for (const e of page2.log) assert.equal(keys1.has(`${e.ts}|${e.summary}`), false);
});

test("channel log pages with cursor without duplicates", async () => {
  const redis = await seed(120);
  const page1 = await buildView(redis, "fieldnotes", "channels", { id: "ops", limit: "50" });
  assert.equal(page1.log.length, 50);
  assert.ok(page1.next_cursor);
  const page2 = await buildView(redis, "fieldnotes", "channels", { id: "ops", limit: "50", cursor: page1.next_cursor });
  const keys1 = new Set(page1.log.map((e) => `${e.ts}|${e.summary}`));
  for (const e of page2.log) assert.equal(keys1.has(`${e.ts}|${e.summary}`), false);
});

test("bad cursor is rejected on agent log", async () => {
  const redis = await seed(5);
  await assert.rejects(
    () => buildView(redis, "fieldnotes", "agent", { id: "quill", cursor: "nope" }),
    (e) => e.code === "bad_cursor",
  );
});
