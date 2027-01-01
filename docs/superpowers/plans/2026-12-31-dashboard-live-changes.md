# Live Changes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A person sees what changed while a page is open, and a live update never moves the thing that they read or are about to click.

**Architecture:** The live loop and the server stay as they are. Each list tells one shared part which rows it has. That part compares the rows before and after an update. It decides which new rows wait, which rows leave, and what moves. One small file does the movement with the Web Animations API, as in step 2.

**Tech Stack:** Next.js 16.5.3, React 19.3.1, Web Animations API, `node --test`, Playwright in `npm run check:motion`. No new dependency.

**Spec:** `docs/superpowers/specs/2026-12-31-dashboard-lively-motion-design.md`, step 3 ("Live changes"), sections 4 and 6.

## Measured before this plan (sample data, Chrome, 2026-12-31)

| Question | Result | What the plan does |
|---|---|---|
| Does the version number tell how many items are new? | No. One new job raises it by 3 | The lists count their own new rows |
| Do rows keep their element in a refresh? | Yes on Work (board and list) and Activity. No on the Brief: one new entry replaces all 6 "Recent" rows, because the row key contains the position | Task 1 corrects the key |
| Does an update push the page when a person has scrolled down? | Not in Chrome, which corrects it. With that correction off, the text moves by 74 px on Activity and 225 px on Work | Task 3 corrects it in our code |
| Does our correction fight with the one in Chrome? | No. Both together end within 1 px | Task 3 uses one method for all browsers |
| What does a list of 300 rows cost with the CPU slowed 4 times? | 4 ms to measure. The slowest frame is 18 ms | No limit on the list size |

No test ran in Safari or Firefox, on a phone, or on a signed-in space.

## Rulings

The spec leaves these points open. Each line is our decision.

1. **Only rows wait, not the data.** Counts, times and text in the open rows stay current. To stop the refresh would also leave an answered decision on screen.
2. **"Is about to click" means:** the pointer, a finger or the keyboard was used in that list in the last 2 seconds. Then that list keeps its rows and their order. A row that is gone stays in place, pale and without clicks. The list catches up 2 seconds after the last use.
3. **"Has scrolled down" means** more than 200 px. "Types" means that the focus is in a text field.
4. **The button goes away by itself** when the person is back at the top, closes the dialog or leaves the field, and 1 second passes. The new rows then slide in.
5. **What the person does themself never waits.** Their new comment shows at once, also when they have scrolled down.
6. **A filter, a search, "Show all" and "Load older" move nothing.** They are not live changes.
7. **The Work board keeps its present movement.** It already moves cards with its own library. It gets the waiting rule and the tint.

## Global Constraints

- "A new item slides into its place with a tint that fades in 2 seconds."
- "An item that is done leaves, and the list closes the gap."
- "A changed count ticks to the new number."
- "If more than 5 items change in one update, the list shows them together with one fade."
- "While a person types, has a dialog open or has scrolled down, new items wait behind a button such as "3 new". It shows them on click."
- "A live update moves the thing that a person reads, edits or is about to click" must not happen.
- "One movement takes 420 ms at most." "Exits are faster than entries." The tint is a colour, not a movement.
- "Bounce is for things that arrive. Text, tables and forms do not bounce."
- With reduced motion on, nothing moves and no tint fades. The waiting rule still works. A hidden tab moves nothing.
- The focus, the scroll position, typed text and open panels stay, as today.
- No new server request, and no change to the live loop's timing.
- No raw hex colours in `apps/dashboard`.

## Review Focus

1. The row that has the focus is finished by another person. It stays until the focus moves. Test in Task 2 and Task 7.
2. A second update arrives while rows still wait or leave. The number on the button is right, and no row shows twice. Test in Task 2.
3. A row that waits is finished before the person looks. It never shows, and the number goes down. Test in Task 2.
4. The person saves something while rows from others wait. Their own change shows at once. Test in Task 2 and Task 7.
5. A list of fixed length, such as "Recent", pushes out its oldest row for a new one that waits. The list does not get shorter. Test in Task 2.

## Files

`S` stands for `apps/dashboard/app/(workspace)/space/[space]`. `U` stands for `apps/dashboard/components/ui`.

| File | Work |
|---|---|
| `apps/dashboard/lib/live-list-model.mjs` (new) | Pure rules: what is new, what waits, what leaves, what moves together |
| `U/live-list.tsx` (new) | `LiveHold`, `useLiveRows` and `LiveList` |
| `U/live-motion.ts` (new) | Moves rows, and keeps the scroll place. The only file that animates a live change |
| `U/count.tsx` (new) | A number that ticks |
| `S/components/new-items.tsx` (new) | The "3 new" button |
| `S/components/use-refresh.ts`, `live-refresh.tsx`, `use-space-action.ts` | Say who started a refresh: the live loop or the person |
| `S/layout.tsx`, `apps/dashboard/app/horizon.css` | Place of the provider and the button, and the tint |
| `apps/dashboard/lib/today-model.mjs` | Row keys without the position |
| The views in Task 5 | Use `LiveList`, `useLiveRows` and `Count` |
| `test/dashboard-live-list.test.mjs` (new), `scripts/check-dashboard-motion.mjs` | Tests and browser checks |

