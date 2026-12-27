// Approve or request changes for several decisions. The server checks each one.
process.env.LOGMEM_DECIDE_SECRET ||= 'test-only-decide-key-0123456789abcdef';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryRedis } from '../src/lib/memory-redis.mjs';
import { createWorkspace, setMembership } from '../src/http/workspaces.mjs';
import { actionRefusal, actionRule, runSpaceAction } from '../src/http/space-actions.mjs';
import { buildView } from '../src/http/view.mjs';
import { resolveDashboardViewer } from '../apps/dashboard/lib/server/viewer.mjs';
import { answerMany, canBatch, pickKey, splitDecisions, toTrayItem } from '../apps/dashboard/lib/decisions-model.mjs';
import { createLogmem } from './space-context.mjs';

const OWNER = 'user_owner0000000001', GUEST = 'user_guest0000000001';

async function setup(asks) {
  const redis = createMemoryRedis();
  const { workspace, space } = await createWorkspace({ userId: OWNER, name: 'Acme', firstSpaceName: 'Ops', requestId: 'req-batch-01' }, { redis });
  const lm = createLogmem({ workRules: 'warn', redis, space: space.namespace, surface: 'codex', sessionId: 's1' });
  await lm.callTool('logmem_start', { agent: 'atlas' });
  await lm.callTool('logmem_assign', { job: 'ship', title: 'Ship it' });
  for (const a of asks) await lm.callTool('logmem_ask', { where: 'job:ship', ...a });
  const items = async (canApprove = true) => {
    const view = await buildView(redis, space.namespace, 'decisions', { person: `human:${OWNER}` });
    return splitDecisions(view, 'ops').open.map((d) => toTrayItem(d, { space: 'ops', person: `human:${OWNER}`, canApprove, now: Date.now() }));
  };
  const as = (userId) => async (fields) => {
    try {
      const viewer = await resolveDashboardViewer({ workspaceId: workspace.id, spaceId: space.id, action: actionRule('decide').permission }, { redis, env: {}, session: async () => ({ status: 'signed-in', userId }) });
      return { ok: true, data: await runSpaceAction(viewer, { ...fields, op: 'decide' }, { redis, env: {} }) };
    } catch (e) {
      const r = actionRefusal(e);
      return { ok: false, error: r?.body.error ?? e.message, code: r?.body.code ?? '', status: r?.status ?? 403, unknown: false };
    }
  };
  return { redis, workspace, space, items, as };
}
const safe = (n) => ({ question: `Question ${n}?`, action: `do ${n}`, reversible: true });

test('only a reversible decision that this person can approve joins a batch', async () => {
  const t = await setup([safe(1), { question: 'Delete it?', action: 'rm all' }]);
  const items = await t.items();
  assert.deepEqual(items.filter(canBatch).map((i) => i.summary), ['Question 1?']);
  assert.equal((await t.items(false)).filter(canBatch).length, 0, 'a person who cannot approve has nothing to pick');
  const one = items.find(canBatch);
  assert.equal(canBatch({ ...one, approveProblem: 'x' }), false);
  assert.equal(canBatch({ ...one, digest: undefined }), false);
  assert.equal(canBatch({ ...one, irreversible: undefined }), false);
  assert.notEqual(pickKey(one), pickKey({ ...one, digest: 'other' }), 'a new version of the action is not picked');
});

test('a batch saves each decision and names the ones that failed', async () => {
  const t = await setup([safe(1), safe(2), safe(3)]);
  const items = await t.items();
  const send = t.as(OWNER);
  assert.ok((await send({ trail: items[1].trail, verdict: 'reject', expected_hash: items[1].digest, note: 'no' })).ok);
  const out = await answerMany(items, 'approve', 'fine', send);
  assert.deepEqual(out.saved.map((i) => i.trail), [items[0].trail, items[2].trail]);
  assert.deepEqual(out.failed.map((f) => f.item.trail), [items[1].trail]);
  assert.match(out.failed[0].error, /already decided/);
  assert.equal((await t.items()).length, 0);
});

test('the server refuses a changed action, an irreversible approval and a person without the right', async () => {
  const t = await setup([safe(1), { question: 'Delete it?', action: 'rm all' }]);
  const items = await t.items();
  const reversible = items.find(canBatch), hard = items.find((i) => i.irreversible);
  assert.equal((await answerMany([{ ...reversible, digest: 'old' }], 'approve', '', t.as(OWNER))).failed.length, 1);
  // A page that calls the decision reversible still gets no approval.
  const forced = await answerMany([{ ...hard, irreversible: false }], 'approve', '', t.as(OWNER));
  assert.match(forced.failed[0].error, /can't be undone/);
  await setMembership({ actorId: OWNER, workspaceId: t.workspace.id, userId: GUEST, role: 'contributor', spaces: { [t.space.id]: { role: 'editor', canApprove: false } }, requestId: 'req-batch-02' }, { redis: t.redis });
  assert.equal((await answerMany([reversible], 'approve', '', t.as(GUEST))).saved.length, 0);
  assert.equal((await t.items()).length, 2, 'nothing was saved');
});

test('an irreversible item is never sent, and a lost answer stops the rest', async () => {
  const item = (n, more) => ({ trail: `t${n}`, digest: 'd', summary: `${n}`, irreversible: false, locked: null, approveProblem: null, ...more });
  const sent = [];
  const send = async (f) => {
    sent.push(f);
    return f.trail === 't3' ? { ok: false, error: 'No answer from LogMem.', code: '', status: 0, unknown: true } : { ok: true };
  };
  const out = await answerMany([item(1), item(2, { irreversible: true }), item(3), item(4)], 'approve', '', send);
  assert.deepEqual(sent.map((f) => f.trail), ['t1', 't3']);
  assert.ok(sent.every((f) => !('confirm' in f)));
  assert.deepEqual(out.failed.map((f) => f.item.trail), ['t2', 't3', 't4']);
});
