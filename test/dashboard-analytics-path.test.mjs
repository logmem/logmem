import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { PAGE_PATTERNS, cleanEvent, pagePattern } from '../apps/dashboard/lib/analytics-path.mjs';

const root = new URL('../', import.meta.url);
const APP = new URL('apps/dashboard/app/', root);

test('the list has every page of the app, so a new page must be added', () => {
  const pages = readdirSync(APP, { recursive: true }).map((f) => String(f).replaceAll('\\', '/'))
    .filter((f) => f === 'page.tsx' || f.endsWith('/page.tsx'))
    .map((f) => '/' + f.split('/').slice(0, -1).filter((s) => !s.startsWith('(') && !s.startsWith('[[')).join('/'));
  assert.deepEqual([...PAGE_PATTERNS].sort(), pages.sort());
});

test('a page address gives its pattern and no private text', () => {
  for (const pattern of PAGE_PATTERNS) {
    assert.equal(pagePattern(pattern.replace(/\[\w+\]/g, 'secret-value')), pattern);
  }
  assert.equal(pagePattern('/claim/secret-token/'), '/claim/[token]');
  assert.equal(pagePattern('/sign-in/factor-one'), '/sign-in');
  assert.equal(pagePattern('/space/acme/agents/agent%3Aatlas'), '/space/[space]/agents/[agent]');
  assert.equal(pagePattern('/claim/secret-token/more'), '/other');
  assert.equal(pagePattern(null), '/');
});

test('the event loses its query and fragment, and a bad address sends nothing', () => {
  const event = cleanEvent({ type: 'pageview', url: 'https://app.example/space/acme/recall?q=private+words#part' });
  assert.deepEqual(event, { type: 'pageview', url: 'https://app.example/space/[space]/recall' });
  assert.equal(cleanEvent({ type: 'pageview', url: 'https://app.example/sign-in?redirect_url=%2Fclaim%2Fsecret' }).url, 'https://app.example/sign-in');
  assert.equal(cleanEvent({ type: 'pageview', url: 'not an address' }), null);
});

test('only the clean component loads Vercel Analytics', () => {
  const users = readdirSync(new URL('apps/dashboard/', root), { recursive: true }).map((f) => String(f).replaceAll('\\', '/'))
    .filter((f) => !/(^|\/)(node_modules|\.next)\//.test(f) && /\.(tsx?|mjs)$/.test(f))
    .filter((f) => readFileSync(new URL(`apps/dashboard/${f}`, root), 'utf8').includes('@vercel/analytics'));
  assert.deepEqual(users, ['components/page-analytics.tsx']);
  const source = readFileSync(new URL('apps/dashboard/components/page-analytics.tsx', root), 'utf8');
  assert.match(source, /disableAutoTrack: true/);
  assert.match(source, /beforeSend: \(event\) => cleanEvent\(event\)/);
  assert.match(source, /pageview\(\{ route: pattern, path: pattern \}\)/);
});
