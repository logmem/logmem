# Connected Movement Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A person sees where a page came from and where it went, and no click waits for a movement.

**Architecture:** `PageChange` already knows each click before the next page is ready. It now also records the kind of move and the place of the clicked title. Small functions then move the real elements with the Web Animations API: the title, the content, the rows and the landscape. A movement that starts on the outline continues at the same point on the real page.

**Tech Stack:** Next.js 16.5.3, React 19.3.1, Web Animations API, `node --test`, Playwright in `npm run check:motion`. No new dependency.

**Spec:** `docs/superpowers/specs/2026-12-31-dashboard-lively-motion-design.md`, step 2 ("Connected movement"), sections 2 and 6.

## Ruling: not the React page transitions

The spec picked "the page transitions built into the browser and React" as our call. Step 1 changed the facts, so this plan does not use them:

- Our outline shows with a normal state update. React starts its transitions only from a React transition, so the row and the outline never pair. To wait for a pair would bring the pause back.
- The Next.js guide says that the Back and Forward buttons of the browser never run them.
- During a browser page transition, a layer over the page takes the clicks. The elements that move stay hard to click, also with the fix from the guide.

Result for the person: the travel in the spec stays, and it also works with the Back button. A browser without the Web Animations API still gets instant pages. Cost if wrong: about 150 lines of our own code to remove.

## Measured before this plan (sample data, Chrome, 2026-12-31)

| Question | Result |
|---|---|
| How fast does browser Back draw the old list? | 0 to 29 ms in 21 cases with a 2 s server delay. No outline shows |
| Is the old title still on screen at `popstate`? | Yes, in each case where the event was recorded |
| Does a row title equal the title of its page? | Yes on Work, Plans, Agents, Knowledge and for Inbox requests |
| Does the outline title sit at the real place? | Yes on a laptop. An agent page is 64 px to the right, because of its logo. A phone is 6 to 13 px lower |
| Frame rate with the CPU slowed 4 times | 60 each second for the rows, the title and the landscape. Worst frame 19 ms |

The frame rate comes from Chrome on a Mac. It is not a real phone.

## Global Constraints

- "Between menu pages: a short fade with a small rise."
- "The title of the row travels to the title of the new page, and the content slides in from the right. Back reverses it."
- "Rows arrive one by one, 40 ms apart, for the first 8 rows. The rest arrive together."
- "Rows arrive one by one only when a person opens a page. A live refresh never repeats it."
- "The landscape moves a little when the page opens, then rests."
- "One movement takes 420 ms at most." The full row sequence counts as one movement.
- "Bounce is for things that arrive. Text, tables and forms do not bounce."
- "Motion delays a click, a scroll or typing" must not happen. No movement starts a timer that a click waits for, and nothing takes `pointer-events` away.
- With reduced motion on, nothing moves. A hidden tab moves nothing.
- Each click still shows its answer in less than 100 ms, and the number of server requests does not change.
- No raw hex colours in `apps/dashboard`. No `loading.tsx` under the space folder.

## Review Focus

1. The person clicks again during a movement. The second move starts from its own click, and no element stays half moved or see-through. Test in Task 5.
2. The real page arrives during the slide. The slide continues and does not start again. Test in Task 2 and Task 5.
3. The person goes Back to a row that is scrolled away or no longer in the list. Nothing travels, and the scroll place is right. Test in Task 3 and Task 5.
4. A live refresh arrives just after a page opens. No row or title moves again. Test in Task 4 and Task 5.
5. The link goes to a part of a page, such as `#comments`. Nothing travels, because that page opens lower down. Test in Task 1 and Task 5.

## Files

`S` stands for `apps/dashboard/app/(workspace)/space/[space]`.

| File | Work |
|---|---|
| `apps/dashboard/lib/motion-model.mjs` (new) | Pure rules: the kind of move, the times, the travel sum |
| `S/components/page-motion.ts` (new) | Moves elements. The only file that calls `animate()` for a page change |
| `S/components/page-change.tsx` | Records the move and the title, and calls `page-motion.ts` |
| `apps/dashboard/components/ui/page-outline.tsx`, `apps/dashboard/lib/page-outline.mjs` | A record outline can show a title, and has the exact place of the real one |
| `apps/dashboard/app/horizon.css` | `--ease-spring`, and `lm-arrive` leaves the band alone |
| Views with record titles (Task 3) | `data-title` on each title |
| `test/dashboard-page-motion.test.mjs` (new), `scripts/check-dashboard-motion.mjs` | Tests and browser checks |

