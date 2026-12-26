// The way from the pricing page to a Square checkout in the Next dashboard. No test calls Square.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createMemoryRedis } from '../src/lib/memory-redis.mjs';
import { createWorkspace, readWorkspace, workspaceKey } from '../src/http/workspaces.mjs';
import { createSquareCheckoutLink, SQUARE_INTERVALS, SQUARE_PLANS } from '../src/http/square.mjs';
import { getPlanCatalog } from '../src/http/billing-plans.mjs';
import { suspendUser } from '../src/http/admin-roles.mjs';
import { resolveDashboardViewer } from '../apps/dashboard/lib/server/viewer.mjs';
import { checkoutRefusal, openCheckout } from '../apps/dashboard/lib/server/checkout.mjs';
import { inviteHandoff, safeRenewTarget, safeReturnTo, signInHref, upgradeChoice, upgradeHandoff } from '../apps/dashboard/lib/server/routes.mjs';
import { billingHref, chosenUpgrade, isCheckoutPlan, planPrice, upgradeTargets } from '../apps/dashboard/lib/upgrade-model.mjs';
import { parseUpgradeIntent, UPGRADE_INTERVALS, UPGRADE_PLANS } from '../public/app/upgrade-model.js';

const userId = 'user_owner0000000001';
const env = {
  LOGMEM_CUSTOMER_DASHBOARD: '1', SQUARE_ENV: 'sandbox', SQUARE_ACCESS_TOKEN: 'test-only', SQUARE_LOCATION_ID: 'loc_test', SQUARE_PLAN_PRO_ANNUAL: 'var_pro_annual',
};
const session = { status: 'signed-in', userId, email: 'owner@example.com' };

test('every link of the pricing page leads to its upgrade page', () => {
  const links = [...readFileSync('public/pricing.html', 'utf8').matchAll(/href="(\/app\?upgrade=[^"]+)"/g)].map((m) => m[1].replaceAll('&amp;', '&'));
  assert.ok(links.length > 3);
  for (const link of links) {
    const url = new URL(link, 'https://logmem.test');
    const { plan, interval } = parseUpgradeIntent(url.search);
    assert.equal(upgradeHandoff(url.pathname, url.searchParams), `/upgrade/${plan}/${interval}`, link);
  }
  for (const plan of UPGRADE_PLANS) for (const interval of UPGRADE_INTERVALS) assert.deepEqual(upgradeChoice(`/upgrade/${plan}/${interval}`), { plan, interval });
  assert.deepEqual([UPGRADE_PLANS, UPGRADE_INTERVALS], [[...SQUARE_PLANS], [...SQUARE_INTERVALS]]);
});

test('only known plans pass, and the choice survives sign-in', () => {
  const to = (path) => { const u = new URL(path, 'https://logmem.test'); return upgradeHandoff(u.pathname, u.searchParams); };
  assert.equal(to('/?upgrade=PRO&interval=ANNUAL'), '/upgrade/pro/annual');
  assert.equal(to('/select-space?upgrade=team&interval=weekly'), '/upgrade/team/monthly');
  for (const bad of ['/app', '/app?upgrade=free', '/app?upgrade=../x', '/app?upgrade=pro%0d', '/space/a/today?upgrade=pro', '/app?interval=annual']) assert.equal(to(bad), null, bad);
  assert.equal(safeReturnTo('/upgrade/pro/annual'), '/upgrade/pro/annual');
  assert.equal(safeRenewTarget('/upgrade/pro/annual'), '/upgrade/pro/annual');
  assert.equal(signInHref('/upgrade/pro/annual'), '/sign-in?returnTo=%2Fupgrade%2Fpro%2Fannual');
  for (const bad of ['/upgrade/free/monthly', '/upgrade/pro/annual/x', '/upgrade/pro', '//upgrade/pro/annual', '/upgrade/pro/annual?x=1', '/upgrade/pro/annual\n']) assert.equal(safeRenewTarget(bad), '/select-space', bad);
  assert.equal(inviteHandoff('/app', new URLSearchParams('upgrade=pro')), null);
});

test('the billing page shows the choice and the real price', () => {
  const { plans } = getPlanCatalog();
  const pro = plans.find((p) => p.id === 'pro');
  const source = JSON.parse(readFileSync('cloud/plans.json', 'utf8')).plans.pro;
  assert.equal(planPrice(pro, 'monthly'), `$${source.price_usd_month} a month`);
  assert.equal(planPrice(pro, 'annual'), `$${source.price_usd_year.toLocaleString('en-US')} a year`);
  const params = new URL(billingHref('s1', { plan: 'pro', interval: 'annual' }), 'https://logmem.test').searchParams;
  assert.deepEqual(chosenUpgrade(params, 'free'), { plan: 'pro', interval: 'annual' });
  assert.equal(chosenUpgrade(params, 'pro'), null, 'not for the plan it already has');
  assert.equal(chosenUpgrade(new URLSearchParams('tab=billing'), 'free'), null);
  assert.deepEqual(plans.filter((p) => isCheckoutPlan(p.id)).map((p) => p.id), UPGRADE_PLANS);
});

