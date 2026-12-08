import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryRedis } from '../src/lib/memory-redis.mjs';
import { authorizeSpace, createSpace, createWorkspace, removeMembership, setMembership, WorkspaceError } from '../src/http/workspaces.mjs';
import { createWorkspaceAgentKey } from '../src/http/workspace-agent-keys.mjs';
import { oauthRedis, withEnv, mockReq, mockRes, TEST_KEK_HEX, consentSession, callbackOf } from './oauth-helpers.mjs';

const owner = 'user_owner00000001';
const member = 'user_member0000001';
const viewer = 'user_viewer0000001';
const admin = 'user_admin00000001';
const outsider = 'user_nogrant000001';
const DASH = { LOGMEM_CUSTOMER_DASHBOARD: '1', LOGMEM_MANAGED: '1', LOGMEM_OAUTH_KEK: TEST_KEK_HEX, VERCEL_ENV: undefined };
const AUTH_ENV = { VERCEL_ENV: 'production', LOGMEM_CUSTOMER_REDIS_URI: 'rediss://test:pass@203.0.113.9:6380', LOGMEM_OAUTH_KEK: TEST_KEK_HEX, LOGMEM_ISSUER: 'https://logmem.test' };

function grant(role, canApprove = false) {
  return { role, canApprove };
}

async function business() {
  const redis = createMemoryRedis();
  const deps = { redis };
  const { workspace: w, space: s } = await createWorkspace({ userId: owner, name: 'HomeGauge', firstSpaceName: 'Ops', requestId: 'create-001' }, deps);
  const other = await createSpace({ userId: owner, workspaceId: w.id, name: 'Private', requestId: 'space-002' }, deps);
  return { redis, deps, w, s, other: other.space };
}

test('connect-agent allows a scoped editor and a read-only viewer', async () => {
  const { deps, w, s, other } = await business();
  await setMembership({ actorId: owner, workspaceId: w.id, userId: member, role: 'member', spaces: { [s.id]: grant('editor') }, allSpaces: false, requestId: 'member-001' }, deps);
  await setMembership({ actorId: owner, workspaceId: w.id, userId: viewer, role: 'viewer', spaces: { [s.id]: grant('viewer'), [other.id]: grant('viewer') }, allSpaces: false, requestId: 'viewer-001' }, deps);
  await setMembership({ actorId: owner, workspaceId: w.id, userId: admin, role: 'admin', spaces: { [other.id]: grant('editor') }, allSpaces: false, requestId: 'admin-0001' }, deps);

  const allowed = await authorizeSpace({ userId: member, workspaceId: w.id, spaceId: s.id, action: 'connect-agent' }, deps);
  assert.equal(allowed.space.id, s.id);
  assert.equal(allowed.permissions.write, true);
  await assert.rejects(
    authorizeSpace({ userId: member, workspaceId: w.id, spaceId: s.id, action: 'manage-connections' }, deps),
    (e) => e instanceof WorkspaceError && e.status === 403,
  );
  await assert.rejects(
    createWorkspaceAgentKey({ userId: member, workspaceId: w.id, spaceId: s.id, agent: 'codex', requestId: 'key-member1' }, deps),
    (e) => e.status === 403,
  );
  const view = await authorizeSpace({ userId: viewer, workspaceId: w.id, spaceId: s.id, action: 'connect-agent' }, deps);
  assert.equal(view.space.id, s.id);
  assert.equal(view.permissions.write, false);
  await assert.rejects(
    authorizeSpace({ userId: viewer, workspaceId: w.id, spaceId: s.id, action: 'manage-connections' }, deps),
    (e) => e instanceof WorkspaceError && e.status === 403,
  );
  await assert.rejects(
    createWorkspaceAgentKey({ userId: viewer, workspaceId: w.id, spaceId: s.id, agent: 'codex', requestId: 'key-viewer1' }, deps),
    (e) => e.status === 403,
  );
  await assert.rejects(
    authorizeSpace({ userId: member, workspaceId: w.id, spaceId: other.id, action: 'connect-agent' }, deps),
    (e) => e instanceof WorkspaceError && e.status === 404 && e.code === 'not_found',
  );
  await assert.rejects(
    authorizeSpace({ userId: admin, workspaceId: w.id, spaceId: s.id, action: 'connect-agent' }, deps),
    (e) => e instanceof WorkspaceError && e.status === 404 && e.code === 'not_found',
  );
  assert.equal((await authorizeSpace({ userId: admin, workspaceId: w.id, spaceId: other.id, action: 'connect-agent' }, deps)).space.id, other.id);
});

