// What a list shows when a live update arrives. The browser checks are in scripts/check-dashboard-motion.mjs.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { activeIds, CLOSE_MS, ENTER_MS, EXIT_MS, first, isHeld, keepIn, newLabel, next, release } from "../apps/dashboard/lib/live-list-model.mjs";

const S = "apps/dashboard/app/(workspace)/space/[space]";
const U = "apps/dashboard/components/ui";
const read = (p) => readFileSync(join(import.meta.dirname, "..", p), "utf8");

const CALM = { reading: false, aiming: false, focused: null };
const READING = { ...CALM, reading: true };
const AIMING = { ...CALM, aiming: true };
const f = first(["a", "b"], 1, "");
const live = (state, ids, hold = CALM, more = {}) => next(state, { ids, at: state.at + 1, view: "", ...more }, "live", hold);
const own = (state, ids, hold = CALM) => next(state, { ids, at: state.at, view: "" }, "person", hold);

test("a new row shows in its place", () => {
  const r = live(f, ["n", "a", "b"]);
  assert.deepEqual([r.state.order, r.added, r.left, r.mode], [["n", "a", "b"], ["n"], [], "rows"]);
});

test("a finished row leaves", () => {
  const r = live(f, ["b"]);
  assert.deepEqual([r.state.order, r.added, r.left, r.mode], [["b"], [], ["a"], "rows"]);
});

test("more than 5 changes show together, and exactly 5 move one by one", () => {
  const six = ["1", "2", "3", "4", "5", "6"];
  assert.equal(live(f, [...six, "a", "b"]).mode, "together");
  assert.equal(live(f, [...six.slice(0, 4), "b"]).mode, "rows");
});

test("an update that changes no row moves nothing", () => {
  assert.equal(live(f, ["a", "b"]).mode, "none");
  assert.equal(live(f, ["b", "a"]).mode, "rows");
});

test("a filter moves nothing", () => {
  const r = live(f, ["b", "c"], CALM, { view: "late" });
  assert.deepEqual([r.state.order, r.mode, r.state.view], [["b", "c"], "none", "late"]);
});

test("Load older moves nothing", () => {
  const ids = ["a", "b", ...Array.from({ length: 50 }, (_, i) => `o${i}`)];
  const r = own(f, ids);
  assert.deepEqual([r.state.order, r.added, r.mode], [ids, [], "none"]);
});

test("the person's own removal leaves with a movement, also under the pointer", () => {
  for (const hold of [CALM, AIMING, READING]) {
    const r = own(f, ["b"], hold);
    assert.deepEqual([r.state.order, r.left, r.mode], [["b"], ["a"], "rows"]);
  }
});

test("new rows wait while the person reads, and a finished row leaves", () => {
  const n = live(f, ["n", "a", "b"], READING);
  assert.deepEqual([n.state.order, n.state.waiting, n.mode], [["a", "b"], ["n"], "none"]);
  const g = live(f, ["b"], READING);
  assert.deepEqual([g.state.order, g.left], [["b"], ["a"]]);
});

test("nothing moves under the pointer", () => {
  const r = live(f, ["n", "b", "a"], AIMING);
  assert.deepEqual([r.state.order, r.state.waiting, r.mode], [["a", "b"], ["n"], "none"]);
  assert.equal(isHeld(r.state), true);
  const g = live(f, ["b"], AIMING);
  assert.deepEqual([g.state.order, g.state.gone], [["a", "b"], ["a"]]);
});

test("the focused row stays when another person finishes it", () => {
  const r = live(f, ["b"], { ...CALM, focused: "a" });
  assert.deepEqual([r.state.order, r.state.gone, r.left], [["a", "b"], ["a"], []]);
  const later = release(r.state);
  assert.deepEqual([later.state.order, later.left], [["b"], ["a"]]);
});

test("a finished row that comes back is a normal row again", () => {
  const r = live(live(f, ["b"], AIMING).state, ["a", "b"], AIMING);
  assert.deepEqual([r.state.order, r.state.gone, r.added], [["a", "b"], [], []]);
});

test("a waiting row that is finished never shows", () => {
  const r = live(live(f, ["n", "a", "b"], READING).state, ["a", "b"], READING);
  assert.deepEqual([r.state.order, r.state.waiting, r.added, r.left], [["a", "b"], [], [], []]);
});

test("a second update adds to the number", () => {
  const r = live(live(f, ["n", "a", "b"], READING).state, ["m", "n", "a", "b"], READING);
  assert.deepEqual(r.state.waiting, ["m", "n"]);
  assert.equal(newLabel(r.state.waiting.length), "2 new");
});

test("the person's own change shows at once, and rows of others keep waiting", () => {
  const waits = live(f, ["n", "a", "b"], READING).state;
  const r = next(waits, { ids: ["mine", "n", "a", "b"], at: 3, view: "" }, "person", READING);
  assert.deepEqual([r.state.order, r.state.waiting, r.added], [["mine", "a", "b"], ["n"], ["mine"]]);
  assert.deepEqual(own(waits, ["n", "b"], READING).state.waiting, ["n"]);
});

test("a list of fixed length stays full", () => {
  const r = live(f, ["n", "a"], READING, { capped: true });
  assert.deepEqual([r.state.order, r.state.waiting, r.state.gone], [["a", "b"], ["n"], ["b"]]);
});

