# Activity history paging and hot-window caps Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Raise the Activity hot index so madez can page ~30–90 days of history, rebuild the index after the raise, and add cursor paging on agent/job/channel logs so Inbox-depth surfaces are not stuck on a fixed 100–200 entry window.

**Architecture:** Keep durable per-log Redis ZSETs. Raise `ACTIVITY_CAP` after measuring madez write rate. Backfill `lm:{space}:activity` to the new cap. Activity UI already pages via `what=log` + `next_cursor`; extend the same cursor pattern to `what=agent|job|channel` log reads. No cold archive.

**Tech Stack:** Node ESM, Redis ZSET (`ZREVRANGEBYSCORE`, `ZREMRANGEBYRANK`), existing `activityPage` / `parseCursor`, vanilla `public/app` Lit UI, `node:test`.

**Spec:** `docs/superpowers/specs/2026-12-17-activity-history-paging-design.md`

## Global Constraints

- Do not delete Redis log ZSETs by age.
- Do not change Free `history_days: 7` in `cloud/plans.json` unless a later product decision says so.
- Do not add Blob/S3 cold archive (Approach B).
- No single API response may return “all entries”; default page sizes stay ≤ 200 (Activity max already 500).
- `ACTIVITY_CAP` number is chosen only after Task 1 measurement is recorded in the PR body and a code comment.
- Co-Authored-By line for Coding commits: `grok-local`.

## Review Focus

- Empty activity index still falls back to bounded scan without hanging.
- Cursor on a millisecond boundary does not duplicate or skip entries (`activityPage` already documents this; tests must keep it).
- Rebuild after CAP raise actually exposes rows older than the previous 5k cliff.
- Free-plan `applyLimits` history floor still truncates managed reads at 7 days.
- Agent/job/channel “load older” does not reset already-loaded rows in the client.

## File map

| File | Responsibility |
|------|----------------|
| `src/core/activity.mjs` | `ACTIVITY_CAP`, trim, `activityPage`, new `rebuildActivityIndex` |
| `scripts/activity-rebuild.mjs` | CLI to rebuild one space’s activity index |
| `src/http/view.mjs` | Cursor paging for `agent` / `job` / `channel` logs |
| `public/app/views.js` / profile or job views | Wire “Show older” where entity logs lack it |
| `public/app/log-model.js` | Reuse `appendOlder` / `olderCursor` |
| `test/activity-index.test.mjs` | CAP trim + rebuild + paging |
| `test/activity-show-older.test.mjs` | Keep UI cursor contract |
| New: `test/entity-log-cursor.test.mjs` | Agent/job/channel log cursor API |

---

### Task 1: Measure madez write rate and set `ACTIVITY_CAP`

**Files:**
- Modify: `src/core/activity.mjs` (`ACTIVITY_CAP` export and comment)
- Test: `test/activity-index.test.mjs` (assert new constant is finite and ≥ previous default used in trim tests)

**Interfaces:**
- Consumes: Redis `ZCARD` / `ZRANGE` on `lm:madez:activity` (read-only measurement; script or one-off shell)
- Produces: `export const ACTIVITY_CAP = <N>` where `N = max(50000, ceil(writes_per_day * 90 * 1.25))`

- [ ] **Step 1: Measure**

Run against madez Redis (fleet credentials; never print secrets):

```bash
# Example shape — use the project’s approved redis runner / logmem-exec env
# Count activity members and oldest/newest scores; derive writes/day over available span.
```

Record in the PR: `writes_per_day`, `span_days`, `chosen_cap`.

- [ ] **Step 2: Write failing test that pins the floor**

In `test/activity-index.test.mjs`:

```js
test("ACTIVITY_CAP is at least 50000 after the hot-window raise", () => {
  assert.ok(Number.isSafeInteger(ACTIVITY_CAP));
  assert.ok(ACTIVITY_CAP >= 50000);
});
```

- [ ] **Step 3: Run test — expect FAIL** while CAP is still 5000

Run: `node --test test/activity-index.test.mjs`  
Expected: FAIL on ACTIVITY_CAP assertion

- [ ] **Step 4: Set `ACTIVITY_CAP` to the measured N (or 50000 if measurement unavailable in CI-only env)** and comment the formula

- [ ] **Step 5: Run tests — expect PASS**

- [ ] **Step 6: Commit**

```bash
git add src/core/activity.mjs test/activity-index.test.mjs
git commit -m "fix(activity): raise ACTIVITY_CAP for ~90-day hot window"
```

---

### Task 2: Rebuild activity index from durable logs

**Files:**
- Modify: `src/core/activity.mjs` — add `rebuildActivityIndex`
- Create: `scripts/activity-rebuild.mjs`
- Test: `test/activity-index.test.mjs`

**Interfaces:**
- Consumes: `activityRow` / `activityMember` / `activityKey` / `trimActivity` / store `list` + `readLog`
- Produces:

```js
export async function rebuildActivityIndex(redis, space, {
  cap = ACTIVITY_CAP,
  readLog, // (ns, id) => Promise<entry[]>
  list,    // (ns) => Promise<string[]>
} = {}) // returns { indexed: number, trimmed: number }
```

