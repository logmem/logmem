// A page change waits on the reads before the page: access and the slots. These tests pin that the reads
// are few, and that a removed member is still refused. The sign-in check is in clerk-session-check.test.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createMemoryRedis } from "../src/lib/memory-redis.mjs";
import { readOnly } from "../src/lib/read-only.mjs";
import { createStore } from "../src/core/store.mjs";
import { createSpace, createWorkspace, listSpaces, listWorkspaces, removeMembership, setMembership, WorkspaceError } from "../src/http/workspaces.mjs";
import { JailError } from "../src/http/jail.mjs";
import { listViewerWorkspaces, resolveDashboardViewer, workspaceReader } from "../apps/dashboard/lib/server/viewer.mjs";

const OWNER = "user_owner0000000001";
const GUEST = "user_guest0000000001";
const session = (userId) => async () => ({ status: "signed-in", userId });

async function team() {
  const redis = createMemoryRedis();
  const { workspace, space } = await createWorkspace({ userId: OWNER, name: "Team", firstSpaceName: "Ops", requestId: "req-team-0001" }, { redis });
  await createSpace({ userId: OWNER, workspaceId: workspace.id, name: "Secret", requestId: "req-team-0002" }, { redis });
  await createWorkspace({ userId: GUEST, name: "Own", firstSpaceName: "Mine", requestId: "req-team-0003" }, { redis });
  await setMembership({ actorId: OWNER, workspaceId: workspace.id, userId: GUEST, role: "contributor", spaces: { [space.id]: { role: "editor", canApprove: false } }, requestId: "req-team-0004" }, { redis });
  return { redis, workspace, space, at: { workspaceId: workspace.id, spaceId: space.id, action: "read" } };
}

test("one request reads each workspace record once, for the list and the access check", async () => {
  const { redis, workspace, at } = await team();
  const reads = [];
  const run = (...cmd) => { reads.push(cmd.join(" ")); return redis(...cmd); };
  const readRecord = workspaceReader({ redis: run });
  await listViewerWorkspaces(GUEST, { redis: run, env: {}, readRecord });
  await resolveDashboardViewer(at, { redis: run, session: session(GUEST), readRecord });
  assert.equal(reads.filter((c) => c === `GET lm:workspace:record:${workspace.id}`).length, 1);
});

test("the list holds the same workspaces and spaces as before, and no space that is not shared", async () => {
  const { redis } = await team();
  for (const userId of [OWNER, GUEST]) {
    const before = [];
    for (const w of await listWorkspaces({ userId }, { redis })) before.push({ ...w, spaces: await listSpaces({ userId, workspaceId: w.id }, { redis }) });
    assert.deepEqual(await listViewerWorkspaces(userId, { redis, env: {} }), before);
  }
  const names = (await listViewerWorkspaces(GUEST, { redis, env: {} })).flatMap((w) => w.spaces.map((s) => s.name)).sort();
  assert.deepEqual(names, ["Mine", "Ops"]);
});

test("a member who is removed during a request reads nothing more, and the next request refuses them", async () => {
  const { redis, workspace, at } = await team();
  const readRecord = workspaceReader({ redis });
  await listViewerWorkspaces(GUEST, { redis, env: {}, readRecord });
  await removeMembership({ actorId: OWNER, workspaceId: workspace.id, userId: GUEST, requestId: "req-team-0005" }, { redis });
  // The record of this request is now old. The version check on each command refuses it.
  const viewer = await resolveDashboardViewer(at, { redis, session: session(GUEST), readRecord });
  await assert.rejects(viewer.redis("GET", `lm:${viewer.namespace}:rev`), { status: 404 });
  await assert.rejects(viewer.revalidate(), { status: 404 });
  await assert.rejects(resolveDashboardViewer(at, { redis, session: session(GUEST), readRecord: workspaceReader({ redis }) }), { status: 404 });
});

test("a slot is read with one command, and an old slot of another type still reads", async () => {
  const redis = createMemoryRedis();
  const calls = [];
  await createStore(redis, { space: "slots" }).setNow("job", "a", { stage: "active" });
  // The pages read through readOnly, which waits and asks again after a failure. Another type is not a failure.
  const store = createStore(readOnly((...cmd) => { calls.push(cmd[0]); return redis(...cmd); }), { space: "slots" });
  assert.deepEqual(await store.getNow("job", "a"), { stage: "active" });
  assert.deepEqual(await store.getNow("job", "none"), {});
  assert.deepEqual(await store.list("job"), ["a"]);
  assert.deepEqual(calls, ["HGETALL", "HGETALL", "SMEMBERS"]);
  await redis("SET", "lm:slots:job:old:now", JSON.stringify({ stage: "done" }));
  assert.deepEqual(await store.getNow("job", "old"), { stage: "done" });
  await redis("SET", "lm:slots:agent:list", JSON.stringify(["x", "y"]));
  assert.deepEqual(await store.list("agent"), ["x", "y"]);
  assert.equal(calls.filter((c) => c === "HGETALL").length, 3);
  const down = createStore(async () => { throw new Error("offline"); }, { space: "slots" });
  await assert.rejects(down.getNow("job", "a"), /offline/);
  await assert.rejects(down.list("job"), /offline/);
});

test("a short failure is asked again, and a final refusal is not", async () => {
  let n = 0;
  const flaky = readOnly(async () => { if (++n === 1) throw new Error("socket closed"); return "ok"; });
  assert.equal(await flaky("GET", "k"), "ok");
  for (const error of [new Error("WRONGTYPE Operation against a key"), new WorkspaceError("not_found", 404), new JailError(403)]) {
    n = 0;
    await assert.rejects(readOnly(async () => { n++; throw error; })("GET", "k"), error);
    assert.equal(n, 1);
  }
});
