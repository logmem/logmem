// paid-funnel.spec.mjs — Start Pro carries an intent to the billing banner and
// Continue reaches Square checkout. Session and checkout are faked in-process:
// no account, no purchase, no LOGMEM_SIGNUP_OPEN change.
import { test, expect } from '@playwright/test';
import { createMemoryRedis } from '../src/lib/memory-redis.mjs';
import { createHandler as sessionHandler } from '../api/session.mjs';
import { createHandler as billingHandler } from '../api/billing.mjs';
import { createCustomerDashboard } from '../src/http/customer-dashboard.mjs';
import { createWorkspace } from '../src/http/workspaces.mjs';
import { mockRes } from '../test/oauth-helpers.mjs';

const USER = 'user_PaidFunnel001';
const EMAIL = 'funnel@example.test';

async function signedInBackend(context, { checkout } = {}) {
  const redis = createMemoryRedis();
  await createWorkspace({ userId: USER, name: 'Funnel Business', firstSpaceName: 'Operations', requestId: 'funnel-create-001' }, { redis });
  const env = { LOGMEM_CUSTOMER_DASHBOARD: '1' };
  const session = sessionHandler({ redis, env, session: async () => ({ status: 'signed-in', userId: USER, email: EMAIL, sessionId: 'funnel-session' }) });
  const customer = createCustomerDashboard({ redis, env });
  const billing = billingHandler({ redis, env, session: async () => ({ status: 'signed-in', userId: USER, email: EMAIL, sessionId: 'funnel-session' }) });
  await context.route('**/api/**', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.pathname === '/api/billing/square/checkout') {
      if (!checkout) return route.fulfill({ status: 404, contentType: 'application/json', body: '{"error":"not_mocked"}' });
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(checkout()) });
    }
    const handler = url.pathname === '/api/session' ? session : url.pathname === '/api/billing' ? billing : customer;
    const res = mockRes();
    await handler({ url: url.pathname + url.search, method: req.method(), headers: { ...req.headers(), host: url.host }, query: Object.fromEntries(url.searchParams), body: req.method() === 'POST' ? await req.postDataJSON() : undefined }, res);
    await route.fulfill({ status: res.statusCode, headers: res.headers, body: String(res.body || '') });
  });
  return redis;
}

test('Start Pro keeps the intent through sign-in and lands on billing with a checkout banner', async ({ page }) => {
  await page.route('**/api/session*', (route) =>
    route.fulfill({ status: 401, contentType: 'application/json', body: '{"error":"sign_in_required"}' }),
  );
  await page.goto('/app?upgrade=pro&interval=monthly&utm_source=pricing');
  await expect(page.getByRole('link', { name: 'Sign in or create an account' })).toBeVisible();

  // The intent is stored for 30 minutes and the params leave the address bar.
  const stored = await page.evaluate(() => JSON.parse(sessionStorage.getItem('lm-upgrade-intent')));
  expect(stored.plan).toBe('pro');
  expect(stored.interval).toBe('monthly');
  expect(Date.now() - stored.at).toBeLessThan(30 * 60 * 1000);
  const url = new URL(page.url());
  expect(url.searchParams.has('upgrade')).toBe(false);
  expect(url.searchParams.has('interval')).toBe(false);
  expect(url.searchParams.get('utm_source')).toBe('pricing');

  // The sign-in link comes back to billing, not to the pricing URL.
  const signIn = await page.getByRole('link', { name: 'Sign in or create an account' }).getAttribute('href');
  expect(signIn).toContain('%23%2Faccount%2Fbilling');
  expect(signIn).not.toContain('upgrade');
  expect(signIn).not.toContain('interval');
});

test('a signed-in owner sees the Continue to checkout banner and reaches Square checkout', async ({ page, context }) => {
  let posted = null;
  await signedInBackend(context, {
    checkout: () => ({ url: `${new URL(page.url()).origin}/square-checkout-mock` }),
  });
  context.on('request', (req) => {
    if (req.url().includes('/api/billing/square/checkout')) posted = req.postDataJSON();
  });

  await page.goto('/app?upgrade=pro&interval=monthly');
  await expect(page).toHaveURL(/#\/account\/billing$/);

  const banner = page.getByTestId('upgrade-banner');
  await expect(banner).toBeVisible();
  await expect(banner.getByRole('heading', { name: 'Continue to checkout' })).toBeVisible();
  await expect(banner).toContainText('Pro');
  await expect(banner).toContainText('$49/mo');
  await expect(banner).toContainText('Monthly');

  await banner.getByRole('button', { name: 'Continue to checkout' }).click();
  await expect(page).toHaveURL(/square-checkout-mock/);
  expect(posted).toBeTruthy();
  expect(posted.plan).toBe('pro');
  expect(posted.interval).toBe('monthly');
});

test('a plan outside the allow-list never becomes an intent', async ({ page, context }) => {
  await signedInBackend(context);
  await page.goto('/app?upgrade=free');
  await expect(page).not.toHaveURL(/#\/account\/billing$/);
  await expect(page.getByTestId('upgrade-banner')).toHaveCount(0);
  expect(await page.evaluate(() => sessionStorage.getItem('lm-upgrade-intent'))).toBeNull();
});
