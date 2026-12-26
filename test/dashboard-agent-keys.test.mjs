// Agent keys and connected apps from the Next dashboard: the vanilla functions behind the same rules.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryRedis } from '../src/lib/memory-redis.mjs';
import { createSpace, createWorkspace, setMembership } from '../src/http/workspaces.mjs';
import { lookupWorkspaceAgentKey } from '../src/http/workspace-agent-keys.mjs';
import { listSpaceKeys } from '../src/http/space-access.mjs';
import { actionRefusal, actionRule, runSpaceAction } from '../src/http/space-actions.mjs';
import { suspendUser } from '../src/http/admin-roles.mjs';
import { __setRedisForTests, listManagedApps, lookupAccessToken, mintTokens, registerClient } from '../api/oauth/_lib/storage.mjs';
import { resolveDashboardViewer } from '../apps/dashboard/lib/server/viewer.mjs';
import { buildKeyRows } from '../apps/dashboard/lib/access-model.mjs';
import { sendAction } from '../apps/dashboard/lib/actions-model.mjs';
import { oauthRedis, withEnv, TEST_KEK_HEX } from './oauth-helpers.mjs';

const OWNER = 'user_owner0000000001', ADMIN = 'user_admin0000000001', VIEWER = 'user_viewer000000001';
const refused = (status, code) => (e) => { const r = actionRefusal(e); assert.equal(r?.status, status); if (code) assert.equal(r.body.code, code); return true; };

async function setup() {
  const redis = createMemoryRedis();
  const { workspace, space } = await createWorkspace({ userId: OWNER, name: 'Acme', firstSpaceName: 'Ops', requestId: 'req-key-01' }, { redis });
  const role = (userId, r, requestId) => setMembership({ actorId: OWNER, workspaceId: workspace.id, userId, role: r, spaces: { [space.id]: { role: r === 'viewer' ? 'viewer' : 'editor', canApprove: false } }, requestId }, { redis });
  await role(ADMIN, 'admin', 'req-key-02');
  await role(VIEWER, 'viewer', 'req-key-03');
  const viewer = (userId, action, spaceId = space.id) => resolveDashboardViewer({ workspaceId: workspace.id, spaceId, action }, { redis, env: {}, session: async () => ({ status: 'signed-in', userId }) });
  let n = 0;
  const run = async (op, fields = {}, userId = OWNER, spaceId) => runSpaceAction(await viewer(userId, actionRule(op).permission, spaceId), { request_id: `request-${++n}-key`, ...fields, op }, { redis, env: {} });
  return { redis, workspace, space, role, viewer, run };
}

test('keys need the manager right, and a disconnect needs the connect right', () => {
  assert.deepEqual(actionRule('create_key'), { permission: 'manage-connections', intent: 'agent-keys' });
  assert.deepEqual(actionRule('revoke_key'), { permission: 'manage-connections', intent: 'agent-keys' });
  assert.deepEqual(actionRule('disconnect_app'), { permission: 'connect-agent', intent: 'connections' });
});

test('an owner makes a key that works, lists it without the key, and revokes it', async () => {
  const t = await setup();
  const made = await t.run('create_key', { agent: 'codex', label: 'Laptop' });
  assert.match(made.key, /^lmw_/);
  assert.equal((await lookupWorkspaceAgentKey(made.key, { redis: t.redis })).agent, 'codex');
  const rows = buildKeyRows(await listSpaceKeys(await t.viewer(OWNER, 'read'), { redis: t.redis }));
  assert.deepEqual(rows.map(({ createdAt, ...r }) => r), [{ id: made.id, agent: 'codex', label: 'Laptop', state: 'active' }]);
  assert.ok(Math.abs(rows[0].createdAt - Date.now()) < 60_000);
  assert.equal((await t.run('revoke_key', { id: made.id })).revoked, true);
  assert.equal(await lookupWorkspaceAgentKey(made.key, { redis: t.redis }), null);
  await assert.rejects(t.run('revoke_key', { id: made.id }), refused(404, 'not_found'));
});

test('the body cannot choose the person or the space', async () => {
  const t = await setup();
  const other = (await createSpace({ userId: OWNER, workspaceId: t.workspace.id, name: 'Private', requestId: 'req-key-04' }, { redis: t.redis })).space;
  const made = await t.run('create_key', { agent: 'codex', userId: ADMIN, spaceId: other.id, workspaceId: 'x' });
  assert.equal(made.spaceId, t.space.id);
  const [key] = await listSpaceKeys(await t.viewer(OWNER, 'read'), { redis: t.redis });
  assert.equal(key.issuedBy, OWNER);
  await assert.rejects(t.run('revoke_key', { id: made.id }, OWNER, other.id), refused(404, 'not_found'));
});

