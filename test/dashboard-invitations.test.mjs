// The Next.js invitation screen: the token leaves the address, and the workspace checks still decide.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createMemoryRedis } from '../src/lib/memory-redis.mjs';
import { createWorkspace, listSpaces } from '../src/http/workspaces.mjs';
import { createInvitation, revokeInvitation } from '../src/http/workspace-invites.mjs';
import { inviteHandoff, renewHref, safeRenewTarget, safeReturnTo } from '../apps/dashboard/lib/server/routes.mjs';
import { joinWithInvitation, readInvitation } from '../apps/dashboard/lib/server/invitation.mjs';

const OWNER = 'user_owner00000001';
const guest = { userId: 'user_teammate00001', email: 'team@example.com' };
const TOKEN = 'lmi_' + 'a'.repeat(43);

async function setup() {
  let clock = 1_000_000;
  const deps = { redis: createMemoryRedis(), now: () => clock };
  const { workspace, space } = await createWorkspace({ userId: OWNER, name: 'Business', firstSpaceName: 'Ops', requestId: 'create-001' }, deps);
  const invite = await createInvitation({
    actorId: OWNER, workspaceId: workspace.id, email: 'Team@example.com', role: 'member',
    spaces: { [space.id]: { role: 'editor', canApprove: false } }, requestId: 'invite-001',
  }, deps);
  return { deps, workspace, space, invite, setClock: (v) => { clock = v; } };
}

test('only an invitation link is taken over, and a bad token is dropped', () => {
  const of = (url) => { const u = new URL(url, 'https://app.example.com'); return inviteHandoff(u.pathname, u.searchParams); };
  assert.deepEqual(of(`/select-space?invite=${TOKEN}`), { token: TOKEN });
  assert.deepEqual(of('/select-space?invite=lmi_short'), { token: null });
  assert.deepEqual(of(`/select-space?invite=${TOKEN}%0d%0aset-cookie:x`), { token: null });
  assert.equal(of('/select-space?create=1'), null);
  assert.equal(of(`/space/ops/today?invite=${TOKEN}`), null);
  assert.equal(of(`/api/invitations?invite=${TOKEN}`), null);
});

test('sign-in and renewal return to the invitation page, and to no other new address', () => {
  assert.equal(safeReturnTo('/invite'), '/invite');
  assert.equal(safeRenewTarget('/invite'), '/invite');
  assert.equal(renewHref('/invite'), '/renew?returnTo=%2Finvite');
  for (const bad of ['/invite/', '/invite/x', `/invite?invite=${TOKEN}`, '//invite', '/invite//evil.example', 'https://evil.example/invite', '/invite#x', '/invite\n']) {
    assert.equal(safeReturnTo(bad), '/select-space', bad);
    assert.equal(safeRenewTarget(bad), '/select-space', bad);
  }
});

test('the invited person sees the invitation, joins once, and a repeat is safe', async () => {
  const { deps, workspace, space, invite } = await setup();
  const shown = await readInvitation(guest, invite.token, deps);
  assert.deepEqual({ name: shown.workspaceName, role: shown.role, spaces: shown.spaces.map((s) => s.name) }, { name: 'Business', role: 'member', spaces: ['Ops'] });
  assert.equal((await joinWithInvitation(guest, invite.token, deps)).selected.spaceId, space.id);
  assert.equal((await joinWithInvitation(guest, invite.token, deps)).accepted, true);
  assert.equal((await listSpaces({ userId: guest.userId, workspaceId: workspace.id }, deps)).length, 1);
  assert.equal(await readInvitation(guest, invite.token, deps), null, 'a used invitation does not open again');
  await assert.rejects(joinWithInvitation({ ...guest, userId: 'user_other000000001' }, invite.token, deps), { status: 404 });
});

test('expired, revoked, wrong-account and missing invitations do not open and add no member', async () => {
  const cases = {
    expired: async (s) => s.setClock(1_000_000 + 7 * 86400000),
    revoked: (s) => revokeInvitation({ actorId: OWNER, workspaceId: s.workspace.id, invitationId: s.invite.id, requestId: 'revoke-001' }, s.deps),
    'wrong account': async (s) => { s.who = { ...guest, email: 'other@example.com' }; },
    'no token': async (s) => { s.invite = { token: undefined }; },
  };
  for (const [name, change] of Object.entries(cases)) {
    const s = await setup();
    await change(s);
    const who = s.who || guest;
    assert.equal(await readInvitation(who, s.invite.token, s.deps), null, name);
    await assert.rejects(joinWithInvitation(who, s.invite.token, s.deps), { status: 404 }, name);
    await assert.rejects(listSpaces({ userId: guest.userId, workspaceId: s.workspace.id }, s.deps), undefined, name);
  }
});

test('a storage failure is not shown as a bad invitation', async () => {
  const { deps, invite } = await setup();
  const redis = async (cmd, key, ...rest) => {
    if (cmd === 'GET' && String(key).startsWith('lm:workspace:invite:')) throw new Error('storage down');
    return deps.redis(cmd, key, ...rest);
  };
  await assert.rejects(readInvitation(guest, invite.token, { ...deps, redis }), /storage down/);
});

test('the proxy takes the token before Clerk, and the route takes no token from the browser', () => {
  const proxy = readFileSync('apps/dashboard/proxy.ts', 'utf8');
  assert.ok(proxy.indexOf('inviteHandoff(req') < proxy.indexOf('return withClerk(req'));
  assert.match(proxy, /httpOnly: true/);
  const route = readFileSync('apps/dashboard/app/api/invitations/route.ts', 'utf8');
  assert.match(route, /requireIntent\(/);
  assert.match(route, /requireSession\(/);
  assert.doesNotMatch(route, /req\.(json|text|url)/);
});