---

### Task 1: The rules

**Files:**
- Create: `apps/dashboard/lib/motion-model.mjs`
- Test: `test/dashboard-page-motion.test.mjs`

**Interfaces:**
- Produces:
  - `MOVE_MS = 320`, `ROW_MS = 140`, `ROW_STEP_MS = 40`, `ROWS_IN_TURN = 8`, `BACK_TRAVEL_MS = 300`
  - `moveOf(from: string, to: string): 'across' | 'deeper' | 'back'`
  - `rowDelay(index: number): number`
  - `travelOf(from: Box, to: Box): { x: number, y: number, scale: number }`, with `Box = { left: number, top: number, size: number }`. `size` is the font size in px.
  - `titleKey(href: string): string | null`. The path of a record with no search, or null for another page or an address with a fragment.

- [ ] **Step 1: Write the failing tests**

```js
import test from "node:test";
import assert from "node:assert/strict";
import { moveOf, rowDelay, titleKey, travelOf, MOVE_MS, ROW_MS } from "../apps/dashboard/lib/motion-model.mjs";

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
```

- [ ] **Step 2: Run** `node --test test/dashboard-page-motion.test.mjs`. Expected: FAIL, module not found.
- [ ] **Step 3: Write `motion-model.mjs`.** `moveOf` compares the number of path parts after the space. `titleKey` uses `outlineOf(path)?.kind === 'record'` from `page-outline.mjs`.
- [ ] **Step 4: Run the test again.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(dashboard): rules for movement between pages`.

### Task 2: The content and the landscape move

**Files:**
- Create: `S/components/page-motion.ts`
- Modify: `S/components/page-change.tsx`, `apps/dashboard/app/horizon.css`
- Test: `test/dashboard-page-motion.test.mjs`

**Interfaces:**
- Consumes: `moveOf`, `MOVE_MS` from Task 1.
- Produces:
  - `canMove(): boolean`. False with reduced motion, a hidden tab or no `Element.prototype.animate`.
  - `openPage(root: HTMLElement, move: Move, elapsed?: number): void`. `root` is the outline or the real page.
  - `Change` and `Trip` in `page-change.tsx` get `move: Move` and `began: number` (`performance.now()` at the click).

Rules for `openPage`:

- It moves each element that follows the visible `.lm-band`. The band itself stays still, so the title is a fixed point. A page without a band moves as one block.
- `across`: from 8 px lower. `deeper`: from 24 px to the right. `back`: from 24 px to the left. Each one starts at opacity 0.35 and takes `MOVE_MS` with `--ease-standard`.
- The landscape: `backgroundPosition` of the band starts 4% from its place and comes to rest. Across starts lower, deeper starts right, back starts left. Read the place at rest with `getComputedStyle`, because the Brief uses another one.
- `elapsed` sets `currentTime`. At `MOVE_MS` or more, nothing moves.
- It cancels the movements that an earlier call started in the same stage.

Rules for `PageStage`:

- When an outline shows: `openPage(outline, move)`.
- When the real page replaces it: `openPage(page, move, performance.now() - began)`. If the move already ended, only the present `lm-arrive` fade runs.
- `lm-arrive` changes to fade only what follows the band, because the title is already there.
- When browser Back or Forward shows a page at once: `openPage(page, move)` after `land()` has set the scroll place in its frame.

- [ ] **Step 1: Write the failing tests** (add the imports of `readFileSync` and `join`)

```js
const S = "apps/dashboard/app/(workspace)/space/[space]";
const read = (p) => readFileSync(join(import.meta.dirname, "..", p), "utf8");

