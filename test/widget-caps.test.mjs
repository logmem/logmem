// Regression checks for baked-in item caps across Activity, Log, Inbox, Search,
// Drawer, Agent Profile Trace, Assistant Grants, and view API endpoints.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createMemoryRedis } from "../src/lib/memory-redis.mjs";
import { createStore } from "../src/core/store.mjs";
import { buildView } from "../src/http/view.mjs";

const readApp = (rel) => readFileSync(new URL(`../public/app/${rel}`, import.meta.url), "utf8");

test("Activity and Log filter widgets load full roster/channels and always expose Show older when logNext exists", () => {
  const src = readApp("views.js");
  assert.match(src, /pages\.agents = async \(\) => \{\s*const \[d, lg\] = await Promise\.all\(\[load\('agents'\), load\('log', \{ limit: '500' \}\)\.catch\(\(\) => null\)\]\);/);
  assert.match(src, /live\.logChannels = Array\.isArray\(ch\?\.channels\)/);
  assert.match(src, /live\.logAgents = Array\.isArray\(ag\?\.agents\)/);
  assert.match(src, /uniq\(\(live\.logAgents \|\| \[\]\)\.concat\(all\.map\(\(e\) => agentName\(e\.by\)\)\)/);
  assert.doesNotMatch(src, /list\.length <= shown\.length && live\.logNext/);
  assert.match(src, /Math\.max\(ACTIVITY_PAGE, Array\.isArray\(d\.entries\) \? d\.entries\.length : ACTIVITY_PAGE\)/);
});

test("Job drawer Show older stays available alongside Load more and expands by fetched page size", () => {
  const src = readApp("drawer.js");
  assert.doesNotMatch(src, /!hasMoreLoaded && nextCursor/);
  assert.match(src, /shownCount \+= Math\.max\(50, Array\.isArray\(more\.log\) \? more\.log\.length : 50\);/);
});

test("Inbox agent combobox has no 10-item slice cap and Archive wires Load more + Show older cursor paging", () => {
  const src = readApp("interactions.js");
  assert.doesNotMatch(src, /filteredOptions\.slice\(0,\s*10\)/);
  assert.doesNotMatch(src, /filteredArchive\.slice\(0,\s*40\)/);
  assert.match(src, /import \{appendOlder,olderCursor\} from '\.\/log-model\.js';/);
  assert.match(src, /const loadOlderArchive=async\(\)=>/);
  assert.match(src, /filteredArchive\.slice\(0,archiveShown\)/);
  assert.match(src, /@click=\$\{loadOlderArchive\}>/);
});

test("Quick Search provides Show all toggle instead of silent 12-item truncation", () => {
  const src = readApp("search.js");
  assert.match(src, /const QUICK_SEARCH_LIMIT = 12;/);
  assert.match(src, /Show all \$\{allMatches\.length\} matches/);
  assert.match(src, /keepOpen: true/);
});

test("Agent trace filters the active shift across all loaded entries and expands beyond 16 spans", () => {
  const src = readApp("ui-21st.js");
  assert.doesNotMatch(src, /\.filter\(\(e\) => e && Number\(e\.ts\) > 0\)\s*\.slice\(0, 40\)/);
  assert.match(src, /shiftRows\.length \? shiftRows\.slice\(-200\) : clean\.slice\(-40\)/);
});

test("Assistant client grants widget lets users expand past 50 configured records", () => {
  const src = readApp("assistant-widget.js");
  assert.match(src, /Show all \$\{rows\.length\}/);
  assert.match(src, /Show first 50/);
});

test("what=agent returns more than 8 recent shifts (up to 50)", async () => {
  const redis = createMemoryRedis();
  let t = 1792687760000;
  const store = createStore(redis, { space: "fieldnotes", now: () => (t += 1000) });
  for (let i = 0; i < 15; i++) {
    await store.addShift("quill", { shift: `s-${i}`, ts: 1792687760000 + i * 1000, host: "mac", auto: false });
  }
  const view = await buildView(redis, "fieldnotes", "agent", { id: "quill" });
  assert.equal(view.shifts.length, 15);
});

test("what=recall defaults to 50 results and accepts limit up to 200", async () => {
  const redis = createMemoryRedis();
  let t = 1792687760000;
  const store = createStore(redis, { space: "fieldnotes", now: () => ++t });
  for (let i = 0; i < 65; i++) {
    await store.append("channel", "ops", {
      kind: "memo",
      summary: `Widget audit entry ${i} rocketship`,
      by: "agent:quill",
      ts: 1792687760000 + i,
    });
  }
  const defView = await buildView(redis, "fieldnotes", "recall", { q: "rocketship" });
  assert.equal(defView.results.length, 50);
  const bigView = await buildView(redis, "fieldnotes", "recall", { q: "rocketship", limit: "100" });
  assert.equal(bigView.results.length, 65);
});
