import { test, expect } from '@playwright/test';

test('each workday shows its own conversation and app view, by mouse or keyboard', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await page.getByRole('tab', { name: /Restaurants/ }).click();
  await expect(page.locator('#case-content')).toContainText('service brief');
  await expect(page.locator('#dashboard-title')).toHaveText('Restaurant operations');
  await expect(page.locator('#dashboard-shot')).toHaveAttribute('src', /restaurant\.jpg$/);
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('tab', { name: /Salespeople/ })).toBeFocused();
  await expect(page.locator('#dashboard-shot')).toHaveAttribute('src', /sales\.jpg$/);
  await expect(page.locator('body')).toHaveJSProperty('scrollWidth', await page.evaluate(() => document.documentElement.clientWidth));
  expect(errors).toEqual([]);
});

test('every agent logo opens a real guide', async ({ page }) => {
  await page.goto('/');
  const links = await page.locator('#connect a[href^="/agents/"]').evaluateAll(as => as.map(a => a.getAttribute('href')));
  expect(links.length).toBe(8);
  for (const link of links) expect((await page.request.get(link)).status(), link).toBe(200);
});

const closed = page => page.route('**/api/invites', route => route.fulfill({ json: { open: false } }));

test('Start free reaches the form, checks the email, and sends the request', async ({ page }) => {
  await closed(page);
  let submitted;
  await page.route('**/api/onboarding/waitlist', route => {
    submitted = route.request().postDataJSON();
    return route.fulfill({ json: { ok: true } });
  });
  await page.goto('/');
  await page.locator('#floo-root').getByRole('link', { name: 'Start free' }).first().click();
  await expect(page.getByLabel('Email', { exact: true })).toBeInViewport({ timeout: 10000 });
  await page.getByRole('button', { name: 'Request an invite' }).click();
  await expect(page.locator('#early-access-email-error')).toBeVisible();
  expect(submitted).toBeUndefined();
  await page.getByLabel('Email', { exact: true }).fill('homepage-test@example.com');
  await page.getByRole('button', { name: 'Request an invite' }).click();
  await expect(page.locator('#early-access-success')).toContainText('Check your email');
  expect(submitted.email).toBe('homepage-test@example.com');
});

test('the form gives way to account creation only when signup is open', async ({ page }) => {
  await page.route('**/api/invites', route => route.fulfill({ json: { open: true } }));
  await page.goto('/');
  await expect(page.locator('#early-access').getByRole('link', { name: 'Create your space' })).toHaveAttribute('href', '/app');
  await expect(page.locator('#early-access-form')).toBeHidden();
  await expect(page.getByText('Open your space when your invite arrives')).toBeHidden();
});

test('reduced motion shows every scene still, with video controls', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.locator('html')).toHaveClass(/ls-still/);
  await expect(page.locator('#ls-video')).toHaveJSProperty('controls', true);
  expect(await page.locator('#ls-video').evaluate(v => v.paused)).toBe(true);
});

test('a saved dark theme does not change the homepage', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('lm-app-theme', 'midnight'));
  await page.goto('/');
  await expect(page.locator('#site-menu')).toBeAttached();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

test('answering the sample request changes the card and the log, and can be shown again', async ({ page }) => {
  await page.goto('/');
  const ask = page.locator('#ls-ask'), log = page.locator('.ls-room ol li');
  await expect(log).toHaveCount(3);
  await ask.getByRole('button', { name: 'Approve' }).click();
  await expect(ask).toHaveAttribute('data-state', 'approved');
  await expect(log.first()).toContainText('Approved');
  await ask.getByRole('button', { name: 'Show again' }).click();
  await expect(log).toHaveCount(3);
  await ask.getByRole('button', { name: 'Not yet' }).click();
  await expect(log.first()).toContainText('Not yet');
});