test("one file moves the pages, and it obeys reduced motion and a hidden tab", () => {
  const src = read(`${S}/components/page-motion.ts`);
  assert.match(src, /prefers-reduced-motion: reduce/);
  assert.match(src, /document\.hidden/);
  assert.match(src, /currentTime/);
  assert.doesNotMatch(read(`${S}/components/page-change.tsx`), /\.animate\(/);
});

test("a movement never takes clicks away and never waits before a page shows", () => {
  const src = read(`${S}/components/page-motion.ts`) + read(`${S}/components/page-change.tsx`);
  assert.doesNotMatch(src, /pointer-events|pointerEvents|startViewTransition|\.finished/);
});

test("the arrival fade leaves the band and its title alone", () => {
  assert.match(read("apps/dashboard/app/horizon.css"), /\.lm-arrive[^{]*\.lm-band ~ \*/);
});
```

- [ ] **Step 2: Run the test.** Expected: 3 FAIL.
- [ ] **Step 3: Write `page-motion.ts`** and connect it in `page-change.tsx` with the rules above.
- [ ] **Step 4: Run** `node --test test/dashboard-*.test.mjs` and, in `apps/dashboard`, `npx tsc --noEmit`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(dashboard): pages move in the direction that the person goes`.

### Task 3: The title travels

**Files:**
- Modify: `S/components/page-motion.ts`, `S/components/page-change.tsx`, `apps/dashboard/components/ui/page-outline.tsx`, `apps/dashboard/lib/page-outline.mjs`, `apps/dashboard/app/horizon.css`
- Modify, for `data-title`: `work-view`, `plans-view`, `agents-table-view`, `decisions-view`, `inbox-view`, `plan-detail-view` in `S/components`, `S/knowledge/page.tsx`, `S/today/page.tsx`, `apps/dashboard/components/ui/kanban-board.tsx`
- Test: `test/dashboard-page-motion.test.mjs`

**Interfaces:**
- Consumes: `titleKey`, `travelOf`, `BACK_TRAVEL_MS` from Task 1. `canMove`, `began` from Task 2.
- Produces:
  - `data-title={path}` on the element that holds the title of a record. The value is the path of its page, with no search or fragment.
  - `findTitle(root: ParentNode, key: string, near?: Element): HTMLElement | null`. It looks in the `li`, `tr` or card of `near` first, and then takes the first visible match.
  - `boxOf(el: HTMLElement): Box`
  - `travel(el: HTMLElement, from: Box): void`
  - `PageOutline` gets `logo?: boolean`, and `agents/[agent]` in the page table sets it.

Rules:

- **Deeper.** On a click, `start(href, link?)` takes the key with `titleKey(href)` and finds the title. It measures the title before the window moves to the top. The outline shows its full text in the real `h1`, and the `h1` travels from the row. The real page then shows the same words at the same place, so nothing moves again.
- **Back.** At `popstate`, or on a click to a list, record the key, the text and the `Box` of the open `h1`. When the list shows, find the title with that key. It travels from the recorded place to its row.
- Back travels only if the list shows within `BACK_TRAVEL_MS` and the row is in view after the scroll place is set. A browser Back is fast enough. The "Back to Work" link usually waits for the server, so then only the content slides.
- The travel takes `MOVE_MS` with `--ease-carry` and uses `transform` only, from the top left. It does not bounce, because it is text.
- No title found: the outline keeps its grey bar, as now.
- Mark a title only if it has the same words as the `h1` of its page. An entry in Activity and a link that shows only an id get no mark.
- The record outline gets the exact height of the real back link (44 px on a phone), the phone size of the title bar and a 48 px logo place for an agent. Measure the logo on the real page and use its value if it differs.

- [ ] **Step 1: Write the failing tests** (add the import of `outlineOf` from `page-outline.mjs`)

```js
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
```

- [ ] **Step 2: Run the test.** Expected: 2 FAIL.
- [ ] **Step 3: Change the outline** so that a record title and a logo place fit the real page.
- [ ] **Step 4: Add `data-title`** in the views, then `findTitle`, `boxOf` and `travel`, then connect both directions.
- [ ] **Step 5: Run the dashboard tests and the typecheck.** Expected: PASS.
- [ ] **Step 6: Commit** `feat(dashboard): a title travels between its row and its page`.

### Task 4: Rows arrive one by one

**Files:**
- Modify: `S/components/page-motion.ts`, `S/components/page-change.tsx`, `apps/dashboard/app/horizon.css`
- Test: `test/dashboard-page-motion.test.mjs`

**Interfaces:**
- Consumes: `rowDelay`, `ROW_MS` from Task 1.
- Produces: `arriveRows(page: HTMLElement): void`. CSS token `--ease-spring`.

Rules:

- `PageStage` calls it once, when the real page replaces an outline. So a live refresh, a filter and a browser Back never run it.
- Rows are `.lm-item`, `.lm-job`, `.lm-agent-card`, `.lm-soft.lm-need`, `.lm-log-row`, `.lm-stat-tile` and `tbody > tr`, in page order, and only those in view. A row in a row counts once.
- Each row starts at opacity 0 and 8 px lower, waits `rowDelay(i)` and takes `ROW_MS`. Use `fill: 'backwards'`, so no style stays after the end.
- Cards and tiles use `--ease-spring`. Table rows, log rows and list rows hold text, so they use `--ease-standard`.
- `--ease-spring` is a `linear()` curve that goes past its end by 4% at most and comes back once.
- If rows arrive, the `lm-arrive` fade does not run on their list as well.

- [ ] **Step 1: Write the failing tests**

```js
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
```

- [ ] **Step 2: Run the test.** Expected: 2 FAIL.
- [ ] **Step 3: Add the token and `arriveRows`,** then call it in `PageStage`.
- [ ] **Step 4: Run** `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(dashboard): rows arrive one by one`.

### Task 5: Check in a browser

**Files:**
- Modify: `scripts/check-dashboard-motion.mjs`

The script already builds a copy with sample data and removes it at the end. Add cases to its list, so they run side by side. Keep the whole run near one minute. Read movements with `document.getAnimations()` and not with pictures.

- [ ] **Step 1: Add these cases.** Each one must fail when its feature is switched off, so check that once.
  - Work, Plans, Agents, Knowledge, Decisions, Inbox and Brief: the title in the outline equals the `h1` of the real page, and the two differ by 1 px at most in place. Run it at 1440 px and 390 px wide. A title with other words loses its `data-title`.
  - A real page that arrives after 100 ms continues the slide. `currentTime` never goes down.
  - Browser Back from a record: the row title travels, and the scroll place is exact.
  - Back to a row that is out of view: no title travels.
  - A link to `#comments`: no title travels, and the page opens at the comments.
  - A second click after 100 ms: 500 ms later, no movement runs, and each element has opacity 1 and no transform.
  - A live refresh 50 ms after a page opens: no row starts again. Scroll, focus and typed text stay.
  - Reduced motion: no movement runs on a click or on Back.
  - A click on the 8th row 50 ms after the page shows opens that row.
  - No title is cut off on its way by a card with `overflow-hidden`.
- [ ] **Step 2: Measure the speed** with the CPU slowed 4 times, at both widths. Expected: the first answer to a click in less than 100 ms, 50 frames each second or more, and no frame longer than 50 ms. If the landscape fails, take out only the landscape.
- [ ] **Step 3: Count server requests for each click** before and after this branch. Expected: the same number.
- [ ] **Step 4: Run** `npm run check:motion`, `npm test`, the typecheck and the build. Run the parts that do not depend on each other at the same time. Expected: all PASS, the 22 present motion checks included.
- [ ] **Step 5: Look at it** in light and dark at both widths. Record a short video of Work to a job and Back for the PR.
- [ ] **Step 6: Commit** `test(dashboard): browser checks for movement between pages`, then open the PR.

After it is live, Mikey clicks through it while signed in, on a laptop and on a real phone. Only that shows the feel and the true phone speed.

## What the build changed

- The fade of `lm-arrive` moved from CSS into `page-motion.ts`. There it can leave out the title, a sentence that the outline already showed, and rows that arrive by themselves.
- The title travels above the cards, and the card of a title that travels does not fade. Pictures of a stopped movement showed that the title was hidden or dim without this.
- A row whose title travels does not take its turn with the other rows.
- A title in a link that covers a whole card sits in its own element (`lm-marked`), so the link keeps its area and its underline.
- Inbox rows for reviews have no `data-title`, because their text can differ from the title of the job.
- The code adds no request, so the count of server requests was checked by reading and not measured.

## Not in this plan

- New, moved and finished items in an open page, and the "3 new" button. That is step 3.
- The lights and the 3 second show in the Brief. That is step 4. The landscape here only settles.
- The dashboard switch in PR 450. This branch does not touch it, and either can land first.