test('only a manager of a workspace with an active space can pay, and Fleet has no plan', () => {
  const ws = (id, role, more) => ({ id, name: id, role, plan: 'free', spaces: [{ id: `${id}-old`, status: 'archived' }, { id: `${id}-s`, status: 'active' }], ...more });
  assert.deepEqual(
    upgradeTargets([ws('a', 'member'), ws('b', 'owner'), ws('c', 'admin', { spaces: [] }), ws('fleet', 'owner', { isFleetAdmin: true })]).map((t) => [t.id, t.space, t.manages]),
    [['a', 'a-s', false], ['b', 'b-s', true]],
  );
});

test('an archived space is never the page to pay from', () => {
  const [target] = upgradeTargets([{ id: 'a', name: 'a', role: 'owner', spaces: [{ id: 's', status: 'archived' }] }]);
  assert.equal(target.space, null);
});

test('a renewed sign-in keeps the plan, and nothing else, in the settings address', () => {
  for (const kept of ['?tab=billing', '?tab=billing&plan=pro&interval=annual', '?tab=billing&checkout=team']) assert.equal(safeRenewTarget(`/space/s1/settings${kept}`), `/space/s1/settings${kept}`);
  assert.equal(safeRenewTarget('/space/s1/settings?plan=pro&x=//evil.example&interval=annual&tab=billing&_rsc=1'), '/space/s1/settings?tab=billing&plan=pro&interval=annual');
  assert.equal(safeRenewTarget('/space/s1/settings?tab=export&next=//evil.example'), '/space/s1/settings');
  assert.equal(safeRenewTarget('/space/s1/settings?tab=billing&checkout=//evil.example'), '/space/s1/settings?tab=billing');
  assert.equal(safeRenewTarget('/space/../settings?tab=billing'), '/select-space');
});

test('checkout asks Square for the listed price and comes back to this space', async () => {
  const redis = createMemoryRedis();
  const { workspace, space } = await createWorkspace({ userId, name: 'Acme', firstSpaceName: 'Ops', requestId: 'request-1' }, { redis });
  const viewer = await resolveDashboardViewer({ workspaceId: workspace.id, spaceId: space.id, action: 'manage-members' }, { redis, env, session: async () => session });
  const sent = [];
  const fetch = async (url, init) => { sent.push({ url, body: JSON.parse(init.body) }); return { ok: true, json: async () => ({ payment_link: { id: 'p', url: 'https://sandbox.square.link/u/x', order_id: 'o1' } }) }; };
  const open = (body, more = {}, v = viewer) => openCheckout(v, session, { plan: 'pro', interval: 'annual', requestId: 'request-22', ...body }, 'https://dash.logmem.test', { redis, env, fetch, ...more });
  assert.deepEqual(await open({}), { url: 'https://sandbox.square.link/u/x' });
  assert.match(sent[0].url, /squareupsandbox/);
  assert.equal(sent[0].body.idempotency_key, 'request-22');
  assert.equal(sent[0].body.quick_pay.price_money.amount, getPlanCatalog().plans.find((p) => p.id === 'pro').priceUsdYear * 100);
  assert.equal(sent[0].body.checkout_options.redirect_url, `https://dash.logmem.test/space/${space.id}/settings?tab=billing&checkout=pro`);

  const refused = async (body, more, v) => { try { await open(body, more, v); } catch (e) { return checkoutRefusal(e); } return null; };
  assert.equal((await refused({ plan: 'free' })).status, 400);
  assert.equal((await refused({ requestId: undefined })).status, 400);
  assert.equal((await refused({ plan: 'team' })).status, 503, 'a plan with no Square setting');
  assert.equal((await refused({}, { env: {} })).status, 503, 'no Square settings');
  assert.equal((await refused({}, { fetch: async () => ({ ok: false, status: 500 }) })).status, 502);
  assert.equal((await refused({}, {}, { ...viewer, isFleetAdmin: true })).status, 400);
  assert.equal(checkoutRefusal(new Error('x')), null);
  assert.equal(sent.length, 1);

  const { w } = await readWorkspace(redis, workspace.id);
  const save = (more) => redis('SET', workspaceKey(workspace.id), JSON.stringify({ ...w, ...more }));
  for (const more of [{ externalCustomerId: 'c1' }, { externalSubscriptionId: 's1', billingStatus: 'past_due' }]) {
    await save({ plan: 'dev', ...more });
    assert.equal((await refused({})).status, 409, 'no second subscription');
  }
  assert.equal(sent.length, 1);
  await save({ plan: 'free', billingStatus: 'canceled', externalCustomerId: 'c1' });
  assert.ok((await open({})).url, 'a canceled plan can be bought again');
  await suspendUser({ actorId: 'user_admin0000000001', userId, reason: 'test', redis });
  assert.equal((await refused({})).status, 403);
  assert.equal(sent.length, 2, 'no call to Square for a refused request');
});

test('the vanilla checkout still comes back to /app', async () => {
  const redis = createMemoryRedis();
  const { workspace } = await createWorkspace({ userId, name: 'Acme', firstSpaceName: 'Ops', requestId: 'request-1' }, { redis });
  let body;
  const fetch = async (_url, init) => { body = JSON.parse(init.body); return { ok: true, json: async () => ({ payment_link: { url: 'https://sandbox.square.link/u/x' } }) }; };
  await createSquareCheckoutLink({ workspaceId: workspace.id, userId, plan: 'pro', interval: 'annual' }, { redis, env, fetch });
  assert.equal(body.checkout_options.redirect_url, 'https://logmem.si/app?billing=success&plan=pro');
});