Algorithm: scan agent/job/channel ids, collect newest entries across logs until enough unique activity members exist, ZADD them, then `trimActivity(redis, space, cap)`. Prefer newest-first so the hot window is filled correctly.

- [ ] **Step 1: Failing test**

```js
test("rebuildActivityIndex repopulates after trim below durable logs", async () => {
  // append > oldCap unique entries across logs, trim to 3, rebuild with cap 10
  // expect activityPage limit 10 to return 10 rows including ones older than the trim cliff
});
```

- [ ] **Step 2: Run — expect FAIL** (function missing)

- [ ] **Step 3: Implement `rebuildActivityIndex` and CLI `scripts/activity-rebuild.mjs --space=madez`**

CLI: dry-run flag prints counts; live run rebuilds. No secrets in logs.

- [ ] **Step 4: Run `node --test test/activity-index.test.mjs` — expect PASS**

- [ ] **Step 5: Commit**

```bash
git add src/core/activity.mjs scripts/activity-rebuild.mjs test/activity-index.test.mjs
git commit -m "feat(activity): rebuild hot index from durable logs"
```

---

### Task 3: Cursor paging for agent, job, and channel logs

**Files:**
- Modify: `src/http/view.mjs` (`what === "agent" | "job" | "channel"`)
- Create: `test/entity-log-cursor.test.mjs`
- Modify: entity UI that shows fixed logs (agent profile activity tab, job page, channel panel) to call load-older using `appendOlder` / `olderCursor` from `public/app/log-model.js`

**Interfaces:**
- Consumes: `store.readLog(ns, id, { reverse: true, limit, untilMs })` — confirm `untilMs` / `before` exists; if only `untilMs` inclusive, page with `untilMs: cursor` exclusive by using `cursor` as max score already used by activity (`ts - 1` pattern)
- Produces: JSON `{ log, next_cursor }` (or keep `log` and add `next_cursor`) where `next_cursor` is string ms or null

Default page size: **100** for job/channel, **200** for agent (match today’s first-page sizes). Max clamp: **500**.

- [ ] **Step 1: Failing API tests**

```js
test("agent log returns next_cursor when more entries exist", async () => { /* seed 150; first page 100; next_cursor set; second page no overlap */ });
test("job log pages with cursor without duplicates", async () => { /* ... */ });
test("channel log pages with cursor without duplicates", async () => { /* ... */ });
test("bad cursor is rejected", async () => { /* expect bad_cursor */ });
```

- [ ] **Step 2: Run — expect FAIL**

- [ ] **Step 3: Implement paging in `buildView` for agent/job/channel**

Keep existing fields (`who`, `now`, handoffs, etc.) on page 0; older pages may return `{ log, next_cursor }` only when `params.cursor` is set (document in a one-line comment).

- [ ] **Step 4: Wire UI “Show older” on agent activity tab, job log, and channel log** using the same pattern as `showOlder` in `public/app/views.js`.

- [ ] **Step 5: Run `node --test test/entity-log-cursor.test.mjs test/activity-show-older.test.mjs` — expect PASS**

- [ ] **Step 6: Commit**

```bash
git add src/http/view.mjs public/app test/entity-log-cursor.test.mjs
git commit -m "feat(view): cursor page agent job and channel logs"
```

---

### Task 4: Operator copy + Brief depth link

**Files:**
- Modify: `public/app/views.js` Activity foot copy when `coverage.end` / oldest indexed
- Modify: Brief/home empty or recent panel to link `#/activity` for depth (no Brief expansion)

**Interfaces:**
- Consumes: existing `live.logIndexed`, `d.coverage`
- Produces: copy that says the hot index window can be paged; Recall remains for keyword search

- [ ] **Step 1: Adjust Activity foot status** so end-of-index does not imply “use Recall only” when `Show older` can still walk the raised CAP; keep Recall for keyword search.

- [ ] **Step 2: Manual check** — Activity Show older still works; foot text matches raised CAP story.

- [ ] **Step 3: Commit**

```bash
git add public/app/views.js
git commit -m "fix(ui): clarify Activity hot-window paging copy"
```

---

### Task 5: Verify Free history floor unchanged + full suite slice

**Files:**
- Test: existing limits/apply-limits tests (run; add only if missing)

- [ ] **Step 1: Run** `node --test test/activity-index.test.mjs test/activity-show-older.test.mjs test/entity-log-cursor.test.mjs` plus any `*limits*` / `apply-limits` tests that cover `history_days`

Expected: PASS; Free still floors at 7 days.

- [ ] **Step 2: Document in PR** how to run `node scripts/activity-rebuild.mjs --space=madez` once on production Redis after merge.

- [ ] **Step 3: Final commit if any doc-only follow-ups**

---

## Spec coverage check

| Spec requirement | Task |
|------------------|------|
| Measure then set ACTIVITY_CAP | Task 1 |
| Rebuild index after CAP raise | Task 2 |
| Cursor/lazy Activity (already present) + entity logs | Task 3 |
| Brief stays short; depth via Activity | Task 4 |
| Free history_days unchanged | Task 5 / Global Constraints |
| No cold archive / no log deletion | Global Constraints |

## Execution note

After merge of the code PR, an operator with Redis access must run the rebuild script once on `madez` so older durable rows fill the new CAP. Raising CAP alone does not resurrect rows already trimmed from the index.
