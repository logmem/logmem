import { test } from "node:test";
import assert from "node:assert/strict";
import { CLIENTS, clientSetup, guidedLink, readPrefs, setupFor, setupProgress, taskAttempt } from "../apps/dashboard/lib/setup-model.mjs";

const view = (o = {}) => ({ agents: [], plans: [], needs_items: [], recent: [], import_receipt: null, coverage: { errors: [] }, ...o });
const wrote = { id: "codex", seen: { state: "offline", since: "9d" } };
const silent = { id: "muse", seen: { state: "unknown", since: "never" } };
const work = { id: "general", jobs: 1 };

test("only entries, tasks and members count as setup, never a choice alone", () => {
  const empty = setupFor(view(), false);
  assert.equal(empty.fresh, true);
  assert.deepEqual(setupProgress(empty, false), { done: { agent: false, task: false, team: false }, count: 0, next: "agent" });
  const named = setupFor(view({ agents: [silent] }), false);
  assert.deepEqual([named.fresh, setupProgress(named, false).count], [false, 0]);
  const both = setupFor(view({ agents: [wrote], plans: [work] }), false);
  assert.equal(setupProgress(both, false).next, "team");
  assert.equal(setupProgress(both, true).next, null);
  assert.equal(setupProgress(setupFor(view(), true), false).count, 1);
});

test("setup goes when it is done, and a failed read never makes it wrong", () => {
  const ready = { agents: [wrote], plans: [work] };
  assert.equal(setupFor(view(ready), true), null);
  assert.equal(setupFor(view(ready), null), null);
  assert.equal(setupFor(view({ coverage: { errors: [{ source: "agent:x" }] } }), false), null);
  assert.equal(setupFor(view({ import_receipt: { checksum: "x" } }), false).fresh, false);
});

test("the browser's own notes are checked before use", () => {
  const none = { open: null, solo: false, client: "", title: "", job: null };
  for (const bad of [null, "", "{", "null", "[]", '"x"', '{"open":"yes","solo":1,"client":"constructor","title":4,"job":{"id":"../x","title":"a"}}']) assert.deepEqual(readPrefs(bad), none, String(bad));
  const kept = { open: true, solo: true, client: "codex", title: "Fix it", job: { id: "task-0123-4567", title: "Fix it" } };
  assert.deepEqual(readPrefs(JSON.stringify(kept)), kept);
});

test("the same title keeps its task id, and another title gets a new one", () => {
  const first = taskAttempt(" Fix it ", null, () => "11111111-aaaa");
  assert.deepEqual(first, { id: "task-11111111-aaaa", title: "Fix it" });
  assert.equal(taskAttempt("Fix it", first, () => "2"), first);
  assert.equal(taskAttempt("Fix that", first, () => "22222222-bbbb").id, "task-22222222-bbbb");
});

test("a public setup link opens the guide with a known client only", () => {
  assert.deepEqual(guidedLink("?setup=guided&client=codex&step=2"), { client: "codex" });
  assert.deepEqual(guidedLink("?setup=guided&client=__proto__"), { client: "" });
  assert.equal(guidedLink("?client=codex"), null);
});

test("every client has a way to connect, and none asks for a key in a chat", () => {
  for (const { id, name } of CLIENTS) {
    const s = clientSetup(id);
    assert.equal(s.name, s.agent ? name : "your agent");
    assert.ok(s.prompt || s.how !== "prompt", id);
    assert.match(s.steps, /^https:\/\/logmem\.si\//);
    if (s.start) assert.ok(s.start.startsWith(`logmem start ${id}\n`));
  }
  assert.deepEqual(["cursor", "opencode"].map((id) => clientSetup(id).steps), ["https://logmem.si/connect#Cursor", "https://logmem.si/connect"]);
  assert.deepEqual(["muse", "vaulted-key", "chatgpt", "codex"].map((id) => clientSetup(id).how), ["key", "key", "web", "prompt"]);
});