---

### Task 1: Row keys that stay

**Files:** Modify `apps/dashboard/lib/today-model.mjs:70`. Test: the present test of `recentRows` in `test/`.

**Interfaces:** Produces `recentRows(view, limit)` with keys that do not depend on the position.

- [ ] **Step 1: Write the failing test**

```js
test("a new entry does not rename the rows below it", () => {
  const a = { trail: "t1", ts: 1, kind: "done" }, b = { trail: "t2", ts: 2, kind: "done" };
  const key = (rows, ts) => recentRows({ recent: rows }).find((r) => r.ts === ts).key;
  assert.equal(key([a], 1), key([b, a], 1));
});
test("two entries with the same trail and time have different keys", () => {
  const e = { trail: "t1", ts: 1, kind: "done" };
  const keys = recentRows({ recent: [e, { ...e }] }).map((r) => r.key);
  assert.equal(new Set(keys).size, 2);
});
```

- [ ] **Step 2:** Run the test file. Expected: the first test fails, the second passes.
- [ ] **Step 3:** Make the key from trail, time, kind and place. Add a number only to the second and later copies of the same key, counted from the oldest row.
- [ ] **Step 4:** Run the test file. Expected: PASS.
- [ ] **Step 5:** Commit: `fix(dashboard): a new entry no longer replaces every Recent row`.

### Task 2: The rules

**Files:** Create `apps/dashboard/lib/live-list-model.mjs`. Test: `test/dashboard-live-list.test.mjs`.

**Interfaces:** Produces:

```ts
TOGETHER_OVER = 5; AIM_MS = 2000; CALM_MS = 1000; SCROLLED_PX = 200;
ENTER_MS = 320; EXIT_MS = 140; CLOSE_MS = 240; TINT_MS = 2000;
type State = { ids: string[]; at: number; view: string; order: string[]; waiting: string[]; gone: string[] };
type By = 'live' | 'person';
type Hold = { reading: boolean; aiming: boolean; focused: string | null };
first(ids, at, view): State                                      // everything shows, nothing moves
next(state, { ids, at, view, capped }, by: By, hold: Hold): { state: State; added: string[]; left: string[]; mode: 'none' | 'rows' | 'together' }
release(state): { state: State; added: string[]; left: string[]; mode: 'none' | 'rows' | 'together' }
newLabel(n): string                                              // "1 new", "3 new", "99+ new"
```

`order` is what the list draws. `waiting` holds new rows that do not show yet. `gone` holds rows that the server dropped and that still show. `at` is the server time of the data: the same `at` means that the person changed the list on this screen.

- [ ] **Step 1: Write the failing tests.** Use `f = first(["a","b"], 1, "")` and a calm hold, unless the line says another one.

| Test name | Input | Result |
|---|---|---|
| a new row shows in its place | live, `["n","a","b"]`, at 2 | order `n a b`, added `n`, mode `rows` |
| a finished row leaves | live, `["b"]`, at 2 | order `b`, left `a` |
| more than 5 changes show together | live, 6 new rows | mode `together` |
| exactly 5 changes move one by one | live, 4 new and 1 finished | mode `rows` |
| a filter moves nothing | other `view` | order = ids, mode `none` |
| "Load older" moves nothing | person, the same `at`, 50 more rows | order = ids, mode `none` |
| the person's own removal leaves with a movement | person, the same `at`, `["b"]` | left `a`, mode `rows` |
| new rows wait while the person reads | `reading`, `["n","a","b"]` | order `a b`, waiting `n` |
| a finished row leaves while the person reads | `reading`, `["b"]` | order `b`, left `a` |
| nothing moves under the pointer | `aiming`, `["n","b","a"]` | order `a b`, waiting `n` |
| a finished row stays under the pointer | `aiming`, `["b"]` | order `a b`, gone `a` |
| the focused row stays | `focused: "a"`, `["b"]` | order `a b`, gone `a` |
| a waiting row that is finished never shows | wait for `n`, then `["a","b"]` | waiting is empty |
| a second update adds to the number | wait for `n`, then `["m","n","a","b"]` | waiting `m n` |
| the person's own change never waits | `reading`, person, at 2, `["n","a","b"]` | order `n a b` |
| a list of fixed length stays full | `capped`, `reading`, `["n","a"]` | order `a b`, waiting `n`, gone `b` |
| release shows all in the order of the server | after the two lines above | order = ids, waiting and gone are empty |

