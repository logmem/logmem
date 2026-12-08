import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('skills-filter.js filters cards by category and search query and updates copy button', async () => {
  const html = read('public/skills.html');
  assert.match(html, /src="\/skills-filter\.js"/);
  assert.match(html, /id="skills-search"/);
  assert.match(html, /data-copy-skill="logmem-decisions"/);

  const script = read('public/skills-filter.js');
  const cards = [
    { dataset: { cat: 'core', skill: 'logmem' }, textContent: 'logmem Core workflow Brief entries', hidden: false, getAttribute: (k) => (k === 'data-cat' ? 'core' : 'logmem') },
    { dataset: { cat: 'safety', skill: 'logmem-decisions' }, textContent: 'logmem-decisions Safety approval secrets', hidden: false, getAttribute: (k) => (k === 'data-cat' ? 'safety' : 'logmem-decisions') },
    { dataset: { cat: 'infra', skill: 'logmem-self-host' }, textContent: 'logmem-self-host Infra TLS Redis bridge', hidden: false, getAttribute: (k) => (k === 'data-cat' ? 'infra' : 'logmem-self-host') },
  ];
  const pills = ['all', 'core', 'safety', 'infra'].map((cat) => {
    const listeners = {};
    const btn = {
      dataset: { skillCat: cat },
      attrs: { 'aria-pressed': String(cat === 'all') },
      getAttribute(k) { return k === 'data-skill-cat' ? cat : this.attrs[k]; },
      setAttribute(k, v) { this.attrs[k] = v; },
      addEventListener(ev, fn) { (listeners[ev] ||= []).push(fn); },
      click() { (listeners.click || []).forEach((fn) => fn()); },
    };
    return btn;
  });
  const searchListeners = {};
  const search = {
    value: '',
    addEventListener(ev, fn) { (searchListeners[ev] ||= []).push(fn); },
    triggerInput(v) { this.value = v; (searchListeners.input || []).forEach((fn) => fn()); },
  };
  const countEl = { textContent: '' };
  const statusEl = { textContent: '' };
  const copyListeners = {};
  const copyBtn = {
    dataset: { copySkill: 'logmem-decisions' },
    textContent: 'Copy prompt',
    disabled: false,
    getAttribute(k) { return k === 'data-copy-skill' ? 'logmem-decisions' : null; },
    addEventListener(ev, fn) { (copyListeners[ev] ||= []).push(fn); },
    click() { (copyListeners.click || []).forEach((fn) => fn({ currentTarget: this })); },
  };
  let copiedText = '';
  const doc = {
    readyState: 'complete',
    querySelectorAll(sel) {
      if (sel.includes('data-skill-cat')) return pills;
      if (sel.includes('data-skill')) return cards;
      if (sel.includes('data-copy-skill')) return [copyBtn];
      return [];
    },
    getElementById(id) {
      if (id === 'skills-search') return search;
      if (id === 'skills-count') return countEl;
      if (id === 'skills-status') return statusEl;
      return null;
    },
    addEventListener() {},
  };

  vm.runInNewContext(script, {
    document: doc,
    window: { setTimeout: (fn) => { fn(); return 1; } },
    location: { origin: 'https://logmem.si' },
    navigator: { clipboard: { writeText: (t) => { copiedText = t; return Promise.resolve(); } } },
    setTimeout: (fn) => { fn(); return 1; },
  });

  assert.equal(countEl.textContent, '3 of 3 skills');
  pills[2].click(); // safety
  assert.deepEqual(cards.map((c) => c.hidden), [true, false, true]);
  assert.equal(countEl.textContent, '1 of 3 skills');

  pills[0].click(); // all
  search.triggerInput('redis');
  assert.deepEqual(cards.map((c) => c.hidden), [true, true, false]);
  assert.equal(countEl.textContent, '1 of 3 skills');

  copyBtn.click();
  await new Promise((r) => setTimeout(r, 0));
  assert.match(copiedText, /https:\/\/logmem\.si\/skills\/logmem-decisions\/SKILL\.md/);
  assert.equal(statusEl.textContent, 'Copied prompt for logmem-decisions.');
});

test('onboarding.html loads pad-avatar.js as ES module and includes progress bar markup', () => {
  const html = read('public/onboarding.html');
  assert.match(html, /<script type="module" src="\/pad-avatar\.js"><\/script>/);
  assert.match(html, /id="ob-prog"/);
  assert.match(html, /id="ob-prog-fill"/);
  assert.match(html, /id="ob-pct"/);

  const js = read('public/onboarding.js');
  assert.match(js, /#ob-prog-fill/);
  assert.match(js, /data-dir/);
  assert.match(js, /setup_step/);
});

test('analytics-cards.js respects live-shell security and module conventions', () => {
  const cards = read('public/app/analytics-cards.js');
  assert.ok(cards.startsWith('// '));
  assert.match(cards, /export function workspacePulseDeck/);
  assert.match(cards, /export function workVelocityStrip/);
  assert.match(cards, /export function healthAuditChart/);
  assert.doesNotMatch(cards, /innerHTML|outerHTML|insertAdjacentHTML|unsafeHTML/);
});
