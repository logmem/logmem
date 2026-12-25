import { test, expect } from '@playwright/test';

test('client selection updates the connection guide and conversation example', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  for (const name of ['ChatGPT', 'Claude', 'Codex', 'Cursor', 'Gemini', 'Hermes', 'Muse']) {
    await page.locator('#agent-picker').getByRole('button', { name, exact: true }).click();
    await expect(page.locator('#preview-agent')).toHaveText('Your ' + name);
    await expect(page.locator('#preview-platform')).toContainText(name);
    await expect(page.locator('#setup-prompt')).toContainText(name);
    await expect(page.locator('#preview-note')).toContainText(name);
    await expect(page.locator('#preview-mascot')).toHaveAttribute('alt', name + ' logo');
    await expect(page.locator('#agent-instruction')).toContainText(name);
  }
  await expect(page.getByRole('list', { name: 'Guidance in the starting prompt' })).toBeVisible();
  await expect(page.locator('body')).toHaveJSProperty('scrollWidth', await page.evaluate(() => document.documentElement.clientWidth));
  await page.locator('#connect').scrollIntoViewIfNeeded();
  await page.locator('#connect').screenshot({ path: '/private/tmp/logmem-homepage-setup-' + test.info().project.name + '.png', animations: 'disabled', style: '.nav, .skip-link { visibility: hidden !important; }' });
  expect(errors).toEqual([]);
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

test('pausing the example blocks its handoff and resuming restores it', async ({ page }) => {
  await page.goto('/');
  const toggle = page.getByRole('switch', { name: 'Preview agent access' });
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-checked', 'false');
  await expect(page.locator('#handoff-status')).toHaveText('Handoff blocked in this example');
  await expect(page.locator('#handoff-activity')).toContainText('cannot read');
  await expect(page.locator('.agent-state').first()).toHaveText('Paused');
  await expect(page.locator('#pause-note')).toContainText('No real agent or service changed');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('#handoff-status')).toHaveText('Handoff ready');
  await expect(page.locator('.agent-state').first()).toHaveText('Active');
});