test('a viewer cannot make, revoke or list keys, and a suspended owner cannot act', async () => {
  const t = await setup();
  const made = await t.run('create_key', { agent: 'codex' });
  await assert.rejects(t.run('create_key', { agent: 'x1' }, VIEWER), refused(403, 'forbidden'));
  await assert.rejects(t.run('revoke_key', { id: made.id }, VIEWER), refused(403, 'forbidden'));
  await assert.rejects(listSpaceKeys(await t.viewer(VIEWER, 'read'), { redis: t.redis }), refused(403, 'forbidden'));
  await suspendUser({ actorId: ADMIN, userId: OWNER, reason: 'test', redis: t.redis });
  await assert.rejects(t.run('create_key', { agent: 'x2' }), refused(403, 'account_suspended'));
});

test('a key whose maker lost the manager role is shown as refused', async () => {
  const t = await setup();
  await t.run('create_key', { agent: 'codex' }, ADMIN);
  await t.role(ADMIN, 'contributor', 'req-key-05');
  assert.deepEqual((await listSpaceKeys(await t.viewer(OWNER, 'read'), { redis: t.redis })).map((k) => k.state), ['no-access']);
});

test('a bad agent name or request id is refused with a reason', async () => {
  const t = await setup();
  await assert.rejects(t.run('create_key', { agent: 'has space' }), refused(400, 'bad_agent_id'));
  // The id of the person who answers asks is reserved, and the answer says so.
  await assert.rejects(t.run('create_key', { agent: 'admin' }), (e) => /reserved/.test(actionRefusal(e).body.error));
  await assert.rejects(t.run('create_key', {}), refused(400, 'bad_agent_id'));
  await assert.rejects(t.run('create_key', { agent: 'ok', request_id: undefined }), refused(400, 'invalid_request_id'));
});

test('people disconnect their own app, and only a manager disconnects another', async () => {
  await withEnv({ LOGMEM_OAUTH_KEK: TEST_KEK_HEX, VERCEL_ENV: undefined }, async () => {
    try {
      __setRedisForTests(oauthRedis());
      const t = await setup();
      const connect = async (client_name, issuedBy) => {
        const client = await registerClient({ client_name, redirect_uris: ['https://app.example/cb'], token_endpoint_auth_method: 'none' });
        const tokens = await mintTokens({ client_id: client.client_id, scope: 'mcp', upstash_url: null, upstash_token: null, backend: { kind: 'managed', tenant: t.workspace.tenantId, agent: 'bot', workspaceId: t.workspace.id, spaceId: t.space.id, issuedBy }, sub: 'clerk:x', space: t.space.namespace });
        return { token: tokens.access_token, fid: (await listManagedApps(t.workspace.tenantId)).find((a) => a.client_name === client_name).fid };
      };
      const mine = await connect('Viewer app', VIEWER), theirs = await connect('Owner app', OWNER);
      await assert.rejects(t.run('disconnect_app', { fid: theirs.fid }, VIEWER), refused(404, 'not_found'));
      assert.ok(await lookupAccessToken(theirs.token));
      assert.deepEqual(await t.run('disconnect_app', { fid: mine.fid }, VIEWER), { disconnected: true });
      assert.equal(await lookupAccessToken(mine.token), null);
      assert.deepEqual(await t.run('disconnect_app', { fid: theirs.fid }, ADMIN), { disconnected: true });
      await assert.rejects(t.run('disconnect_app', {}), refused(404, 'not_found'));
    } finally {
      __setRedisForTests(null);
    }
  });
});

test('the browser sends the intent each action needs', async () => {
  for (const op of ['create_key', 'revoke_key', 'disconnect_app']) {
    let intent;
    await sendAction('s1', op, {}, { fetch: async (url, init) => { intent = init.headers['X-LogMem-Intent']; return Response.json({ ok: true }); } });
    assert.equal(intent, actionRule(op).intent);
  }
  const answer = (body, status) => async () => Response.json(body, { status });
  await assert.rejects(sendAction('s1', 'create_key', {}, { fetch: answer({ error: 'connection_limit' }, 429) }), /limit. Revoke one first/);
  // A reason the server wrote for a person stays as it is, whatever its code.
  for (const [error, code] of [['agent \'ada\' is reserved for the person who answers asks', 'bad_agent_id'], ['Only Ada can answer this ask', 'forbidden']]) {
    await assert.rejects(sendAction('s1', 'create_key', {}, { fetch: answer({ error, code }, 400) }), { message: error, code });
  }
  // The key record can be saved before a storage fault, so the form must see that status.
  await assert.rejects(sendAction('s1', 'create_key', {}, { fetch: answer({ error: 'server_error', ref: 'r1' }, 500) }), { status: 500, unknown: false });
});