test('a contributor with an editor grant can connect and still cannot manage connections', async () => {
  const { deps, w, s } = await business();
  await setMembership({ actorId: owner, workspaceId: w.id, userId: member, role: 'contributor', spaces: { [s.id]: grant('editor') }, allSpaces: false, requestId: 'contrib-01' }, deps);
  assert.equal((await authorizeSpace({ userId: member, workspaceId: w.id, spaceId: s.id, action: 'connect-agent' }, deps)).person, `human:${member}`);
  await assert.rejects(
    authorizeSpace({ userId: member, workspaceId: w.id, spaceId: s.id, action: 'manage-connections' }, deps),
    (e) => e.status === 403,
  );
});

async function authorizeAs(redis, userId) {
  const { __setRedisForTests, registerClient } = await import('../api/oauth/_lib/storage.mjs');
  const { default: authorize, __setManagedDepsForTests } = await import('../api/oauth/authorize.mjs');
  __setRedisForTests(redis);
  __setManagedDepsForTests({ ready: () => true, redis: () => redis, session: async () => ({ status: 'signed-in', userId, email: 'member@example.com' }) });
  const client = await registerClient({ client_name: 'Codex', redirect_uris: ['https://app.example/cb'], token_endpoint_auth_method: 'none' });
  const query = { response_type: 'code', client_id: client.client_id, redirect_uri: 'https://app.example/cb', code_challenge: 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM', code_challenge_method: 'S256', state: 'test', scope: 'mcp' };
  return { authorize, query, restore() { __setManagedDepsForTests(null); __setRedisForTests(null); } };
}

test('oauth consent lists every visible space and only an editor grant can approve', async () => {
  const redis = oauthRedis();
  await withEnv(DASH, async () => {
    const { workspace: w, space: s } = await createWorkspace({ userId: owner, name: 'HomeGauge', firstSpaceName: 'Ops', requestId: 'create-001' }, { redis });
    const other = await createSpace({ userId: owner, workspaceId: w.id, name: 'Archive notes', requestId: 'space-002' }, { redis });
    await setMembership({
      actorId: owner, workspaceId: w.id, userId: member, role: 'member', allSpaces: false, requestId: 'member-001',
      spaces: { [s.id]: grant('editor'), [other.space.id]: grant('viewer') },
    }, { redis });
    const session = await authorizeAs(redis, member);
    try {
      const get = mockRes();
      await session.authorize(mockReq({ url: '/api/oauth/authorize?' + new URLSearchParams(session.query) }), get);
      assert.equal(get.statusCode, 200, get.body);
      assert.match(get.body, /HomeGauge/);
      assert.match(get.body, new RegExp(`<option value="${w.id}/${s.id}">`));
      assert.match(get.body, new RegExp(`<option value="${w.id}/${other.space.id}">[^<]*read-only`));
      assert.doesNotMatch(get.body, new RegExp(`<option value="${w.id}/${other.space.id}" disabled`));
      assert.match(get.body, /read-only/);
      assert.doesNotMatch(get.body, /Create a LogMem workspace first/);
      const cookie = String(get.getHeader('set-cookie')).split(';')[0];
      const csrf = String(get.body).match(/name="csrf_token" value="([^"]+)"/)[1];
      const post = mockRes();
      await session.authorize(mockReq({ method: 'POST', url: '/api/oauth/authorize', headers: { cookie }, body: { ...session.query, action: 'approve', csrf_token: csrf, spaceChoice: `${w.id}/${s.id}` } }), post);
      assert.equal(post.statusCode, 200, post.body);
      const { consumeAuthCode } = await import('../api/oauth/_lib/storage.mjs');
      const record = await consumeAuthCode(callbackOf(post).searchParams.get('code'));
      assert.equal(record.backend.issuedBy, member);
      assert.equal(record.space, s.namespace);
      assert.match(record.scope, /logmem:write/);
      const readOnly = mockRes();
      await session.authorize(mockReq({ method: 'POST', url: '/api/oauth/authorize', headers: { cookie }, body: { ...session.query, action: 'approve', csrf_token: csrf, spaceChoice: `${w.id}/${other.space.id}` } }), readOnly);
      assert.equal(readOnly.statusCode, 200, readOnly.body);
      const { consumeAuthCode: take } = await import('../api/oauth/_lib/storage.mjs');
      const viewRecord = await take(callbackOf(readOnly).searchParams.get('code'));
      assert.equal(viewRecord.scope, 'logmem:read');
      assert.doesNotMatch(viewRecord.scope, /logmem:write/);
    } finally {
      session.restore();
    }
  });
});

