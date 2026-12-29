import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync, readdirSync } from 'node:fs';
import { createHandler } from '../api/posthog-config.mjs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const loader = read('public/posthog.js');
const flush = () => new Promise((resolve) => setImmediate(resolve));

function browser(config = { token: 'phc_example', api_host: 'https://us.i.posthog.com' }) {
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
  vm.runInNewContext(loader, { window, document, fetch, URL });
  function loadSdk() {
    window.posthog = {
      init: (...args) => inits.push(args),
      opt_out_capturing: () => calls.push('out'),
      opt_in_capturing: () => calls.push('in'),
      capture: (name) => calls.push(name),
    };
    scripts.at(-1).onload();
  }
  return { window, document, requests, scripts, inits, calls, loadSdk };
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

test('PostHog config: disabled without ingestion token; never publishes personal keys or other env', () => {
  for (const token of ['', 'phx_example']) {
    const res = responseFor({ POSTHOG_PROJECT_TOKEN: token, OTHER_SECRET: 'example' });
    assert.deepEqual(res.body, { enabled: false });
    assert.equal(res.headers['Cache-Control'], 'no-store');
  }
  assert.deepEqual(responseFor({ POSTHOG_PROJECT_TOKEN: 'phc_example', OTHER_SECRET: 'example' }).body, {
    token: 'phc_example', api_host: 'https://us.i.posthog.com',
  });
  assert.equal(responseFor({}, 'POST').statusCode, 405);
});

test('PostHog: no network before consent or after rejection, one SDK after consent', async () => {
  const b = browser();
  b.window.logmemSetPostHogConsent(false);
  await flush();
  assert.equal(b.requests.length, 0);
  assert.equal(b.scripts.length, 0);
  b.window.logmemSetPostHogConsent(true);
  b.window.logmemSetPostHogConsent(true);
  await flush();
  assert.equal(b.requests.length, 1);
  assert.equal(b.requests[0][0], '/api/posthog-config');
  assert.equal(b.scripts.length, 1);
  assert.equal(b.scripts[0].src, 'https://us-assets.i.posthog.com/static/array.js');
  b.loadSdk();
  b.window.logmemSetPostHogConsent(true);
  assert.equal(b.inits.length, 1);
  const [token, options] = b.inits[0];
  assert.equal(token, 'phc_example');
  assert.equal(options.autocapture, false);
  assert.equal(options.disable_session_recording, true);
  assert.equal(options.person_profiles, 'never');
  assert.equal(options.cross_subdomain_cookie, false);
  const event = { event: '$pageview', properties: {
    $current_url: 'https://logmem.si/start?pair=example#example',
    $referrer: 'https://example.com/from?token=example#secret',
    $set_once: { $initial_current_url: 'https://logmem.si/?email=example' },
  } };
  options.before_send(event);
  assert.equal(event.properties.$current_url, 'https://logmem.si/start');
  assert.equal(event.properties.$referrer, 'https://example.com/from');
  assert.equal(event.properties.$set_once.$initial_current_url, 'https://logmem.si/');
  assert.equal(options.before_send({ event: '$autocapture' }), null);
  b.window.logmemSetPostHogConsent(false);
  assert.deepEqual(b.calls, ['out']);
  assert.equal(options.before_send(event), null);
  b.window.logmemSetPostHogConsent(true);
  assert.deepEqual(b.calls, ['out', 'in', '$pageview']);
});

test('PostHog: missing config and network failures do not break the page', async () => {
  const b = browser({ enabled: false });
  b.window.logmemSetPostHogConsent(true);
  await flush();
  assert.equal(b.scripts.length, 0);
  const failing = browser();
  failing.window.logmemSetPostHogConsent(true);
  await flush();
  failing.scripts[0].onerror();
  failing.window.logmemSetPostHogConsent(true);
  await flush();
  assert.equal(failing.requests.length, 2);
});

test('PostHog: withdrawal during config fetch or SDK load prevents initialization', async () => {
  const b = browser();
  b.window.logmemSetPostHogConsent(true);
  b.window.logmemSetPostHogConsent(false);
  await flush();
  assert.equal(b.scripts.length, 0);
  const c = browser();
  c.window.logmemSetPostHogConsent(true);
  await flush();
  c.window.logmemSetPostHogConsent(false);
  c.loadSdk();
  assert.equal(c.inits.length, 0);
});

test('PostHog: consent controller restores saved choices and handles first accept/reject', () => {
  for (const choice of [true, false, null]) {
    const choices = [], handlers = {};
    const elements = {};
    const element = () => ({
      setAttribute() {}, remove() {},
      classList: { add() {}, remove() {}, toggle() {} },
      addEventListener(name, fn) { this[name] = fn; },
    });
    const window = {
      logmemSetPostHogConsent: (allowed) => choices.push(allowed),
      logmemLoadGoogleTags() {}, setTimeout() {},
    };
    const document = {
      cookie: '', readyState: 'loading',
      addEventListener(name, fn) { handlers[name] = fn; },
      createElement: element,
      getElementById(id) { return id === 'lm-cookie-consent' ? null : (elements[id] ||= element()); },
      body: { appendChild() {} },
    };
    const localStorage = {
      getItem: () => choice === null ? null : JSON.stringify({ analytics: choice }),
      setItem() {},
    };
    vm.runInNewContext(read('public/consent.js'), { window, document, localStorage, location: { protocol: 'https:' } });
    assert.deepEqual(choices, [choice === true]);
    if (choice === null) {
      handlers.DOMContentLoaded();
      elements['lm-cc-accept'].click();
      elements['lm-cc-reject'].click();
      assert.deepEqual(choices, [false, true, false]);
    }
  }
});

test('PostHog: all marketing pages and blog generator load before consent; private pages stay untracked', () => {
  const config = JSON.parse(read('vercel.json'));
  const csp = (route) => config.headers.find((r) => r.source === route)?.headers.find((h) => h.key === 'Content-Security-Policy')?.value;
  function walk(dir) {
    return readdirSync(new URL(`../${dir}`, import.meta.url), { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? walk(`${dir}/${e.name}`) : e.name.endsWith('.html') ? [`${dir}/${e.name}`] : []);
  }
  for (const path of walk('public')) {
    const html = read(path);
    if (!html.includes('src="/gtm.js"')) {
      assert.ok(!html.includes('src="/posthog.js"'), `${path} stays untracked`);
      continue;
    }
    assert.ok(html.indexOf('src="/posthog.js"') > -1);
    assert.ok(html.indexOf('src="/posthog.js"') < html.indexOf('src="/consent.js"'));
    const route = '/' + path.slice('public/'.length).replace(/\.html$/, '');
    for (const source of [route === '/index' ? '/' : route, route + '.html']) {
      const policy = csp(source);
      assert.match(policy, /script-src [^;]*https:\/\/us-assets\.i\.posthog\.com/);
      assert.match(policy, /connect-src [^;]*https:\/\/us\.i\.posthog\.com/);
    }
  }
  assert.ok(read('scripts/build-blog.mjs').includes('src="/posthog.js"'));
  for (const route of ['/app', '/keys', '/connections', '/scorecard']) {
    assert.ok(!String(csp(route)).includes('posthog.com'));
  }
});
