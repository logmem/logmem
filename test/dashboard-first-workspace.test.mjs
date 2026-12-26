// The start screen of the Next dashboard: create a first workspace, or open an earlier personal space.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryRedis } from '../src/lib/memory-redis.mjs';
import { accountFor } from '../src/http/accounts.mjs';
import { inviteMany } from '../src/http/invites.mjs';
import { suspendUser } from '../src/http/admin-roles.mjs';
import { ensureLegacyWorkspace, listWorkspaces, readWorkspace, renameSpace, workspaceKey } from '../src/http/workspaces.mjs';
import { resolveDashboardViewer } from '../apps/dashboard/lib/server/viewer.mjs';
import { runStartAction, startOptions } from '../apps/dashboard/lib/server/workspace-start.mjs';
import { createStore } from '../src/core/store.mjs';

const session = { status: 'signed-in', userId: 'user_first0000000001', email: 'first@example.com' };
const env = { LOGMEM_CUSTOMER_DASHBOARD: '1' };
const form = (more = {}) => ({ action: 'create-workspace', name: 'Acme', firstSpaceName: 'Operations', requestId: 'request-001', ...more });
const code = (c, status) => (e) => { assert.equal(e.code, c); if (status) assert.equal(e.status, status); return true; };

async function setup({ invited = true } = {}) {
  const redis = createMemoryRedis();
  if (invited) await inviteMany([session.email], { redis });
  return { redis, run: (body, s = session, e = env) => runStartAction(s, body, { redis, env: e }) };
}

test('an invited person creates a workspace and owns its first space', async () => {
  const t = await setup();
  assert.deepEqual(await startOptions(session, { redis: t.redis, env }), { canCreate: true, hasPersonalSpace: false });
  const { spaceId, sample } = await t.run(form({ plan: 'scale', userId: 'user_other0000000001' }));
  assert.equal(sample, undefined);
  const [w] = await listWorkspaces({ userId: session.userId }, { redis: t.redis });
  assert.deepEqual([w.name, w.role, w.plan], ['Acme', 'owner', 'free']);
  const viewer = await resolveDashboardViewer({ workspaceId: w.id, spaceId, action: 'approve' }, { redis: t.redis, env, session: async () => session });
  assert.equal(viewer.space.name, 'Operations');
});

test('a second try with the same request returns the first workspace', async () => {
  const t = await setup();
  const first = await t.run(form());
  assert.deepEqual(await t.run(form()), first);
  assert.equal((await listWorkspaces({ userId: session.userId }, { redis: t.redis })).length, 1);
  await assert.rejects(t.run(form({ name: 'Other' })), code('idempotency_conflict', 409));
});

test('a person who is not invited cannot create one, unless sign-up is open', async () => {
  const t = await setup({ invited: false });
  assert.equal((await startOptions(session, { redis: t.redis, env })).canCreate, false);
  await assert.rejects(t.run(form()), code('signup_closed', 403));
  assert.equal((await listWorkspaces({ userId: session.userId }, { redis: t.redis })).length, 0);
  assert.ok((await t.run(form(), session, { ...env, LOGMEM_SIGNUP_OPEN: '1' })).spaceId);
});

test('bad names, a suspended account, an unknown action and a switched-off dashboard are refused', async () => {
  const t = await setup();
  await assert.rejects(t.run(form({ name: ' ' })), code('invalid_name'));
  await assert.rejects(t.run(form({ firstSpaceName: 'x'.repeat(81) })), code('invalid_name'));
  await assert.rejects(t.run({ action: 'leave-workspace' }), code('invalid_action'));
  await assert.rejects(t.run(form(), session, {}), code('customer_dashboard_disabled', 503));
  await suspendUser({ actorId: 'user_admin0000000001', userId: session.userId, reason: 'test', redis: t.redis });
  await assert.rejects(t.run(form()), code('account_suspended', 403));
});