test('a viewer can select the space and the screen says the connection is read-only', async () => {
  const redis = oauthRedis();
  await withEnv(DASH, async () => {
    const { workspace: w, space: s } = await createWorkspace({ userId: owner, name: 'HomeGauge', firstSpaceName: 'Ops', requestId: 'create-001' }, { redis });
    await setMembership({ actorId: owner, workspaceId: w.id, userId: viewer, role: 'viewer', spaces: { [s.id]: grant('viewer') }, allSpaces: false, requestId: 'viewer-001' }, { redis });
    const session = await authorizeAs(redis, viewer);
    try {
      const { res } = await consentSession(session.authorize, session.query);
      assert.match(res.body, /Ops/);
      assert.match(res.body, /read-only/);
      assert.doesNotMatch(res.body, new RegExp(`<option value="${w.id}/${s.id}" disabled`));
      assert.doesNotMatch(res.body, /Create a LogMem workspace first/);
      const cookie = String(res.getHeader('set-cookie')).split(';')[0];
      const csrf = String(res.body).match(/name="csrf_token" value="([^"]+)"/)[1];
      const post = mockRes();
      await session.authorize(mockReq({ method: 'POST', url: '/api/oauth/authorize', headers: { cookie }, body: { ...session.query, action: 'approve', csrf_token: csrf, spaceChoice: `${w.id}/${s.id}` } }), post);
      assert.equal(post.statusCode, 200, post.body);
      const { consumeAuthCode } = await import('../api/oauth/_lib/storage.mjs');
      const record = await consumeAuthCode(callbackOf(post).searchParams.get('code'));
      assert.equal(record.scope, 'logmem:read', 'a write request from a viewer is stored as read-only');
      assert.equal(record.backend.issuedBy, viewer);
    } finally {
      session.restore();
    }
  });
});

test('a signed-in member with no space grant is not told to create a workspace', async () => {
  const redis = oauthRedis();
  await withEnv(DASH, async () => {
    const { workspace: w, space: s } = await createWorkspace({ userId: owner, name: 'HomeGauge', firstSpaceName: 'Ops', requestId: 'create-001' }, { redis });
    await setMembership({ actorId: owner, workspaceId: w.id, userId: outsider, role: 'member', spaces: {}, allSpaces: false, requestId: 'member-none' }, { redis });
    const session = await authorizeAs(redis, outsider);
    try {
      const get = mockRes();
      await session.authorize(mockReq({ url: '/api/oauth/authorize?' + new URLSearchParams(session.query) }), get);
      assert.equal(get.statusCode, 403, get.body);
      assert.match(get.body, /editor access/);
      assert.doesNotMatch(get.body, /Create a LogMem workspace first/);
      assert.doesNotMatch(get.body, /Ops/);
      const post = mockRes();
      await session.authorize(mockReq({ method: 'POST', url: '/api/oauth/authorize', headers: { cookie: 'lm_oauth_csrf=nope' }, body: { ...session.query, action: 'approve', csrf_token: 'nope', spaceChoice: `${w.id}/${s.id}` } }), post);
      assert.notEqual(post.statusCode, 200);
      assert.doesNotMatch(String(post.body), /data-callback/);
    } finally {
      session.restore();
    }
  });
});

