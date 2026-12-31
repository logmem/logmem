// A click in the dashboard gets an answer at once: the outline of the next page, before any data arrives.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { addressOf, changeOf, outlineOf, OUTLINE_SLOW_MS } from "../apps/dashboard/lib/page-outline.mjs";
import { PAGE_PATTERNS } from "../apps/dashboard/lib/analytics-path.mjs";

const S = "apps/dashboard/app/(workspace)/space/[space]";
const read = (p) => readFileSync(join(import.meta.dirname, "..", p), "utf8");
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
  assert.equal(outlineOf("/space/acme/settings?tab=billing").title, "Space settings");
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

test("two spellings of one address are equal", () => {
  assert.equal(addressOf("/space/a/recall", "?q=a%20b"), addressOf("/space/a/recall", "q=a+b"));
  assert.equal(addressOf("/space/a/recall", ""), "/space/a/recall");
});

test("a fixed sentence in an outline is the sentence of its page", () => {
  for (const page of ["activity", "decisions", "recall", "access"]) {
    assert.ok(read(`${S}/${page}/page.tsx`).includes(outlineOf(`/space/a/${page}`).sub), page);
  }
});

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

test("a refresh reads the page change, but never starts one, so it shows no outline", () => {
  for (const f of ["live-refresh.tsx", "use-refresh.ts"]) {
    const src = read(`${S}/components/${f}`);
    const uses = src.split("\n").filter((l) => l.includes("usePageChange("));
    assert.equal(uses.length, 1, f);
    assert.match(uses[0], /const opening = Boolean\(usePageChange\(\)\.change\);|const \{ change \} = usePageChange\(\);/, f);
    assert.doesNotMatch(src, /(?<!loop\.)\bstart\(/, f);
  }
});

test("the menu marks the page that the person goes to", () => {
  const src = read(`${S}/components/nav-rail.tsx`);
  assert.match(src, /const \{ path: pathname \} = usePageChange\(\)/);
  assert.doesNotMatch(src, /usePathname/);
  assert.equal((src.match(/<NavPill /g) || []).length, 2); // the rail and the phone bar
});

test("a press shrinks only compact controls, and not with reduced motion", () => {
  const css = read("apps/dashboard/app/horizon.css");
  const press = css.slice(css.lastIndexOf("@media (prefers-reduced-motion: no-preference)"));
  // A wide row that shrinks moves away from under a click at its edge, and the click is lost.
  assert.match(press, /:where\(button, a, summary\):active:not\(:disabled\)[^{]*\{ opacity: [\d.]+; \}/);
  assert.deepEqual([...press.matchAll(/([^{}]*)\{[^{}]*scale: 0[^{}]*\}/g)].map((m) => /lm-press/.test(m[1])), [true]);
  assert.match(press, /:active::after \{[^}]*inset: -6px/);
  assert.match(read(`${S}/components/action-button.ts`), /ACTION_BUTTON =\s*'lm-press [\s\S]*MAIN_BUTTON =\s*'lm-press /);
});

test("the shared save controls show Saving and block a second press", () => {
  for (const f of ["action-dialog", "decision-approval-card"]) {
    const src = read(`apps/dashboard/components/ui/${f}.tsx`);
    assert.match(src, /busy \? 'Saving…'/, f);
    assert.match(src, /disabled=\{busy/, f);
  }
});

test("no menu keeps a click on a link away from the page change", () => {
  assert.doesNotMatch(read(`${S}/components/nav-rail.tsx`), /stopPropagation/);
});
