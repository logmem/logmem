// Agent access shows recorded connections only, to the people who may see them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { listSpaceApps, seesAllApps, visibleApps } from '../src/http/space-access.mjs';
import { __setRedisForTests, KEY, listManagedApps, mintTokens, registerClient, revokeManagedApp } from '../api/oauth/_lib/storage.mjs';
import { oauthRedis, withEnv, TEST_KEK_HEX } from './oauth-helpers.mjs';
import { createMemoryRedis } from '../src/lib/memory-redis.mjs';
import { createWorkspace, removeMembership, setMembership } from '../src/http/workspaces.mjs';
import { appIcon, buildAppRows } from '../apps/dashboard/lib/access-model.mjs';

const viewer = (userId, manage) => ({ userId, workspaceId: 'w1', spaceId: 's1', namespace: 'ns1', workspace: { tenantId: 't1' }, permissions: { manage } });
const app = (fid, more = {}) => ({ fid, workspaceId: 'w1', spaceId: 's1', space: 'ns1', issuedBy: 'user_a', client_name: 'Claude', agent: 'claude', created_at: 1_798_000_000, last_used: 1_798_000_000, ...more });

test('a manager sees every app of the space, and a member sees only their own', () => {
  const apps = [app('1'), app('2', { issuedBy: 'user_b' }), app('3', { spaceId: 's2' }), app('4', { workspaceId: 'w2' }), app('5', { workspaceId: undefined, spaceId: undefined, issuedBy: undefined })];
  assert.deepEqual(visibleApps(apps, viewer('user_a', true)).map((a) => a.fid), ['1', '2']);
  assert.deepEqual(visibleApps(apps, viewer('user_b', false)).map((a) => a.fid), ['2']);
  assert.deepEqual(visibleApps(apps, viewer('user_c', false)), []);
});

test('a deploy admin sees the fleet sign-ins of that fleet space only', () => {
  const admin = { ...viewer('user_a', false), isFleetAdmin: true };
  assert.equal(seesAllApps(admin), true);
  assert.deepEqual(visibleApps([app('1', { workspaceId: undefined }), app('2', { space: 'other' })], admin).map((a) => a.fid), ['1']);
});

test('the list shows which sign-ins still work', async () => {
  await withEnv({ LOGMEM_OAUTH_KEK: TEST_KEK_HEX, VERCEL_ENV: undefined }, async () => {
    try {
      const store = oauthRedis(), redis = createMemoryRedis();
      __setRedisForTests(store);
      const owner = 'user_Owner0000001', member = 'user_Member000001';
      const { workspace: w, space: s } = await createWorkspace({ userId: owner, name: 'Business', firstSpaceName: 'Ops', requestId: 'create-001' }, { redis });
      await setMembership({ actorId: owner, workspaceId: w.id, userId: member, role: 'viewer', spaces: { [s.id]: { role: 'viewer', canApprove: false } }, requestId: 'member-001' }, { redis });
      const connect = async (client_name, issuedBy, tenant = w.tenantId) => {
        const client = await registerClient({ client_name, redirect_uris: ['https://app.example/cb'], token_endpoint_auth_method: 'none' });
        await mintTokens({ client_id: client.client_id, scope: 'mcp', upstash_url: null, upstash_token: null, backend: { kind: 'managed', tenant, agent: 'bot', workspaceId: w.id, spaceId: s.id, issuedBy }, sub: 'clerk:x', space: s.namespace });
        return (await listManagedApps(tenant)).find((a) => a.client_name === client_name).fid;
      };
      await connect('Cursor', owner);
      const expired = await connect('Expired', owner);
      const half = await connect('Half', owner);
      await connect('Member app', member);
      await connect('Other tenant', owner, 'other-tenant');
      const at = (userId, manage) => ({ userId, workspaceId: w.id, spaceId: s.id, namespace: s.namespace, workspace: w, permissions: { manage } });
      const states = async (v = at(owner, true)) => Object.fromEntries(buildAppRows(await listSpaceApps(v, { redis })).map((a) => [a.name, a.state]));
      assert.deepEqual(await states(), { Cursor: 'connected', Expired: 'connected', Half: 'connected', 'Member app': 'connected' });
      assert.deepEqual(await states(at(member, false)), { 'Member app': 'connected' });

      // The tokens expire, but the app record stays.
      for (const m of await store('SMEMBERS', KEY.family(expired))) await store('DEL', m.startsWith('at:') ? KEY.access(m.slice(3)) : KEY.refresh(m.slice(3)));
      // A disconnect stops after the tokens are gone.
      await assert.rejects(revokeManagedApp(w.tenantId, half, { beforeRemove: () => { throw new Error('stopped'); } }), /stopped/);
      await removeMembership({ actorId: owner, workspaceId: w.id, userId: member, requestId: 'remove-001' }, { redis });
      assert.deepEqual(await states(), { Cursor: 'connected', Expired: 'ended', Half: 'ended', 'Member app': 'no-access' });

      const row = buildAppRows(await listSpaceApps(at(owner, true), { redis })).find((a) => a.name === 'Cursor');
      assert.equal(row.usedAt, null, 'a token is not a call');
      assert.ok(Math.abs(row.connectedAt - Date.now()) < 60_000, 'seconds become milliseconds');
      assert.deepEqual(Object.keys(row).sort(), ['agent', 'connectedAt', 'icon', 'id', 'name', 'state', 'usedAt']);
      __setRedisForTests(async () => { throw new Error('down'); });
      await assert.rejects(listSpaceApps(at(owner, true), { redis }), /down/);
    } finally {
      __setRedisForTests(null);
    }
  });
});

test('icons are local files, and an unknown app gets none', () => {
  for (const name of ['Claude', 'Claude Code (logmem)', 'claude-ai', 'ChatGPT', 'Codex', 'Gemini CLI', 'Cursor', 'opencode', 'Grok', 'Muse', 'Hermes']) {
    const icon = appIcon(name);
    assert.ok(icon && existsSync('apps/dashboard/public' + icon), name + ' ' + icon);
  }
  assert.equal(appIcon('Claudette'), null);
  assert.equal(appIcon(null), null);
});

test('the made-up integrations list is gone, and no screen loads an icon from another site', () => {
  assert.equal(existsSync('apps/dashboard/components/ui/integrations-02.tsx'), false);
  for (const name of readdirSync('apps/dashboard', { recursive: true })) {
    if (!/^(app|components|lib)\/.*\.(tsx?|mjs)$/.test(name)) continue;
    assert.doesNotMatch(readFileSync('apps/dashboard/' + name, 'utf8'), /s2\/favicons|<img[^>]*src=["'{`]+https?:/, name);
  }
});
