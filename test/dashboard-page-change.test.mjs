// A click in the dashboard gets an answer at once: the outline of the next page, before any data arrives.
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
