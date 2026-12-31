# Instant Pages Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Each click in the dashboard shows a visible answer in less than 100 ms, with no more server work.

**Architecture:** A client provider in the space layout sees each client navigation as it starts. It holds the address that the person goes to. The menu marks that address at once, and the content area shows an outline of that page until the real page is ready. The outline code is in the browser before the click, so it needs no request. The old page stays mounted and hidden, so a cancelled navigation gives it back.

**Tech Stack:** Next.js 16.5.3 (App Router), React 19.3.1, Tailwind 4, `node --test`. No new dependency.

**Spec:** `docs/superpowers/specs/2026-12-31-dashboard-lively-motion-design.md`, step 1 ("Instant pages"). Steps 2, 3 and 4 each get their own plan after this one is live, because each builds on what this one leaves.

## Global Constraints

- "Each click shows a visible answer in less than 100 ms, on every page."
- "A filter, a search or a tab inside a page keeps the current list and dims it. It does not show an outline."
- "If a page needs more than 8 seconds, the outline adds the line \"Still loading\"."
- "The screen says that a decision is saved" only after the server confirms it.
- "A live refresh shows no outline and does not move the scroll position, the focus or typed text."
- No `loading.tsx` under the space folder. `test/dashboard-live-refresh.test.mjs` checks this and stays as it is.
- No raw hex colours in `apps/dashboard`. Use the tokens and `--duration-fast`, `--duration-base`, `--ease-standard`.
- With reduced motion on, nothing moves or fades.
- Text on screen follows `docs/spec/WRITING.md`: short sentences, no dashes, no semicolons.
- Read the Next.js guide in `apps/dashboard/node_modules/next/dist/docs/` before you use one of its APIs.

## Already done, so not in this plan

- Saves show "Saving…" and block a second press in `ActionDialog`, `DecisionApprovalTray`, tasks, keys and settings.
- A card move shows at once and goes back when the save fails (`move-job.tsx`).
- An unknown result has its own message (`actions-model.mjs`). Task 4 only locks these with a test.

## Review Focus

1. The person clicks a second link while the first page loads. The outline and the menu show the second page, and the first page never flashes. Test in Task 1 and Task 5.
2. The person presses Back while a page loads. The old page returns with its scroll position and its typed text. Test in Task 5.
3. A click opens a new tab (Cmd, Ctrl, Shift, middle button) or downloads. This tab does not change. Test in Task 1 and Task 5.
4. The sign-in token expired, so the server sends the person to another address. The outline goes away when that page shows. Test in Task 5.
5. The new page fails or never answers. The person sees the present error page, or "Still loading" with a "Reload" button. The person is never stuck. Test in Task 5.

## Files

`S` stands for `apps/dashboard/app/(workspace)/space/[space]`.

| File | Work |
|---|---|
| `apps/dashboard/lib/page-outline.mjs` (new) | Pure rules: which page an address is, and what a click means |
| `S/components/page-change.tsx` (new) | The provider, the click listener and the content area |
| `apps/dashboard/components/ui/page-outline.tsx` (new) | The outlines |
| `S/components/nav-pill.tsx` (new) | The highlight that slides |
| `S/layout.tsx`, `S/components/nav-rail.tsx`, `S/components/page-fallback.tsx`, `S/components/quick-search.tsx` | Use the new parts |
| `apps/dashboard/app/horizon.css` | Press states and the arrival fade |
| `test/dashboard-page-change.test.mjs` (new) | Tests for the rules and the wiring |

---

### Task 1: The rules

**Files:**
- Create: `apps/dashboard/lib/page-outline.mjs`
- Test: `test/dashboard-page-change.test.mjs`

**Interfaces:**
- Consumes: `PAGE_PATTERNS`, `pagePattern(path)` from `apps/dashboard/lib/analytics-path.mjs`.
- Produces:
  - `outlineOf(path: string): { kind: 'brief'|'tiles'|'list'|'record'|'chat'|'form', title: string } | null`
  - `changeOf(from: string, to: string): 'page' | 'same-page' | null`. Both are `pathname + search`.
  - `OUTLINE_SLOW_MS = 8000`

