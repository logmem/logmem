import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { createHandler } from '../api/heycatch-config.mjs';
import { renderHomePage } from '../src/site/home/index.mjs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const loader = read('public/heycatch.js');
const flush = () => new Promise((resolve) => setImmediate(resolve));
const vercel = JSON.parse(read('vercel.json'));

function browser(config = { projectKey: 'hck_example' }) {
  const scripts = [], requests = [], inits = [], calls = [];
  const window = {};
  const document = {
    head: { appendChild: (script) => scripts.push(script) },
    createElement: () => ({ remove() {} }),
  };
  const fetch = async (...args) => {
    requests.push(args);
    return { ok: true, json: async () => config };
  };
  vm.runInNewContext(loader, { window, document, fetch, URL, encodeURIComponent });
  function loadSdk() {
    window.logmemHeyCatchReady({
      init: (options) => inits.push(options),
      optOutCapturing: () => calls.push('out'),
      optInCapturing: () => calls.push('in'),
    });
  }
  return { window, requests, scripts, inits, calls, loadSdk };
}

function responseFor(env, method = 'GET') {
  const res = {
    headers: {},
    setHeader(key, value) { this.headers[key] = value; },
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
  createHandler(env)({ method }, res);
  return res;
}

function cspFor(source) {
  const rule = vercel.headers.find((h) => h.source === source);
  return rule?.headers.find((h) => h.key.toLowerCase() === 'content-security-policy')?.value || '';
}

function directive(csp, name) {
  const part = csp.split(';').map((d) => d.trim()).find((d) => d.startsWith(`${name} `));
  return part ? part.split(/\s+/).slice(1) : [];
}

function walkHtml(dir, base = '') {
  const files = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const rel = base ? `${base}/${name}` : name;
    if (statSync(full).isDirectory()) files.push(...walkHtml(full, rel));
    else if (name.endsWith('.html')) files.push(rel);
  }
  return files;
}

test('HeyCatch config: disabled without a project key; never publishes other env', () => {
  for (const key of ['', 'phc_example', 'hck_', 'hck_bad key']) {
    const res = responseFor({ HEYCATCH_PROJECT_KEY: key, OTHER_SECRET: 'example' });
    assert.deepEqual(res.body, { enabled: false });
    assert.equal(res.headers['Cache-Control'], 'no-store');
  }
  assert.deepEqual(responseFor({ HEYCATCH_PROJECT_KEY: ' hck_example ', OTHER_SECRET: 'example' }).body, {
    projectKey: 'hck_example',
  });
  assert.equal(responseFor({}, 'POST').statusCode, 405);
});

test('HeyCatch: no network before consent or after rejection, one module after consent', async () => {
  const b = browser();
  b.window.logmemSetHeyCatchConsent(false);
  await flush();
  assert.equal(b.requests.length, 0);
  assert.equal(b.scripts.length, 0);
  b.window.logmemSetHeyCatchConsent(true);
  b.window.logmemSetHeyCatchConsent(true);
  await flush();
  assert.equal(b.requests.length, 1);
  assert.equal(b.requests[0][0], '/api/heycatch-config');
  assert.equal(b.requests[0][1].credentials, 'omit');
  assert.equal(b.scripts.length, 1);
  assert.equal(b.scripts[0].type, 'module');
  assert.equal(b.scripts[0].src, '/heycatch-sdk.mjs');
  b.loadSdk();
  b.window.logmemSetHeyCatchConsent(true);
  assert.equal(b.inits.length, 1);
  const options = b.inits[0];
  assert.equal(options.projectKey, 'hck_example');
  assert.equal(options.site, 'landing');
  assert.equal(options.requestBatching, false);
  assert.equal(options.apiHost, undefined);
  assert.equal(options.install.framework, 'web');
  b.window.logmemSetHeyCatchConsent(false);
  assert.deepEqual(b.calls, ['out']);
  b.window.logmemSetHeyCatchConsent(true);
  assert.deepEqual(b.calls, ['out', 'in']);
});

test('HeyCatch: beforeSend strips query strings and fragments but keeps utm tags', async () => {
  const b = browser();
  b.window.logmemSetHeyCatchConsent(true);
  await flush();
  b.loadSdk();
  const { beforeSend } = b.inits[0];
  const event = { event: '$pageview', properties: {
    $current_url: 'https://logmem.si/start?pair=example&utm_source=x&utm_campaign=heycatch#secret',
    $referrer: 'https://example.com/from?token=example#secret',
    $set_once: { $initial_current_url: 'https://logmem.si/?email=example' },
    $elements: [{ attr__href: '/start?pair=example' }],
  } };
  assert.equal(beforeSend(event), event);
  assert.equal(event.properties.$current_url, 'https://logmem.si/start?utm_source=x&utm_campaign=heycatch');
  assert.equal(event.properties.$referrer, 'https://example.com/from');
  assert.equal(event.properties.$set_once.$initial_current_url, 'https://logmem.si/');
  assert.equal(event.properties.$elements[0].attr__href, undefined);
  b.window.logmemSetHeyCatchConsent(false);
  assert.equal(beforeSend(event), null);
});

