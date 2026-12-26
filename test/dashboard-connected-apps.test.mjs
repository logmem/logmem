// Agent access shows recorded connections only, to the people who may see them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { listSpaceApps, seesAllApps, visibleApps } from '../src/http/space-access.mjs';
import { __setRedisForTests, FLEET_OWNER, mintTokens, registerClient } from '../api/oauth/_lib/storage.mjs';
import { oauthRedis, withEnv, TEST_KEK_HEX } from './oauth-helpers.mjs';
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

test('a real sign-in is listed for its own tenant, and a storage failure throws', async () => {
  await withEnv({ LOGMEM_OAUTH_KEK: TEST_KEK_HEX, VERCEL_ENV: undefined }, async () => {
    try {
      __setRedisForTests(oauthRedis());
      const client = await registerClient({ client_name: 'Cursor', redirect_uris: ['https://app.example/cb'], token_endpoint_auth_method: 'none' });
      const connect = (backend, space) => mintTokens({ client_id: client.client_id, scope: 'mcp', upstash_url: null, upstash_token: null, backend, sub: 'clerk:x', space });
      await connect({ kind: 'managed', tenant: 't1', agent: 'cursor', workspaceId: 'w1', spaceId: 's1', issuedBy: 'user_a' }, 'ns1');
      await connect({ kind: 'managed', tenant: 't2', agent: 'cursor', workspaceId: 'w1', spaceId: 's1', issuedBy: 'user_a' }, 'ns1');
      const rows = buildAppRows(await listSpaceApps(viewer('user_a', true)));
      assert.equal(rows.length, 1);
      assert.equal(rows[0].name, 'Cursor');
      assert.equal(rows[0].usedAt, null, 'a token is not a call');
      assert.ok(Math.abs(rows[0].connectedAt - Date.now()) < 60_000, 'seconds become milliseconds');
      assert.deepEqual(Object.keys(rows[0]).sort(), ['agent', 'connectedAt', 'icon', 'id', 'name', 'usedAt']);
      __setRedisForTests(async () => { throw new Error('down'); });
      await assert.rejects(listSpaceApps(viewer('user_a', true)), /down/);
    } finally {
      __setRedisForTests(null);
    }
  });
  assert.notEqual(FLEET_OWNER, 't1');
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
