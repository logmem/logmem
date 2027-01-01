import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { inboxSentence, placeOf, whoLabel } from "../apps/dashboard/lib/inbox-model.mjs";
import { joinOlder, normalizeEntries } from "../apps/dashboard/lib/activity-model.mjs";
import { oldestRequest } from "../apps/dashboard/lib/brief-model.mjs";
import { requestHref } from "../apps/dashboard/lib/request-model.mjs";
import { toTrayItem } from "../apps/dashboard/lib/decisions-model.mjs";

const read = (f) => readFileSync(join(import.meta.dirname, "..", f), "utf8");

test("the Inbox sentence counts in words and never says nothing waits after a failed read", () => {
  assert.equal(inboxSentence({ waiting: 4, overdue: 1 }), "Four items wait for you. One request is overdue.");
  assert.equal(inboxSentence({ waiting: 1, overdue: 0 }), "One item waits for you.");
  assert.equal(inboxSentence({ waiting: 13, overdue: 2, mine: false }), "13 items wait for a person. Two requests are overdue.");
  assert.equal(inboxSentence({ waiting: 0, overdue: 0 }), "Nothing waits for you.");
  assert.equal(inboxSentence({ waiting: 0, overdue: 0, partial: true }), "Some items could not be read.");
});

test("a member id is never shown as a name", () => {
  assert.equal(whoLabel("human:user_2abc", "human:user_2abc"), "You");
  assert.equal(whoLabel("human:user_2abc", "human:user_9"), "A teammate");
  assert.equal(whoLabel("agent:codex", "human:user_9"), "codex");
  const item = toTrayItem({ trail: "t", summary: "s", by: "human:user_2abc", ts: 1, payload: {} }, { space: "s", person: "human:user_9", canApprove: true, now: 2 });
  assert.doesNotMatch(JSON.stringify([item.byLabel, item.blockedAgent]), /user_/);
});

test("an entry links to the page of its job, channel or agent, and to nothing else", () => {
  assert.deepEqual(placeOf("job:a b", "/space/s"), { label: "a b", href: "/space/s/work/a%20b" });
  assert.equal(placeOf("channel:x", "/space/s").href, "/space/s/knowledge/x");
  assert.equal(placeOf("space", "/space/s"), null);
  assert.equal(placeOf(null, "/space/s"), null);
});

const row = (ts, extra = {}) => ({ ts, kind: "progress", by: "agent:codex", where: "job:a", summary: `s${ts}`, trail: `t${ts}`, ...extra });

test("an entry keeps its key when newer entries arrive, and twins stay apart", () => {
  const before = normalizeEntries([row(2), row(1)]);
  const after = normalizeEntries([row(3), row(2), row(1)]);
  assert.deepEqual(after.slice(1).map((e) => e.key), before.map((e) => e.key));
  const twins = normalizeEntries([row(1), row(1)]);
  assert.equal(new Set(twins.map((e) => e.key)).size, 2);
});

test("older updates stay joined to the newest page after a refresh", () => {
  const held = normalizeEntries([row(4), row(3), row(2), row(1)]);
  // Two entries arrived, and the newest page holds only three.
  const joined = joinOlder(normalizeEntries([row(6), row(5), row(4)]), held);
  assert.deepEqual(joined.map((e) => e.ts), [6, 5, 4, 3, 2, 1]);
  // The newest copy of an entry wins.
  const fresh = normalizeEntries([row(4, { unverified: true })]);
  assert.equal(joinOlder(fresh, held)[0].unverified, true);
  // More entries arrived than one page holds: a joined list would hide a gap.
  assert.equal(joinOlder(normalizeEntries([row(9), row(8)]), held), null);
  assert.equal(joinOlder(held, []), null);
});

test("the oldest request of an old log opens its job, because it has no page of its own", () => {
  const items = [{ id: "x", source: "agent_log", where: "job:a", from: "agent:a", to: "agent:b", summary: "s", created_at: 1, deadline: 2, response: "open" }];
  const r = oldestRequest({ items }, 10);
  assert.equal(requestHref("s", r), "/space/s/work/a#comments");
});

test("the route for older updates checks access before it reads, and takes only a cursor", () => {
  const src = read("apps/dashboard/app/api/space/[space]/activity/route.ts");
  assert.ok(src.indexOf("requireSpace(space, 'read')") > 0 && src.indexOf("requireSpace(space, 'read')") < src.indexOf("await getActivityData"));
  assert.match(src, /\^\\d\{1,16\}\$/);
  assert.match(src, /no-store/);
});

test("the Inbox keys skip lists that the filter hides", () => {
  const src = read("apps/dashboard/app/(workspace)/space/[space]/components/inbox-view.tsx");
  assert.match(src, /every\.filter\(\(n\) => n\.offsetParent !== null && !n\.inert\)/);
  assert.equal(src.match(/hidden=\{!shows\(/g).length, 5);
});

test("the age choice of the agent handoffs never hides a request to a person", () => {
  const view = read("apps/dashboard/app/(workspace)/space/[space]/components/inbox-view.tsx");
  assert.match(view, /filterItems\(humanQueueAll, view === 'overdue' \? 'overdue' : 'all', now\)/);
  assert.match(view, /const agentCounts = tabCounts\(agentQueueAll, now\)/);
  for (const text of ["No decision waits for an answer.", "No task or handoff waits for you.", "No finished work waits for a review."]) {
    assert.ok(view.includes(`none('${text}')`), text);
  }
});
