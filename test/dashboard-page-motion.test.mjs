// The movement between dashboard pages. The browser checks are in scripts/check-dashboard-motion.mjs.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { moveOf, rowDelay, titleKey, travelOf, MOVE_MS, ROW_MS } from "../apps/dashboard/lib/motion-model.mjs";
import { outlineOf } from "../apps/dashboard/lib/page-outline.mjs";
import { needCards } from "../apps/dashboard/lib/brief-model.mjs";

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

test("one file moves the pages, and it obeys reduced motion and a hidden tab", () => {
  const src = read(`${S}/components/page-motion.ts`);
  // canMove() is shared with the live changes, and test/dashboard-live-list.test.mjs checks it.
  assert.ok((src.match(/canMove\(\)/g) || []).length >= 4);
  assert.match(src, /currentTime/);
  assert.doesNotMatch(read(`${S}/components/page-change.tsx`), /\.animate\(|lm-arrive/);
});

test("a movement never takes clicks away and never holds a page back", () => {
  const src = read(`${S}/components/page-motion.ts`) + read(`${S}/components/page-change.tsx`);
  assert.doesNotMatch(src, /pointer-events|pointerEvents|startViewTransition|\.finished/);
});

test("each list marks the title of its records", () => {
  for (const f of ["work-view", "plans-view", "agents-table-view", "decisions-view", "inbox-view", "plan-detail-view"])
    assert.match(read(`${S}/components/${f}.tsx`), /data-title=\{/, f);
  for (const f of [`${S}/knowledge/page.tsx`, `${S}/today/page.tsx`, "apps/dashboard/components/ui/kanban-board.tsx"])
    assert.match(read(f), /data-title=\{/, f);
  assert.doesNotMatch(read(`${S}/components/activity-view.tsx`), /data-title/);
});

test("the outline of an agent keeps the place of the logo", () => {
  assert.equal(outlineOf("/space/a/agents/quill").logo, true);
  assert.equal(outlineOf("/space/a/work/fix-login").logo, undefined);
});

test("rows arrive only when a page replaces its outline", () => {
  const src = read(`${S}/components/page-change.tsx`);
  assert.equal((src.match(/arriveRows\(/g) || []).length, 1);
  for (const f of ["live-refresh.tsx", "use-refresh.ts"]) assert.doesNotMatch(read(`${S}/components/${f}`), /page-motion/, f);
});

test("the spring passes its end by 4% at most", () => {
  const curve = read("apps/dashboard/app/horizon.css").match(/--ease-spring: linear\(([^)]*)\)/)[1];
  const stops = curve.split(",").map((s) => parseFloat(s));
  assert.ok(Math.max(...stops) > 1 && Math.max(...stops) <= 1.04);
  assert.equal(stops.at(-1), 1);
});

test("a Brief card marks its title only when it shows all the words of the page", () => {
  const card = (summary) => needCards([{ type: "decision", trail: "t1", summary }], { base: "/space/a", person: "human:a", now: 1 })[0];
  const long = "Send issue 15 to all subscribers on Tuesday at 9 am. The draft is final and the sponsor has approved the link, so nothing else has to change before it goes out.";
  assert.equal(card("Send issue 15?").record, "/space/a/decisions/t1");
  assert.notEqual(card(long).title, long);
  assert.equal(card(long).record, undefined);
});

test("a page that slides in cannot make the screen wider", () => {
  assert.match(read(`${S}/layout.tsx`), /min-w-0 flex-1 flex-col overflow-x-clip/);
});