async function captureLogs(fn) {
  const lines = [];
  const orig = console.log;
  console.log = (...args) => { lines.push(args.map(String).join(' ')); };
  try {
    return { result: await fn(), lines };
  } finally {
    console.log = orig;
  }
}

function refusal(lines, reason) {
  const rec = lines.map((line) => { try { return JSON.parse(line); } catch { return null; } }).find((row) => row?.route === 'auth.connection' && row?.reason === reason);
  assert.ok(rec, `expected a log with reason ${reason}, got ${lines.join('\n')}`);
  return rec;
}

test('a member token stops after the space grant is removed and after they leave', async () => {
  const redis = oauthRedis();
  await withEnv({ ...DASH, ...AUTH_ENV }, async () => {
    const { __setRedisForTests, registerClient, mintTokens } = await import('../api/oauth/_lib/storage.mjs');
    const { workspaceGrantActive } = await import('../src/http/workspace-agent-keys.mjs');
    const { resolveAuth } = await import('../src/http/auth.mjs');
    __setRedisForTests(redis);
    try {
      const { workspace: w, space: s } = await createWorkspace({ userId: owner, name: 'HomeGauge', firstSpaceName: 'Ops', requestId: 'create-001' }, { redis });
      await setMembership({ actorId: owner, workspaceId: w.id, userId: member, role: 'member', spaces: { [s.id]: grant('editor') }, allSpaces: false, requestId: 'member-001' }, { redis });
      const client = await registerClient({ client_name: 'Codex', redirect_uris: ['https://app.example/cb'], token_endpoint_auth_method: 'none' });
      const backend = { kind: 'managed', tenant: w.tenantId, agent: 'codex', workspaceId: w.id, spaceId: s.id, issuedBy: member };
      const rec = { space: s.namespace, backend };
      assert.equal(await workspaceGrantActive(rec, { redis }), true);
      const tok = await mintTokens({ client_id: client.client_id, scope: 'mcp', upstash_url: null, upstash_token: null, backend, sub: `clerk:${member}`, space: s.namespace });
      const check = () => resolveAuth({ headers: { host: 'logmem.test', authorization: `Bearer ${tok.access_token}` } }, {}, process.env, { workspaceRedis: redis });
      const live = await check();
      assert.equal(live.source, 'managed');
      assert.equal(live.issuedBy, member);
      assert.equal(live.space, s.namespace);
      assert.ok(live.scopes.includes('logmem:write'));

      await setMembership({ actorId: owner, workspaceId: w.id, userId: member, role: 'member', spaces: { [s.id]: grant('viewer') }, allSpaces: false, requestId: 'member-view' }, { redis });
      assert.equal(await workspaceGrantActive(rec, { redis }), true);
      const demoted = await check();
      assert.equal(demoted.source, 'managed');
      assert.deepEqual(demoted.scopes, ['logmem:read']);
      assert.equal(demoted.readOnly, true);

      await setMembership({ actorId: owner, workspaceId: w.id, userId: member, role: 'member', spaces: {}, allSpaces: false, requestId: 'member-strip' }, { redis });
      const stripped = await captureLogs(check);
      assert.equal(stripped.result.source, 'none');
      assert.equal(stripped.result.reason, 'space_removed');
      assert.match(stripped.result.hint, /space/);
      const strippedLog = refusal(stripped.lines, 'space_removed');
      assert.equal(JSON.stringify(strippedLog).includes(tok.access_token), false);
      assert.equal(JSON.stringify(strippedLog).includes(member), false);

      await removeMembership({ actorId: owner, workspaceId: w.id, userId: member, requestId: 'remove-001' }, { redis });
      const gone = await captureLogs(check);
      assert.equal(gone.result.source, 'none');
      assert.equal(gone.result.reason, 'issuer_not_member');
      assert.match(gone.result.hint, /no longer a member/);
      const goneLog = refusal(gone.lines, 'issuer_not_member');
      assert.equal(JSON.stringify(goneLog).includes(tok.access_token), false);
      assert.equal(JSON.stringify(goneLog).includes('@'), false);
      assert.equal(await workspaceGrantActive(rec, { redis }), false);
    } finally {
      __setRedisForTests(null);
    }
  });
});