Add: `newLabel(1) === "1 new"`, `newLabel(120) === "99+ new"`, `EXIT_MS < ENTER_MS`, and `EXIT_MS + CLOSE_MS <= 420`.

- [ ] **Step 2:** Run `node --test test/dashboard-live-list.test.mjs`. Expected: FAIL, the module does not exist.
- [ ] **Step 3:** Write the module. No React, no DOM and no clock. `release` is `next` with the newest ids and a calm hold.
- [ ] **Step 4:** Run the test. Expected: PASS.
- [ ] **Step 5:** Commit: `feat(dashboard): rules for live changes in a list`.

### Task 3: The list, and its movement

**Files:** Create `U/live-list.tsx`, `U/live-motion.ts`. Modify `U/index.ts`, `horizon.css`, `S/components/use-refresh.ts`, `live-refresh.tsx`, `use-space-action.ts`, `S/layout.tsx`. Test: `test/dashboard-live-list.test.mjs`.

**Interfaces:**
- Consumes: Task 2. `canMove` and `curve` move from `S/components/page-motion.ts` to `U/live-motion.ts`, and both files use them.
- Produces:

```ts
<LiveHold>                                   // provider, around the page in S/layout.tsx
useLiveHold(): { waiting: number; showAll(): void; started(by: By): void }
useLiveRows(ids, { at, view?, capped? }): { order: string[]; gone: Set<string>; added: Set<string>; mode }
<LiveList as="ul|ol|tbody" ids at view? capped? className ...>{rows}</LiveList>   // rows[i] belongs to ids[i]
useRefresh(): (by?: By) => void              // the default is 'person'
```

- [ ] **Step 1: Write the failing tests** (source checks, as in the step 2 test file): only `live-motion.ts` calls `.animate(` for a live change. It tests `canMove()` first. It contains no `pointer-events` and no `.finished`. `live-refresh.tsx` calls `refresh('live')`, and `use-space-action.ts` does not.
- [ ] **Step 2:** Run the test. Expected: FAIL.
- [ ] **Step 3: Write `LiveHold`.** It listens passively for focus, scroll, pointer, touch and keys, and keeps the values in a ref, so a scroll renders nothing. `reading` is: the focus is in an editable element, `dialog[open], [aria-modal="true"]` exists, or `scrollY > SCROLLED_PX`. `aiming` is kept for each list. After `CALM_MS` with no `reading`, it releases all lists.
- [ ] **Step 4: Write `useLiveRows` and `LiveList`.** `LiveList` keeps the last element of each row, because a `gone` row no longer comes from the server. A row that leaves gets `inert` and fades for `EXIT_MS`. Then React removes it and the others close the gap in `CLOSE_MS`.
- [ ] **Step 5: Write the movement.** A class component reads the place of each row in `getSnapshotBeforeUpdate` and moves the rows in `componentDidUpdate`. Only rows in view move. New rows use `--ease-spring` if they are cards, and `--ease-standard` if they are text or table rows.
- [ ] **Step 6: Keep the scroll place.** Before an update, note the first 5 visible rows or headings in `[data-page]`. After it, take the first one that is still there and scroll by the distance that it moved. Do this only if `scrollY > 0`. A second list in the same update finds a distance of 0.
- [ ] **Step 7: Add the tint.** `.lm-new` runs one CSS animation from `var(--brand-subtle)` to transparent in 2 s. It stops under reduced motion.
- [ ] **Step 8:** Run the test, `npm test` and the typecheck. Expected: PASS.
- [ ] **Step 9:** Commit: `feat(dashboard): a shared list that shows live changes`.

### Task 4: The "3 new" button and the count

**Files:** Create `S/components/new-items.tsx`, `U/count.tsx`. Modify `S/layout.tsx`, `U/stat-tile.tsx`, `horizon.css`. Test: `test/dashboard-live-list.test.mjs`.

**Interfaces:** Consumes `useLiveHold()` and `newLabel`. Produces `<NewItems />` and `<Count value={number | string} />`.

- [ ] **Step 1: Write the failing tests:** `Count` renders its value as plain text on the server. `StatTile` uses `Count`. `NewItems` renders a real `button`, and nothing for 0.
- [ ] **Step 2:** Run the test. Expected: FAIL.
- [ ] **Step 3: Write `NewItems`.** It sits at the top centre of the content, below the phone header, and is at least 44 px high. It covers no text field. A dialog covers it. A click calls `showAll()`, scrolls to the first new row and gives it the focus. A `role="status"` line says "3 new items" at most once each 10 seconds.
- [ ] **Step 4: Write `Count`.** When the value changes, the new number slides in from below if it went up and from above if it went down, in 200 ms. The width does not jump: use `tabular-nums`. The first render does not move.
- [ ] **Step 5:** Run the test and the typecheck. Expected: PASS.
- [ ] **Step 6:** Commit: `feat(dashboard): a button for new items, and counts that tick`.