- [ ] **Step 1: Write the failing tests**

```js
import test from "node:test";
import assert from "node:assert/strict";
import { changeOf, outlineOf, OUTLINE_SLOW_MS } from "../apps/dashboard/lib/page-outline.mjs";
import { PAGE_PATTERNS } from "../apps/dashboard/lib/analytics-path.mjs";

const fill = (p) => p.replace("[space]", "acme").replace(/\[[^\]]+\]/g, "x1");

test("each space page has an outline, except the full screen walkthrough", () => {
  for (const p of PAGE_PATTERNS.filter((x) => x.startsWith("/space/[space]/"))) {
    if (p.endsWith("/walk")) assert.equal(outlineOf(fill(p)), null, p);
    else assert.ok(outlineOf(fill(p))?.kind, p);
  }
});

test("the outline has the title of the real page", () => {
  const title = (page) => outlineOf(`/space/acme/${page}`).title;
  assert.deepEqual(
    ["inbox", "activity", "work", "agents", "plans", "knowledge", "schedule", "health", "access", "settings", "decisions", "recall"].map(title),
    ["Inbox", "Activity", "Work", "Agents", "Plans", "Knowledge", "Schedule", "Health", "Agent access", "Space settings", "Decisions", "Recall"],
  );
  assert.deepEqual(outlineOf("/space/acme/today"), { kind: "brief", title: "" });
  assert.deepEqual(outlineOf("/space/acme/work/fix-login"), { kind: "record", title: "" });
});

test("pages outside a space have no outline", () => {
  for (const p of ["/", "/select-space", "/space/denied", "/sign-in", "/space/acme/nothing-here"]) assert.equal(outlineOf(p), null, p);
});

test("a click is a page change, a change in the page, or nothing", () => {
  assert.equal(changeOf("/space/a/work", "/space/a/inbox"), "page");
  assert.equal(changeOf("/space/a/work", "/space/b/work"), "page");
  assert.equal(changeOf("/space/a/activity", "/space/a/activity?by=atlas"), "same-page");
  assert.equal(changeOf("/space/a/work", "/space/a/work"), null);
  assert.equal(OUTLINE_SLOW_MS, 8000);
});
```

- [ ] **Step 2: Run** `node --test test/dashboard-page-change.test.mjs`. Expected: FAIL, module not found.
- [ ] **Step 3: Write `page-outline.mjs`.** Use one table from page pattern to `{ kind, title }`, and look it up with `pagePattern`. Kinds: `today` is `brief`. `agents`, `health`, `plans`, `knowledge` are `tiles`. `inbox`, `activity`, `work`, `decisions`, `recall`, `schedule` are `list`. `access`, `settings` and the two writer pages are `form`. `chat` is `chat`. Each page with an id is `record` with an empty title, because the title is not known yet.
- [ ] **Step 4: Run the test again.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(dashboard): rules for page outlines`.

### Task 2: The outline shows on click

**Files:**
- Create: `S/components/page-change.tsx`, `apps/dashboard/components/ui/page-outline.tsx`
- Modify: `S/layout.tsx`, `S/components/page-fallback.tsx`, `S/components/quick-search.tsx`, `apps/dashboard/components/ui/index.ts`, `apps/dashboard/app/horizon.css`
- Test: `test/dashboard-page-change.test.mjs`

**Interfaces:**
- Consumes: Task 1.
- Produces:
  - `PageChange({ children })`: the provider. It draws the outer `div` of the layout.
  - `PageStage({ children })`: the content area with the outline.
  - `usePageChange(): { path: string; going: boolean; start(href: string): void }`. `path` is the pathname that the person goes to, or the current one.
  - `PageOutline({ kind, title, slow }: { kind, title: string, slow?: boolean })`

Rules for `PageChange`:

- State: `{ from, to } | null`. `from` and `to` are `pathname + search`. The change is active only while `from` equals the current address. So it ends by itself when any other page shows, also after a redirect.
- One `onClick` on the outer `div`, in the bubble phase. It acts only if `event.defaultPrevented` is true and the target is in an `a[href]` of the same origin. `Link` prevents the default only for a navigation in this tab, so a new tab or a download never starts a change.
- A control that prevents the default of a link for another reason gets `data-no-outline`. The listener ignores it.
- `start(href)` does the same for `router.push`. `quick-search.tsx` calls it before its push.
- `popstate` sets the state to null.

Rules for `PageStage`:

- `changeOf` gives `page` and `outlineOf(to)` gives an outline: hide the old page with `hidden`, show the outline, and scroll to the top. Keep the old scroll position. If the change ends with no new page, put it back.
- `same-page`, or a page with no outline: keep the old page with `aria-busy="true"` and opacity 0.6.
- If the focus was in the hidden page, move it to the outline (`tabIndex={-1}`, `preventScroll`). If the change is cancelled, move it back.
- After `OUTLINE_SLOW_MS`, the outline shows "Still loading." and a "Reload" button that loads the target address in full.
- When the new page replaces an outline, fade the content from opacity 0.35 to 1 in `--duration-base`. Do not add a `key`, because a live refresh must not mount the page again.

Rules for `PageOutline`:

- It uses the same parts as the real page: `lm-band`, `lm-stat-grid`, `lm-bar`, `lm-soft` and `lm-skeleton`. A known title shows as real text in `lm-band-title`.
- `record` uses `data-kind="record"`. `brief` is the present tall skeleton.
- It has `role="status"` with the text "Loading Inbox", or "Loading" with no title. The shapes are `aria-hidden`.
- `PageFallback` uses it too, so a first load and a click look the same. Delete `PageSkeleton` when nothing uses it.

- [ ] **Step 1: Write the failing tests** (they read source files, as the other dashboard tests do)

```js
const S = "apps/dashboard/app/(workspace)/space/[space]";
const read = (p) => readFileSync(join(import.meta.dirname, "..", p), "utf8");

