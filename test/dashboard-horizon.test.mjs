import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { healthSentence } from "../apps/dashboard/lib/health-model.mjs";
import { knowledgeSentence } from "../apps/dashboard/lib/knowledge-model.mjs";
import { buildSchedule, scheduleSentence } from "../apps/dashboard/lib/schedule-model.mjs";

const APP = join(import.meta.dirname, "../apps/dashboard");
const read = (f) => readFileSync(join(APP, f), "utf8");
const tsx = (dir) => readdirSync(join(APP, dir), { recursive: true }).filter((f) => f.endsWith(".tsx")).map((f) => join(dir, f));
const SPACE = "app/(workspace)/space/[space]";

test("every page of a space opens with the shared band, and no page draws its own title", () => {
  // The person who does a walkthrough sees one step on a full screen, without the band.
  const own = tsx(SPACE).filter((f) => /<h1\b/.test(read(f)) && !f.endsWith("task-walk-view.tsx"));
  assert.deepEqual(own, []);
  assert.equal(read("components/ui/page-header.tsx").match(/<h1\b/g).length, 1);
});

test("no page shows the space id as its subtitle", () => {
  assert.deepEqual(tsx(SPACE).filter((f) => /subtitle=\{`[^`]*space:\$\{space\}/.test(read(f))), []);
});

test("a card has no outline, and only the shared stylesheet holds the look values", () => {
  const files = [...tsx("app"), ...tsx("components")];
  const outlined = files.filter((f) => [...read(f).matchAll(/["'`]([^"'`\n]*\blm-soft\b[^"'`\n]*)["'`]/g)].some(([, c]) => /\bborder border-/.test(c)));
  assert.deepEqual(outlined, []);
  assert.deepEqual(files.filter((f) => /ridges-|--band-|--shadow-card/.test(read(f))), []);
});

test("both themes have a still picture, and the loading screen has the band", () => {
  const css = read("app/horizon.css");
  assert.equal(css.match(/--band-picture: url\([^)]*ridges-night\.svg/g).length, 2, "system dark and chosen dark");
  assert.match(css, /--band-picture: url\([^)]*ridges-morning\.svg/);
  assert.doesNotMatch(read("assets/ridges-night.svg"), /<script|<foreignObject|href=|<animate/i);
  assert.match(read("components/ui/state-panel.tsx"), /className="lm-band"/);
});

test("a jump to an Inbox section leaves room for the sticky bar", () => {
  // The bar ends 76px from the top. On a phone it does not stick.
  const margins = [...read(`${SPACE}/components/inbox-view.tsx`).matchAll(/scroll-mt-(\d+)/g)].map((m) => Number(m[1]) * 4);
  assert.equal(margins.length, 6);
  assert.ok(margins.every((px) => px >= 80), String(margins));
});

test("a title in a plain span keeps the title font", () => {
  const css = read("app/horizon.css");
  assert.match(css, /main h2\.font-heading > span\[class\]/);
  assert.doesNotMatch(css, /main h2\.font-heading > span \{/);
});

test("the sentence under a title counts what was read, and leaves out what was not", () => {
  assert.equal(knowledgeSentence({ channels: [{}], decisions: { waiting: 2 } }), "One channel. Two decisions wait for an answer.");
  assert.equal(knowledgeSentence({ channels: null, decisions: { waiting: 1 } }), "One decision waits for an answer.");
  assert.doesNotMatch(knowledgeSentence({ channels: null, decisions: null }), /No |0/);
  assert.equal(healthSentence({ total: 0, overdue: 0 }), "No request waits for an answer.");
  assert.equal(healthSentence({ total: 5, overdue: 1 }), "Five requests wait for an answer. One is overdue.");
  assert.equal(healthSentence({ total: 1, overdue: 0 }), "One request waits for an answer. None is overdue.");
  assert.equal(scheduleSentence({ ran: 3, missed: 0, upcoming: 2, planned: 0, unknown: 4 }), "Planned runs today: 3 ran, 2 to come, 4 unknown.");
  assert.doesNotMatch(scheduleSentence(undefined), /\d/);
});

test("a shift names the state that the server sent, and an agent with no entry stays unknown", () => {
  const shift = (state) => buildSchedule([{ id: "a", shift: { ts: 1 }, seen: { state } }]).shifts[0].statusLabel;
  assert.deepEqual(["active", "idle", "offline", "unknown", undefined].map(shift), ["Active", "Idle", "Quiet", "Unknown", "Unknown"]);
});

test("Chat keeps one form for the empty page and the talk, and a source opens its record", () => {
  const chat = read(`${SPACE}/components/chat-panel.tsx`);
  assert.equal(chat.match(/<CitedAnswerChatInput/g).length, 1);
  assert.match(chat, /<CitedSourcesBar sources=\{m\.sources\}/);
  assert.match(chat, /Nothing ran\. Chat cannot act yet\./);
  const sources = read("components/ui/cited-answer-chat-input.tsx");
  assert.match(sources, /\/work\/\$\{encodeURIComponent\(id\)\}/);
  assert.match(sources, /\/knowledge\/\$\{encodeURIComponent\(id\)\}/);
});
