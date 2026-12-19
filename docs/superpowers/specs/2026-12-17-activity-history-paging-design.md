# Activity history paging and hot-window caps

**Date:** 2026-12-17  
**Status:** Approved for planning (Approach A)  
**Space:** `madez` (fleet) and customer spaces via plan ladder  
**Owner lane:** Coding (`grok-local`) with Infra measurement support  

## Problem

Dashboard Activity, Inbox, Brief-linked log feeds, and related views feel capped at roughly two days of history. At current fleet write rates, operators lose useful context and fear hitting a hard ceiling within days.

Data is largely still in Redis. The pain is **read windows and index caps**, not silent deletion of every entry.

## Evidence (current code)

1. **Activity index cap** — `src/core/activity.mjs`  
   - `ACTIVITY_CAP = 5000`  
   - `trimActivity` uses `ZREMRANGEBYRANK` to keep only the newest N members of `lm:{space}:activity`.  
   - At high write volume this index can cover only a few days of cross-log “everything” history.

2. **Plan history floor** — `cloud/plans.json` + `src/http/limits.mjs` + `src/core/apply-limits.mjs`  
   - Free: `history_days: 7`  
   - Dev: 30, Pro: 90, Team/Scale: 365, Enterprise: `null` (unlimited)  
   - Managed reads apply `sinceMs = historyFloorMs()`. **Nothing is deleted**; upgrades reveal older entries again.  
   - Fleet / self-hosted typically run without `applyLimits`, so this floor may not apply to `madez`.

3. **View page sizes** — `src/http/view.mjs`  
   - `MAX_LOGS = 300` keys scanned in legacy `allEntries`  
   - Per-log reads often `limit: 100`  
   - Home “recent” slices are small (about 8–12) by design  

4. **Existing paging primitive** — `activityPage` already returns `rows`, `next_cursor`, and `oldest`. Activity can page; not every surface uses it yet.

## Goal (next 30 days)

Operators can walk back **about 30–90 days of hot history** in Activity, Inbox, and log feeds without loading the full corpus in one request. Older-than-hot cold archive is **out of scope** for this design (Approach B later).

Success looks like:

- Activity can page continuously past the old 5k cliff for at least ~90 days of madez volume (after CAP raise).  
- Inbox / channel / agent / job log UIs load older pages on demand (cursor or equivalent).  
- Brief stays short and actionable; “see more” opens a paged feed.  
- Customer Free plan still respects `history_days` visibility.  
- No single API response tries to return “all entries.”

## Non-goals

- Blob/S3/object cold archive and restore UI (Approach B).  
- Changing monthly `add` / `recall` quotas.  
- Deleting Redis log ZSETs for age.  
- Loading the entire history into browser memory or a single JSON payload.  
- Changing ACMI mirror policy.

## Approach (locked): A — raise caps + cursor / lazy load

### Architecture

```
append → per-log ZSET (durable) + activity ZSET (hot index, capped)
              │                         │
              │                         ├─ activityPage(limit, cursor)  → Activity UI
              │                         └─ trim to ACTIVITY_CAP (newest only)
              │
              └─ open/feed/view with limit + cursor/since  → Inbox, agent/job/channel logs
```

- **Durable store:** existing `lm:{space}:{ns}:{id}:log` sorted sets.  
- **Hot index:** `lm:{space}:activity` for cross-log Activity.  
- **Lazy load:** clients request the newest page, then older pages via `next_cursor` (or `before_ts`).  
- **Cache:** keep 1–2 newest pages in the client; optional short server TTL for page 0 only. Never cache “all history.”

### Cap sizing

Before shipping the number:

1. Measure madez writes/day into the activity index (unique rows / day over the last 7–14 days).  
2. Set `ACTIVITY_CAP = ceil(writes_per_day * 90 * 1.25)` (90-day target + 25% headroom), with a documented floor (e.g. not below 50_000).  
3. Record the measurement and chosen CAP in the PR description and a short comment next to `ACTIVITY_CAP`.

Trim remains newest-N. Time-based trim is not part of A.

### Surfaces

| Surface | Behavior |
|---------|----------|
| Activity | Always paged via `activityPage`; infinite scroll or “Load older.” Show `oldest` indexed ts when useful. |
| Inbox / coordination queue | Page open items; do not rely on a single unbounded scan. Prefer coord index keys already used for open items. |
| Agent / job / channel log | `limit` + cursor/`before_ts`; default page size ~50–100. |
| Brief / home | Stay compact. Links to paged Activity or entity log for depth. |
| Decisions | Keep registry-based pending list; history of decided asks via paged log, not one dump. |

### Customer plans

- Do not change Free `history_days: 7` in this design unless product explicitly asks.  
- Dev/Pro already map to 30/90 visibility; that matches the hot-window story for customers.  
- Fleet `madez`: keep unlimited history floor; Activity CAP is the main operational limit to raise.

### Caching rules

- Client: append-only page buffer; invalidate newest page on focus/poll.  
- Server (optional v1): cache only the uncursor’d newest Activity page for a few seconds.  
- No “download all entries” endpoint.

### Failure / empty index

- If `activityPage` returns `null` (empty index), keep today’s fallback to scan-based `allEntries` for a bounded first page, and show that older paging needs a rebuilt index.  
- Provide or document a one-shot **rebuild activity index** script/job for spaces that predate the index or after a CAP raise (backfill newest CAP rows from logs). Rebuild is required so raising CAP actually exposes older rows already in Redis logs.

### Testing

- Unit: `activityPage` paging does not skip/duplicate across cursors; trim keeps newest CAP.  
- Unit: `applyLimits` still floors Free at 7 days.  
- Integration: after CAP raise + rebuild, Activity can page beyond 5000.  
- UI: load-older appends without resetting scroll position of already loaded rows.

## Implementation sketch (for planning skill)

1. Measure madez activity write rate; choose CAP.  
2. Raise `ACTIVITY_CAP`; add rebuild/backfill path.  
3. Audit UI/API callers of Activity and log feeds; wire cursor end-to-end where missing.  
4. Tighten home/Brief copy so “2 days of data” is not implied by a tiny recent slice.  
5. Docs: operator note on hot window vs durable logs; plan ladder table already in `cloud/plans.json`.

## Follow-on (Approach B, not this spec)

When Redis cost or CAP headroom fails at 90 days: move older activity rows (and optionally cold log segments) to object storage; Activity “load older” fetches cold pages. Hot path stays Redis.

## Decisions

| Decision | Choice |
|----------|--------|
| Approach | A — raise caps + cursor/lazy load |
| Hot window target | ~30–90 days |
| Cold archive | Later (B) |
| Delete Redis logs by age | No |
| Free plan history | Unchanged (7 days visibility) |

## Open measurement (must close in plan task 1)

Exact `ACTIVITY_CAP` number is **not** frozen until write-rate measurement on `madez` is recorded in the implementing PR.