test("an action on all rows never takes one that waits or is gone", () => {
  assert.deepEqual(activeIds(live(f, ["n", "a", "b"], READING).state), ["a", "b"]);
  assert.deepEqual(activeIds(live(f, ["n", "b"], AIMING).state), ["b"]);
  // The buttons for several answers use these rows, and not all rows that the server sent.
  const tray = read(`${U}/decision-approval-card.tsx`);
  assert.match(tray, /const batchable = onBatch \? active\.filter/);
  const inbox = read(`${S}/components/inbox-view.tsx`);
  assert.doesNotMatch(inbox, /startAcknowledge\([^)]*visibleReviews|setSelectedReviews\([^)]*visibleReviews/);
});

test("release shows all in the order of the server", () => {
  const two = live(live(f, ["n", "a", "b"], READING).state, ["m", "n", "b", "a"], READING).state;
  const r = release(two);
  assert.deepEqual([r.state.order, r.state.waiting, r.state.gone, r.added], [["m", "n", "b", "a"], [], [], ["m", "n"]]);
  assert.equal(isHeld(r.state), false);
  const full = release(live(f, ["n", "a"], READING, { capped: true }).state);
  assert.deepEqual([full.state.order, full.left], [["n", "a"], ["b"]]);
});

test("a row that stays keeps its place behind the row that it followed", () => {
  assert.deepEqual(keepIn(["n", "a", "c"], ["a", "b", "c", "d"], ["b", "d"]), ["n", "a", "b", "c", "d"]);
  assert.deepEqual(keepIn(["b"], ["a", "b"], ["a"]), ["a", "b"]);
});

test("the button says how many are new", () => {
  assert.deepEqual([1, 3, 99, 120].map(newLabel), ["1 new", "3 new", "99 new", "99+ new"]);
});

test("exits are faster than entries, and one change ends in 420 ms", () => {
  assert.ok(EXIT_MS < ENTER_MS && ENTER_MS <= 420 && EXIT_MS + CLOSE_MS <= 420);
});

test("one file moves the rows, and it obeys reduced motion and a hidden tab", () => {
  const src = read(`${U}/live-motion.ts`);
  assert.match(src, /prefers-reduced-motion: reduce/);
  assert.match(src, /document\.hidden/);
  assert.doesNotMatch(src, /pointer-events|pointerEvents|\.finished|#[0-9a-f]{3,8}\b/i);
  for (const f of [`${U}/live-list.tsx`, `${U}/count.tsx`, `${S}/components/new-items.tsx`]) assert.doesNotMatch(read(f), /\.animate\(/, f);
  assert.match(read(`${S}/components/page-motion.ts`), /import \{[^}]*canMove[^}]*\} from '[^']*live-motion'/);
});

test("only the live loop asks for data as the live loop", () => {
  assert.match(read(`${S}/components/live-refresh.tsx`), /refresh\('live'\)/);
  for (const f of ["use-space-action.ts", "use-decision-answer.ts", "plan-priority.tsx", "inbox-view.tsx"]) {
    const src = read(`${S}/components/${f}`);
    assert.match(src, /useRefresh\(\)/, f);
    assert.doesNotMatch(src, /'live'\)|router\.refresh/, f);
  }
});

test("the layout holds the state once, and shows the button", () => {
  const src = read(`${S}/layout.tsx`);
  assert.equal((src.match(/<LiveHold>/g) || []).length, 1);
  assert.match(src, /<NewItems \/>/);
});

test("the button is a real button, and a number is plain text that ticks", () => {
  assert.match(read(`${S}/components/new-items.tsx`), /<button[\s\S]*newLabel\(/);
  assert.match(read(`${U}/count.tsx`), /\{value\}/);
  assert.match(read(`${U}/stat-tile.tsx`), /<Count value=\{value\}/);
});

test("every list of records shows live changes", () => {
  const C = `${S}/components`;
  for (const [f, lists] of [[`${S}/today/page.tsx`, 4], [`${C}/inbox-view.tsx`, 3], [`${C}/work-view.tsx`, 1], [`${C}/activity-view.tsx`, 1], [`${C}/plans-view.tsx`, 1], [`${C}/plan-detail-view.tsx`, 2], [`${C}/agents-table-view.tsx`, 2], [`${C}/agent-detail-view.tsx`, 2], [`${C}/decisions-view.tsx`, 1], [`${C}/job-detail-view.tsx`, 2], [`${C}/comments-section.tsx`, 1]]) {
    const src = read(f);
    const found = src.match(/<LiveList\b.*/g) || [];
    assert.equal(found.length, lists, f);
    for (const tag of found) assert.match(tag, /\bat=\{/, f);
  }
  for (const f of ["kanban-board", "activity-timeline", "decision-approval-card"]) assert.match(read(`${U}/${f}.tsx`), /useLiveRows\(/, f);
  for (const f of ["settings-view", "chat-panel", "recall-form", "walk-player", "walkthrough-writer"]) assert.doesNotMatch(read(`${C}/${f}.tsx`), /LiveList|useLiveRows/, f);
});

test("the Inbox keys skip a row that is gone", () => {
  assert.match(read(`${S}/components/inbox-view.tsx`), /!n\.inert/);
});