### Task 5: Use it on each page

**Files:** Modify the files in the table. Test: `test/dashboard-live-list.test.mjs`.

| Page | Lists | `view` | Fixed length |
|---|---|---|---|
| Brief `S/today/page.tsx` | Needs your attention, Agents, Recent, Waiting on your team | | Agents, Recent, Waiting |
| Inbox `inbox-view.tsx`, `U/decision-approval-card.tsx` | Decisions, tasks, reviews, handoffs, accepted | the filters and the page | |
| Work `work-view.tsx`, `U/kanban-board.tsx` | The list, and the board with `useLiveRows` | the filters | |
| Activity `activity-view.tsx`, `U/activity-timeline.tsx` | One `useLiveRows` for all days, and the compact list | the group and the agent | yes |
| Plans, plan detail | Plans, jobs, milestones | the status and the search | |
| Agents, agent detail | Cards, table, handoffs, shifts, log | the filter and the search | the log |
| Decisions, job detail | Answered, open decisions, tasks, log | the filters | the log |
| `comments-section.tsx` | Comments | | yes |

- [ ] **Step 1: Write the failing test.** Each file in the table contains `LiveList` or `useLiveRows`, and each of them passes `at=`. Settings, Chat, Recall and the walkthrough pages do not use them.
- [ ] **Step 2:** Run the test. Expected: FAIL.
- [ ] **Step 3: Change the lists.** `ids` are the present React keys. `at` is the present `now` prop. Leave the markup and the classes of the rows alone.
- [ ] **Step 4: Board.** New cards wait and get the tint. While the person aims at the board, it keeps the columns of the last update. A drag or the person's own move ends that at once.
- [ ] **Step 5: Counts.** Use `Count` beside section titles, in column heads, in day heads and in filter choices.
- [ ] **Step 6: Inbox keys.** `j` and `k` skip rows with `inert`.
- [ ] **Step 7:** Run `npm test` and the typecheck. Expected: PASS.
- [ ] **Step 8:** Commit: `feat(dashboard): every list shows live changes`.

### Task 6: Writes in the browser check

**Files:** Modify `scripts/check-dashboard-motion.mjs`.

The sample copy cannot save today. Its action route needs the customer store, and its demo person has no `revalidate()`.

- [ ] **Step 1:** In the copy only, let the action route use the sample store, and give the demo person `revalidate: async () => {}`.
- [ ] **Step 2:** Add `write(op, fields)`. It sends the action from a second page with the header `X-LogMem-Intent: work`, because the route refuses a request without a browser origin. It fails if the answer is not 200.
- [ ] **Step 3:** Run the checks with writes after all present checks. A present check says that nothing moves during a live update, and a write would break it.
- [ ] **Step 4:** Run `npm run check:motion`. Expected: all present checks pass.
- [ ] **Step 5:** Commit: `test(dashboard): the motion check can save sample data`.

### Task 7: Browser checks

**Files:** Modify `scripts/check-dashboard-motion.mjs`. Each check must fail once with its feature off.

- [ ] **Step 1: Add the checks** at 1440 px and 390 px:
  1. Another person adds a job. On the Work list it slides in with a tint, the other rows keep their elements, and nothing is moved after 500 ms.
  2. The same on the Brief: 5 of the 6 "Recent" rows keep their elements.
  3. Another person finishes a job. Its row leaves, and the list closes the gap in 420 ms.
  4. Six jobs arrive in one update. The list fades once and no row moves.
  5. A person has scrolled down on Activity and on Work, with the correction of Chrome on and off. The line that they read moves by 1 px at most, and the button says "1 new". A click shows the row, in view and with the focus.
  6. A person types in the search field and a person has a dialog open. The text, the cursor and the dialog stay, and the button shows.
  7. The pointer moves over a row while a new job arrives. The row under the pointer is the same for 2 seconds, and a click opens it. Then the new row shows.
  8. A person has scrolled down and adds a comment. It shows at once.
  9. A tile count changes and shows the new number.
  10. With reduced motion, the rows change and nothing moves. The button still works.
  11. With the CPU slowed 4 times, an update on Activity has no frame over 50 ms from our code.
- [ ] **Step 2:** Run `npm run check:motion`. Expected: all pass, in about 90 seconds.
- [ ] **Step 3:** Run `npm test`, the typecheck and the production build. Expected: PASS.
- [ ] **Step 4:** Commit: `test(dashboard): check live changes in a browser`.

## Limits

- When the last row of a list leaves, the empty message takes its place at once, without a movement.
- A change outside a list, such as a banner, can still move the text in a browser without its own scroll correction.
- A real phone, Safari, Firefox and a signed-in space need a test by a person after the deploy.

## Rollback

Revert the PR. It changes no data, no setting and no address.
