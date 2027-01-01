// What a list shows when a live update arrives. The browser checks are in scripts/check-dashboard-motion.mjs.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { CLOSE_MS, ENTER_MS, EXIT_MS, first, isHeld, keepIn, newLabel, next, release } from "../apps/dashboard/lib/live-list-model.mjs";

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