test('a member sees and disconnects only the connections they issued', async () => {
  const redis = oauthRedis();
  await withEnv({ ...DASH, ...AUTH_ENV }, async () => {
    const { __setRedisForTests, registerClient, mintTokens, listManagedApps } = await import('../api/oauth/_lib/storage.mjs');
    const { createCustomerDashboard } = await import('../src/http/customer-dashboard.mjs');
    __setRedisForTests(redis);
    try {
      const { workspace: w, space: s } = await createWorkspace({ userId: owner, name: 'HomeGauge', firstSpaceName: 'Ops', requestId: 'create-001' }, { redis });
      await setMembership({ actorId: owner, workspaceId: w.id, userId: member, role: 'member', spaces: { [s.id]: grant('editor') }, allSpaces: false, requestId: 'member-001' }, { redis });
      await setMembership({ actorId: owner, workspaceId: w.id, userId: viewer, role: 'viewer', spaces: { [s.id]: grant('viewer') }, allSpaces: false, requestId: 'viewer-001' }, { redis });
      const client = await registerClient({ client_name: 'Codex', redirect_uris: ['https://app.example/cb'], token_endpoint_auth_method: 'none' });
      const connect = (userId, agent) => mintTokens({
        client_id: client.client_id, scope: 'mcp', upstash_url: null, upstash_token: null,
        backend: { kind: 'managed', tenant: w.tenantId, agent, workspaceId: w.id, spaceId: s.id, issuedBy: userId },
        sub: `clerk:${userId}`, space: s.namespace,
      });
      await connect(member, 'codex');
      await connect(owner, 'claude');
      const apps = await listManagedApps(w.tenantId);
      const mine = apps.find((a) => a.issuedBy === member);
      const theirs = apps.find((a) => a.issuedBy === owner);
      const dash = (userId) => createCustomerDashboard({ redis, session: async () => ({ status: 'signed-in', userId }) });
      const headers = { 'x-logmem-viewer': 'customer' };
      const read = async (userId) => {
        const res = mockRes();
        await dash(userId)(mockReq({ url: `/api/connections?workspaceId=${w.id}&spaceId=${s.id}`, headers }), res);
        return { status: res.statusCode, body: res.body ? JSON.parse(res.body) : null, raw: res.body };
      };
      const memberList = await read(member);
      assert.equal(memberList.status, 200, memberList.raw);
      assert.deepEqual(memberList.body.apps.map((a) => a.agent), ['codex']);
      assert.deepEqual(memberList.body.keys, []);
      assert.equal(JSON.stringify(memberList.body).includes('claude'), false);
      const ownerList = await read(owner);
      assert.equal(ownerList.status, 200, ownerList.raw);
      assert.deepEqual(ownerList.body.apps.map((a) => a.agent).sort(), ['claude', 'codex']);
      const viewerList = await read(viewer);
      assert.equal(viewerList.status, 200, viewerList.raw);
      assert.deepEqual(viewerList.body.apps, []);
      assert.deepEqual(viewerList.body.keys, []);
      assert.equal(JSON.stringify(viewerList.body).includes('claude'), false);
      const keys = mockRes();
      await dash(member)(mockReq({ url: `/api/agent-keys?workspaceId=${w.id}&spaceId=${s.id}`, headers }), keys);
      assert.equal(keys.statusCode, 403);

      const post = async (userId, fid) => {
        const res = mockRes();
        await dash(userId)(mockReq({
          method: 'POST', url: '/api/connections',
          headers: { ...headers, origin: 'https://logmem.test', 'x-logmem-intent': 'connections' },
          body: { workspaceId: w.id, spaceId: s.id, action: 'disconnect', fid },
        }), res);
        return { status: res.statusCode, body: res.body ? JSON.parse(res.body) : null, raw: res.body };
      };
      const blocked = await post(member, theirs.fid);
      assert.equal(blocked.status, 404, blocked.raw);
      assert.equal((await listManagedApps(w.tenantId)).some((a) => a.fid === theirs.fid), true);
      const dropped = await post(member, mine.fid);
      assert.equal(dropped.status, 200, dropped.raw);
      assert.equal(dropped.body.disconnected, true);
      assert.equal((await listManagedApps(w.tenantId)).some((a) => a.issuedBy === member), false);
      assert.equal((await listManagedApps(w.tenantId)).some((a) => a.fid === theirs.fid), true);
    } finally {
      __setRedisForTests(null);
    }
  });
});

