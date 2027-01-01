// The movement between dashboard pages. The browser checks are in scripts/check-dashboard-motion.mjs.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { moveOf, rowDelay, titleKey, travelOf, MOVE_MS, ROW_MS } from "../apps/dashboard/lib/motion-model.mjs";

const S = "apps/dashboard/app/(workspace)/space/[space]";
const read = (p) => readFileSync(join(import.meta.dirname, "..", p), "utf8");

test("a move goes across, deeper or back", () => {
  assert.equal(moveOf("/space/a/work", "/space/a/inbox"), "across");
  assert.equal(moveOf("/space/a/work?view=list", "/space/a/work/fix-login"), "deeper");
  assert.equal(moveOf("/space/a/work/fix-login", "/space/a/work"), "back");
  assert.equal(moveOf("/space/a/today", "/space/a/decisions/t1"), "deeper");
  assert.equal(moveOf("/space/a/plans/p1", "/space/a/work/fix-login"), "across");
  assert.equal(moveOf("/space/a/work", "/space/b/work/fix-login"), "across"); // another space
});

test("the first 8 rows take turns, the rest join the last one, and all end in time", () => {
  assert.deepEqual([0, 1, 7, 8, 200].map(rowDelay), [0, 40, 280, 280, 280]);
  assert.ok(rowDelay(200) + ROW_MS <= 420);
  assert.ok(MOVE_MS <= 420);
});

test("a title starts at the place and the size of its row", () => {
  assert.deepEqual(
    travelOf({ left: 340, top: 500, size: 18 }, { left: 280, top: 80, size: 36 }),
    { x: 60, y: 420, scale: 0.5 },
  );
});

test("only a link to the top of a record has a title that travels", () => {
  assert.equal(titleKey("/space/a/work/fix-login"), "/space/a/work/fix-login");
  assert.equal(titleKey("/space/a/work/fix-login?before=9"), "/space/a/work/fix-login");
  for (const h of ["/space/a/work/fix-login#comments", "/space/a/work", "/space/a/work/fix-login/walkthrough", "/select-space"]) assert.equal(titleKey(h), null, h);
});
