// The quick search of the dashboard: jump to a job, agent, plan or page.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createMemoryRedis } from "../src/lib/memory-redis.mjs";
import { createStore } from "../src/core/store.mjs";
import { createPlan } from "../src/core/plans.mjs";
import { SPACE_PAGES } from "../apps/dashboard/lib/server/routes.mjs";
import { readSearchItems } from "../apps/dashboard/lib/server/search-items.mjs";
import { findItems, pageItems, searchRows } from "../apps/dashboard/lib/search-model.mjs";

test("jobs, agents and plans are listed with the page that opens them, and a read writes nothing", async (t) => {
  t.mock.method(globalThis, "setTimeout", (fn) => queueMicrotask(fn));
  const redis = createMemoryRedis();
  const store = createStore(redis, { space: "ops" });
  await createPlan(store, { id: "launch-q1", title: "Launch in January" });
  await store.setWho("job", "ship", { title: "Ship the site", plan: "launch-q1", track: "web" });
  await store.setWho("job", "old", { plan: "Old plan" });
  await store.setWho("job", "bad", { title: "Unreadable" });
  await store.setWho("agent", "atlas", {});
  await store.setNow("agent", "atlas", { doing: "Tests the build" });
  const used = new Set();
  const watched = async (...a) => { used.add(a[0]); if (String(a[1]).includes(":job:bad:")) throw new Error("read failed"); return redis(...a); };
  const { items, missed } = await readSearchItems(createStore(watched, { space: "ops" }), "ops");
  assert.deepEqual(items.map((i) => [i.kind, i.label, i.sub, i.href]).sort(), [
    ["Agent", "atlas", "Tests the build", "/space/ops/agents/atlas"],
    ["Job", "Ship the site", "launch-q1 › web › ship", "/space/ops/work/ship"],
    ["Job", "bad", "bad", "/space/ops/work/bad"],
    ["Job", "old", "Old plan › old", "/space/ops/work/old"],
    ["Plan", "Launch in January", "launch-q1", "/space/ops/plans/launch-q1"],
    ["Plan", "Old plan", "", "/space/ops/plans/Old%20plan"],
  ]);
  assert.equal(missed, 1);
  assert.deepEqual([...used].filter((c) => !/^(GET|MGET|SMEMBERS|HGETALL|ZRANGE.*|EXISTS|TYPE)$/.test(c)), []);
});

test("every page of the space can be found", () => {
  assert.deepEqual(pageItems("ops").map((p) => p.href), [...SPACE_PAGES, "settings"].map((p) => `/space/ops/${p}`));
});

test("a name that starts with the words is before one that only holds them", () => {
  const job = (label, sub = "") => ({ kind: "Job", label, sub, href: `/j/${label}` });
  const items = [job("Reset the box"), job("New setup"), job("Other", "settle"), ...pageItems("ops")];
  assert.deepEqual(findItems(items, " SET ").map((i) => i.label), ["New setup", "Space settings", "Reset the box", "Other"]);
  assert.deepEqual(findItems(items, "setup new").map((i) => i.label), ["New setup"]);
  assert.deepEqual(findItems(items, "(.*"), []);
  assert.ok(findItems(items, " ").every((i) => i.kind === "Page"));
});

test("twelve matches are shown, then a row shows the rest", () => {
  const items = Array.from({ length: 15 }, (_, i) => ({ kind: "Job", label: `Task ${i}`, sub: "", href: `/j/${i}` }));
  const own = (rows) => rows.filter((r) => r.kind !== "Recall");
  const short = own(searchRows(items, "task", { space: "ops" }));
  assert.equal(short.length, 13);
  assert.deepEqual([short[12].label, short[12].href], ["Show all 15 matches", null]);
  assert.equal(own(searchRows(items, "task", { space: "ops", showAll: true })).length, 15);
  assert.equal(own(searchRows(items.slice(0, 12), "task", { space: "ops" })).length, 12);
  const kept = own(searchRows(items, "task", { space: "ops", keep: "/j/14" }));
  assert.deepEqual([kept.length, kept[12].key, kept[13].key], [14, "/j/14", "more"], "the picked row stays when better matches arrive");
  const recall = searchRows(items, "a&b #1", { space: "ops" }).find((r) => r.kind === "Recall");
  if (SPACE_PAGES.includes("recall")) assert.equal(recall.href, "/space/ops/recall?q=a%26b%20%231");
  else assert.equal(recall, undefined);
});

test("the search route checks read access before it reads, and only reads", () => {
  const src = readFileSync(new URL("../apps/dashboard/app/api/space/[space]/search/route.ts", import.meta.url), "utf8");
  assert.ok(src.indexOf("requireSpace(space, 'read')") > 0);
  assert.ok(src.indexOf("requireSpace(space, 'read')") < src.indexOf("await readSearchItems("));
  assert.match(src, /no-store/);
  assert.doesNotMatch(src, /export async function (POST|PUT|PATCH|DELETE)/);
});