test('a viewer token is read-only, refuses writes, and dies when the viewer is removed', async () => {
  const redis = oauthRedis();
  await withEnv({ ...DASH, ...AUTH_ENV }, async () => {
    const { __setRedisForTests, registerClient, mintTokens } = await import('../api/oauth/_lib/storage.mjs');
    const { resolveAuth } = await import('../src/http/auth.mjs');
    const { buildManaged, insufficientScope, rejectInsufficientScope } = await import('../api/mcp.mjs');
    const { createLogmem } = await import('../src/server.mjs');
    const { grantScope } = await import('../src/http/workspace-agent-keys.mjs');
    __setRedisForTests(redis);
    try {
      const { workspace: w, space: s } = await createWorkspace({ userId: owner, name: 'HomeGauge', firstSpaceName: 'Ops', requestId: 'create-001' }, { redis });
      await setMembership({ actorId: owner, workspaceId: w.id, userId: viewer, role: 'viewer', spaces: { [s.id]: grant('viewer') }, allSpaces: false, requestId: 'viewer-001' }, { redis });
      const client = await registerClient({ client_name: 'Codex', redirect_uris: ['https://app.example/cb'], token_endpoint_auth_method: 'none' });
      const backend = { kind: 'managed', tenant: w.tenantId, agent: 'codex', workspaceId: w.id, spaceId: s.id, issuedBy: viewer };
      const requested = 'logmem:read logmem:write';
      assert.equal(await grantScope({ space: s.namespace, backend, scope: requested }, requested, { redis }), 'logmem:read');
      const tok = await mintTokens({ client_id: client.client_id, scope: requested, upstash_url: null, upstash_token: null, backend, sub: `clerk:${viewer}`, space: s.namespace });
      const check = () => resolveAuth({ headers: { host: 'logmem.test', authorization: `Bearer ${tok.access_token}` } }, {}, process.env, { workspaceRedis: redis });
      const auth = await check();
      assert.equal(auth.source, 'managed');
      assert.deepEqual(auth.scopes, ['logmem:read']);
      assert.equal(auth.readOnly, true);
      const defs = createLogmem({ redis: async () => null, space: s.namespace, sessionId: 'list' }).listTools();
      const call = (name) => ({ method: 'tools/call', params: { name } });
      assert.equal(insufficientScope(auth, call('logmem_brief'), defs), false);
      assert.equal(insufficientScope(auth, call('logmem_note'), defs), true);
      const lm = await buildManaged({ redis, auth, sessionId: 'codex.s1' });
      const brief = await lm.callTool('logmem_brief', {});
      assert.equal(brief.structuredContent.ok, true);
      const res = mockRes();
      const logged = await captureLogs(() => rejectInsufficientScope(res, mockReq({ headers: { host: 'logmem.test' } }), auth, call('logmem_note'), defs));
      assert.equal(logged.result, true);
      assert.equal(res.statusCode, 403);
      const body = JSON.parse(res.body);
      assert.equal(body.error, 'insufficient_scope');
      assert.match(body.hint, /read-only/);
      assert.equal(body.reason, 'viewer_read_only');
      const line = logged.lines.map((entry) => { try { return JSON.parse(entry); } catch { return null; } }).find((row) => row?.reason === 'viewer_read_only');
      assert.ok(line);
      assert.equal(JSON.stringify(line).includes(tok.access_token), false);
      assert.equal(JSON.stringify(line).includes('@'), false);
      await removeMembership({ actorId: owner, workspaceId: w.id, userId: viewer, requestId: 'remove-viewer' }, { redis });
      const gone = await check();
      assert.equal(gone.source, 'none');
      assert.equal(gone.reason, 'issuer_not_member');
    } finally {
      __setRedisForTests(null);
    }
  });
});