test("the space layout holds the page change parts, and the loading boundary stays", () => {
  const src = read(`${S}/layout.tsx`);
  assert.match(src, /<PageChange>[\s\S]*<NavRail[\s\S]*<PageStage>[\s\S]*<Suspense fallback=\{<PageFallback \/>\}>\{children\}<\/Suspense>[\s\S]*<\/PageStage>/);
});

test("only a navigation in this tab starts a change", () => {
  const src = read(`${S}/components/page-change.tsx`);
  assert.match(src, /defaultPrevented/);
  assert.match(src, /data-no-outline/);
  assert.match(src, /popstate/);
});

test("the live refresh does not touch the page change", () => {
  assert.doesNotMatch(read(`${S}/components/live-refresh.tsx`), /page-change|usePageChange/);
});
```

- [ ] **Step 2: Run the test.** Expected: 3 FAIL.
- [ ] **Step 3: Write `page-outline.tsx`,** then `page-change.tsx`, then change the layout, the fallback and the search. Update the comment in `layout.tsx` to say what now happens on a click.
- [ ] **Step 4: Find each control that prevents a link's default:** `grep -rn "preventDefault" S/components apps/dashboard/components`. Add `data-no-outline` where it stops a navigation.
- [ ] **Step 5: Run** `node --test test/dashboard-*.test.mjs` and, in `apps/dashboard`, `npx tsc --noEmit && npx next build`. Expected: all PASS.
- [ ] **Step 6: Commit** `feat(dashboard): show the next page's outline on click`.

### Task 3: The menu answers at once

**Files:**
- Create: `S/components/nav-pill.tsx`
- Modify: `S/components/nav-rail.tsx`, `apps/dashboard/app/horizon.css`
- Test: `test/dashboard-page-change.test.mjs`

**Interfaces:**
- Consumes: `usePageChange()` from Task 2.
- Produces: `NavPill({ active }: { active: string })`. It sits first in a `relative` container and measures the `[aria-current="page"]` link in it.

- [ ] **Step 1: Write the failing test**

```js
test("the menu marks the page that the person goes to", () => {
  const src = read(`${S}/components/nav-rail.tsx`);
  assert.match(src, /const \{ path: pathname \} = usePageChange\(\)/);
  assert.doesNotMatch(src, /usePathname/);
  assert.equal((src.match(/<NavPill /g) || []).length, 2); // the rail and the phone bar
});
```