test('HeyCatch: missing config, bad keys and load failures do not break the page', async () => {
  for (const config of [{ enabled: false }, { projectKey: 'phc_example' }]) {
    const b = browser(config);
    b.window.logmemSetHeyCatchConsent(true);
    await flush();
    assert.equal(b.scripts.length, 0);
  }
  const failing = browser();
  failing.window.logmemSetHeyCatchConsent(true);
  await flush();
  failing.scripts[0].onerror();
  failing.window.logmemSetHeyCatchConsent(true);
  await flush();
  assert.equal(failing.requests.length, 2);
});

test('HeyCatch: withdrawal during config fetch or SDK load prevents initialization', async () => {
  const b = browser();
  b.window.logmemSetHeyCatchConsent(true);
  b.window.logmemSetHeyCatchConsent(false);
  await flush();
  assert.equal(b.scripts.length, 0);
  const c = browser();
  c.window.logmemSetHeyCatchConsent(true);
  await flush();
  c.window.logmemSetHeyCatchConsent(false);
  c.loadSdk();
  assert.equal(c.inits.length, 0);
  c.window.logmemSetHeyCatchConsent(true);
  assert.equal(c.inits.length, 1);
});

test('HeyCatch: SDK module pins the npm latest release from esm.sh', () => {
  const mod = read('public/heycatch-sdk.mjs');
  assert.match(mod, /from 'https:\/\/esm\.sh\/@heycatch\/sdk@\d+\.\d+\.\d+'/);
  assert.doesNotMatch(mod, /-dev|-beta|-rc/);
});

test('HeyCatch: every PostHog page loads heycatch.js, and private pages load neither', () => {
  const dir = new URL('../public/', import.meta.url).pathname;
  const pages = walkHtml(dir).filter((rel) => readFileSync(join(dir, rel), 'utf8').includes('/posthog.js'));
  // The homepage is rendered by the Next.js app now, not read from public/index.html.
  const home = renderHomePage();
  assert.ok(home.includes('/posthog.js'), 'the homepage loads posthog.js');
  for (const [rel, html] of [['home', home], ...pages.map((r) => [r, readFileSync(join(dir, r), 'utf8')])]) {
    assert.ok(html.includes('<script src="/heycatch.js" defer></script>'), `${rel} loads heycatch.js`);
    assert.ok(html.indexOf('/heycatch.js') < html.indexOf('/consent.js'), `${rel} loads heycatch.js before consent.js`);
  }
  for (const rel of ['app.html', 'keys.html', 'connections.html']) {
    const html = readFileSync(join(dir, rel), 'utf8');
    assert.ok(!html.includes('heycatch'), `${rel} does not load HeyCatch`);
  }
  const consent = read('public/consent.js');
  assert.equal((consent.match(/logmemSetHeyCatchConsent\(/g) || []).length, 2);
});

test('HeyCatch CSP: marketing routes allow esm.sh scripts and in.heycatch.ai connections only', () => {
  const root = cspFor('/');
  assert.ok(directive(root, 'script-src').includes('https://esm.sh'));
  assert.ok(!directive(root, 'script-src').includes('https://in.heycatch.ai'));
  assert.ok(directive(root, 'connect-src').includes('https://in.heycatch.ai'));
  for (const source of ['/app', '/keys', '/connections']) {
    const csp = cspFor(source);
    assert.ok(!csp.includes('heycatch') && !csp.includes('esm.sh'), `${source} CSP has no HeyCatch origins`);
  }
});

test('HeyCatch short links: every single character redirects with 302 and campaign tags', () => {
  const platforms = { x: 'x', f: 'facebook', i: 'instagram', r: 'reddit', l: 'linkedin', t: 'tiktok', y: 'youtube', h: 'threads', p: 'pinterest' };
  const rules = vercel.redirects;
  for (const [ch, source] of Object.entries(platforms)) {
    const rule = rules.find((r) => r.source === `/${ch}`);
    assert.ok(rule, `/${ch} has a redirect`);
    assert.equal(rule.statusCode, 302);
    assert.equal(rule.destination, `/?utm_source=${source}&utm_campaign=heycatch&utm_content=${ch}`);
  }
  const rest = rules.find((r) => r.source.startsWith('/:c('));
  assert.ok(rest);
  assert.equal(rest.statusCode, 302);
  assert.equal(rest.destination, '/?utm_campaign=heycatch&utm_content=:c');
  const chars = rest.source.match(/\[([a-z0-9]+)\]/)[1];
  for (const ch of 'abcdefghijklmnopqrstuvwxyz0123456789') {
    assert.ok(platforms[ch] ? !chars.includes(ch) : chars.includes(ch), `/${ch} is covered exactly once`);
  }
  assert.ok(rules.indexOf(rest) > rules.findIndex((r) => r.source === '/p'), 'platform rules come first');
});
