// The Recall page: search the logs by words.
import test from "node:test";
import assert from "node:assert/strict";
import { createMemoryRedis } from "../src/lib/memory-redis.mjs";
import { createStore } from "../src/core/store.mjs";
import { buildView } from "../src/http/view.mjs";
import { buildRecall, canSearch, cleanQuery, highlight, logHref } from "../apps/dashboard/lib/recall-model.mjs";

const marked = (text, q) => highlight(text, q).map((p) => (p.hit ? `[${p.text}]` : p.text)).join("");

test("the words of the query are marked, and the text itself never changes", () => {
  assert.equal(marked("Deploy the build, then deploy again", "deploy BUILD"), "[Deploy] the [build], then [deploy] again");
  assert.equal(marked("deployment", "deploy deployment"), "[deployment]");
  assert.equal(marked("a (b) [c] $& .*", "(.*) $& a"), "a (b) [c] $& .*");
  assert.equal(marked("Café fermé", "café"), "[Café] fermé");
  assert.deepEqual([highlight("", "x"), highlight("text", "")], [[], [{ text: "text", hit: false }]]);
  const text = "Mixed CASE and case";
  assert.equal(highlight(text, "case and").map((p) => p.text).join(""), text);
});

test("the query is text, trimmed and short", () => {
  assert.deepEqual([cleanQuery("  a b "), cleanQuery(["a"]), cleanQuery(undefined), cleanQuery("x".repeat(300)).length], ["a b", "", "", 200]);
});

test("a query that the server cannot read is not called a search without matches", async () => {
  assert.deepEqual(["日本", "a", "?!", "", null, "日本 v2", "Café", "42"].map(canSearch), [false, false, false, false, false, true, true, true]);
  const redis = createMemoryRedis();
  await createStore(redis, { space: "ops" }).append("channel", "notes", { ts: 1000, kind: "memo", by: "agent:a", trail: "j-1", summary: "日本 release is ready" });
  assert.equal((await buildView(redis, "ops", "recall", { q: "日本" })).results.length, 0);
  assert.equal((await buildView(redis, "ops", "recall", { q: "日本 release" })).results.length, 1);
});

test("a result opens the log that holds it, and a channel opens at the entry", () => {
  assert.equal(logHref("ops", "channel:notes", 5000), "/space/ops/knowledge/notes?before=5000#channel-log");
  assert.equal(logHref("ops", "job:a@b", 5000), "/space/ops/work/a%40b");
  assert.equal(logHref("ops", "agent:atlas", 5000), "/space/ops/agents/atlas");
  assert.deepEqual([logHref("ops", "other:x"), logHref("ops", ""), logHref("ops", null)], [null, null, null]);
});

test("one entry in two logs is one row, a decision is not called checked, and one bad log is said", async (t) => {
  t.mock.method(globalThis, "setTimeout", (fn) => queueMicrotask(fn));
  const redis = createMemoryRedis();
  const store = createStore(redis, { space: "ops" });
  const e = { ts: 1000, kind: "handoff", by: "agent:a", trail: "h-1", summary: "Rotate the build token" };
  await store.append("job", "ship", e);
  await store.append("agent", "atlas", e);
  await store.append("channel", "notes", { ts: 2000, kind: "decided", by: "human:sam", trail: "d-1", summary: "Approved: rotate it" });
  for (let i = 0; i < 45; i++) await store.append("channel", `c-${i}`, { ts: 3000 + i, kind: "memo", by: "agent:a", trail: `m-${i}`, summary: `Lunch ${i}` });
  const flaky = async (...a) => { if (String(a[1]).includes(":channel:c-30:")) throw new Error("read failed"); return redis(...a); };
  const { rows, missed } = buildRecall(await buildView(flaky, "ops", "recall", { q: "rotate" }), "ops");
  assert.deepEqual(rows.map((r) => [r.trail, r.unchecked, r.places.map((p) => p.label)]).sort(), [["d-1", true, ["#notes"]], ["h-1", false, ["ship", "atlas"]]]);
  assert.equal(missed, 1);
  assert.equal((await buildView(redis, "ops", "recall", { q: "lunch" })).results.length, 45, "every group of logs is read");
  assert.deepEqual(buildRecall(undefined, "ops"), { rows: [], missed: 0 });
});