- [ ] **Step 2: Run it.** Expected: FAIL.
- [ ] **Step 3: Write `nav-pill.tsx`.** It moves with `transform` and `width`/`height` over `--duration-base`. It makes no movement on the first paint, on a resize or with reduced motion. The colour of the active link moves from the link to the pill. The text colour stays on the link.
- [ ] **Step 4: Use `usePageChange` in `nav-rail.tsx`.** The menus now close on click, because `path` changes at once. Keep `LinkPending` only on links with no outline: "New space", "All spaces" and the space button of the phone sheet. The full screen walkthrough check uses the real `usePathname` through a small child, so the menu does not vanish before that page is ready.
- [ ] **Step 5: Run the dashboard tests and the build.** Expected: PASS.
- [ ] **Step 6: Commit** `feat(dashboard): move the menu highlight on click`.

If Step 4 needs `usePathname` in `nav-rail.tsx`, put that child in its own file so that the test holds.

### Task 4: Buttons react, and saves stay honest

**Files:**
- Modify: `apps/dashboard/app/horizon.css`
- Test: `test/dashboard-page-change.test.mjs`

- [ ] **Step 1: Write the failing tests**

```js
test("each button and card reacts when pressed, and not with reduced motion", () => {
  const css = read("apps/dashboard/app/horizon.css");
  assert.match(css, /@media \(prefers-reduced-motion: no-preference\) \{[\s\S]*:where\(button, a, summary\):active:not\(:disabled\)[^}]*scale: 0\.97/);
});

test("the shared save controls show Saving and block a second press", () => {
  for (const f of ["action-dialog", "decision-approval-card"]) {
    const src = read(`apps/dashboard/components/ui/${f}.tsx`);
    assert.match(src, /busy \? 'Saving…'/, f);
    assert.match(src, /disabled=\{busy/, f);
  }
});
```

- [ ] **Step 2: Run them.** Expected: the first FAILS. The second passes, and it stays as a lock.
- [ ] **Step 3: Add the press rule.** Use the `scale` property, so it does not replace a `transform`. A link that fills a card or a row uses 0.985. Time: `--duration-instant` down, `--duration-fast` back. Leave out sliders, text links in a sentence and a card during a drag.
- [ ] **Step 4: Run the dashboard tests.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(dashboard): press states for buttons and cards`.

### Task 5: Check in a browser

The dashboard needs a real sign-in, so CI cannot open its pages. Use a throwaway route that mounts `PageChange`, `NavRail` and `PageStage` around small pages with a server delay of 2 seconds. Do not commit it.

- [ ] **Step 1: Run the production build locally** with made-up keys and the throwaway route.
- [ ] **Step 2: Measure with a script** on a laptop and a phone size. Click each menu item and record the time from `click` to the first frame with the new title. Expected: less than 100 ms for each one, with the CPU slowed 4 times.
- [ ] **Step 3: Drive these cases and record each result:**
  - A second click during the load shows only the second page.
  - Back during the load gives the old page with its scroll position and typed text.
  - Cmd click opens a new tab, and this tab does not change.
  - A `?by=` change dims the list and shows no outline.
  - A redirect to another page removes the outline.
  - A page that throws shows the present error page.
  - A page that takes 10 seconds shows "Still loading." and "Reload".
  - `router.refresh()` shows no outline and keeps the scroll, the focus and typed text.
  - A keyboard click with Enter works, and a screen reader hears "Loading Inbox".
- [ ] **Step 4: Compare the outline with the real page** for each kind in light and dark, on both sizes. The first card may move 8 px at most.
- [ ] **Step 5: Count server requests for each click** before and after this branch. Expected: the same number.
- [ ] **Step 6: Delete the throwaway route.** Run `npm test` and the build. Expected: all PASS, `git status` is clean.
- [ ] **Step 7: Open the PR** with the measured times and screenshots. After it is live, check the menu once while signed in.

## Order with other work

The dashboard session measures page speed on `claude/dashboard-faster-pages`. Its work is on the server side. If it changes `layout.tsx`, the second branch to land rebases.