test('a sample is written once, only on request, and stays in the new space', async () => {
  const t = await setup();
  const made = await t.run(form({ businessType: 'trades', withSample: true }));
  const [w] = await listWorkspaces({ userId: session.userId }, { redis: t.redis });
  const { w: full } = await readWorkspace(t.redis, w.id);
  const jobs = async () => (await createStore(t.redis, { space: full.spaces[made.spaceId].namespace }).list('job')).length;
  assert.equal(await jobs(), 0, 'the answer does not wait for the sample');
  assert.equal(await made.sample(), 'complete');
  const before = await jobs();
  assert.ok(before > 0);
  assert.equal(await (await t.run(form({ businessType: 'trades', withSample: true }))).sample(), 'complete');
  assert.equal(await jobs(), before);
  assert.equal(await t.redis('EXISTS', 'lm:demo-trades:agents'), 0);
  assert.equal((await t.run(form({ businessType: 'trades', requestId: 'request-002' }))).sample, undefined);
});

test('the sample goes on when the workspace changes while it is written', async () => {
  const t = await setup();
  let calls = 0;
  const redis = async (...cmd) => {
    if (++calls === 200 || calls === 500) {
      const [w] = await listWorkspaces({ userId: session.userId }, { redis: t.redis });
      const spaceId = Object.keys((await readWorkspace(t.redis, w.id)).w.spaces)[0];
      await renameSpace({ userId: session.userId, workspaceId: w.id, spaceId, name: `Name ${calls}`, requestId: `rename-${calls}` }, { redis: t.redis });
    }
    return t.redis(...cmd);
  };
  const { sample } = await runStartAction(session, form({ businessType: 'solo', withSample: true }), { redis, env });
  assert.equal(await sample(), 'complete');
  assert.ok(calls > 500);
});

test('the sample stops when the person loses access', async () => {
  const t = await setup();
  const made = await t.run(form({ businessType: 'solo', withSample: true }));
  const [w] = await listWorkspaces({ userId: session.userId }, { redis: t.redis });
  await t.redis('HSET', `acmi:cloud:tenant:${w.tenantId}`, 'status', 'suspended');
  await assert.rejects(made.sample(), code('not_found', 404));
});

test('a personal space comes before a new workspace, and is offered only when it can open', async () => {
  const t = await setup();
  const { tenant } = await accountFor({ clerkUserId: session.userId, email: session.email }, { redis: t.redis, env });
  const options = () => startOptions(session, { redis: t.redis, env });
  assert.deepEqual(await options(), { canCreate: false, hasPersonalSpace: true });
  await assert.rejects(t.run(form()), code('open_personal_space_first', 409));
  await t.redis('HSET', `acmi:cloud:tenant:${tenant}`, 'deleted_at', '1');
  assert.deepEqual(await options(), { canCreate: true, hasPersonalSpace: false });
  await t.redis('HDEL', `acmi:cloud:tenant:${tenant}`, 'deleted_at');
  await t.run({ action: 'open-personal-space' });
  assert.deepEqual(await options(), { canCreate: true, hasPersonalSpace: false });
  // A workspace that is not active is not a space to open.
  const { w } = await readWorkspace(t.redis, tenant);
  await t.redis('SET', workspaceKey(tenant), JSON.stringify({ ...w, status: 'closed' }));
  await assert.rejects(readWorkspace(t.redis, tenant), code('not_found', 404));
  assert.equal((await options()).hasPersonalSpace, false);
});

test('a personal space from an earlier connection is offered, and opened with its data', async () => {
  const t = await setup();
  const { tenant } = await accountFor({ clerkUserId: session.userId, email: session.email }, { redis: t.redis, env });
  await createStore(t.redis, { space: `t-${tenant}` }).setWho('job', 'old-job', { title: 'Old work' });
  assert.equal((await startOptions(session, { redis: t.redis, env })).hasPersonalSpace, true);
  assert.equal((await listWorkspaces({ userId: session.userId }, { redis: t.redis })).length, 0, 'reading does not write');
  const { spaceId } = await t.run({ action: 'open-personal-space' });
  assert.equal(spaceId, 'legacy');
  assert.equal((await startOptions(session, { redis: t.redis, env })).hasPersonalSpace, false);
  const viewer = await resolveDashboardViewer({ workspaceId: tenant, spaceId }, { redis: t.redis, env, session: async () => session });
  assert.equal(viewer.namespace, `t-${tenant}`);
  // Again, or for somebody who has none.
  assert.equal((await t.run({ action: 'open-personal-space' })).spaceId, 'legacy');
  await assert.rejects(t.run({ action: 'open-personal-space' }, { ...session, userId: 'user_none00000000001' }), code('not_found', 404));
  await ensureLegacyWorkspace({ userId: session.userId, tenantId: tenant }, { redis: t.redis });
});
