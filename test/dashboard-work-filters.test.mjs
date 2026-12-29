// The filters of the Work page. They live in the address, so a link or a reload shows the same jobs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryRedis } from '../src/lib/memory-redis.mjs';
import { createStore } from '../src/core/store.mjs';
import { readWork } from '../apps/dashboard/lib/server/work-reads.mjs';
import { filterWork, matchesShow, NO_FILTERS, normalizeJobs, readWorkFilters, showCounts, workChoices, workQuery } from '../apps/dashboard/lib/work-model.mjs';

const TODAY = '2026-12-27';
const jobs = normalizeJobs(
  [
    { id: 'a', title: 'Ship the app', stage: 'active', plan: 'beta', track: 'App Store', owner: 'agent:atlas' },
    { id: 'b', title: 'Write docs', stage: 'open', plan: 'beta', track: ' app  store ', owner: 'human:sam', due: '2026-12-26' },
    { id: 'c', title: 'Fix login', stage: 'blocked', plan: 'auth', track: 'Login', owner: 'agent:sam', blocked_on: { note: 'Waits for the key' } },
    { id: 'd', title: 'Later idea', stage: 'blocked', plan: 'auth', blocked_on: { note: 'After launch', parked: true } },
    { id: 'e', title: 'Old and done', stage: 'done', plan: 'beta', due: '2026-01-01' },
    { id: 'f', title: 'Quiet one', stage: 'active', due: '2026-12-27', last: { ts: 5, summary: 'Asked for a Review' } },
  ],
  ['f', 'e', undefined],
);
const ids = (list) => list.map((j) => j.id).sort().join('');
const read = (query) => readWorkFilters((k) => new URLSearchParams(query).get(k));
const shown = (query) => ids(filterWork(jobs, read(query)).filter((j) => matchesShow(j, read(query).show, TODAY)));

test('late means overdue and not done, and a job due today is not late', () => {
  assert.equal(shown('?show=late'), 'b');
});

test('needs attention is blocked, overdue or quiet. It leaves out parked and finished jobs', () => {
  assert.equal(shown('?show=attention'), 'bcf');
});

test('plan, track, owner and text work together', () => {
  assert.equal(shown('?plan=beta'), 'abe');
  assert.equal(shown('?plan=beta&track=app+store'), 'ab');
  assert.equal(shown('?track=%20APP%20%20Store'), 'ab');
  assert.equal(shown('?owner=agent:sam'), 'c', 'a person and an agent with one name stay apart');
  assert.equal(shown('?owner=human:sam'), 'b');
  assert.equal(shown('?q=review'), 'f', 'the last entry counts');
  assert.equal(shown('?q=the%20KEY'), 'c', 'the reason of a block counts');
  assert.equal(shown('?plan=beta&show=late&q=docs'), 'b');
  assert.equal(shown('?plan=nope'), '');
});

test('an address gives back the same filters, and an unknown value counts as no filter', () => {
  const f = { show: 'late', plan: 'Beta & more', track: 'app store', owner: 'agent:atlas', q: 'a=b #1' };
  assert.deepEqual(read(workQuery(f)), f);
  assert.equal(workQuery(NO_FILTERS), '');
  assert.deepEqual(read('?show=everything'), NO_FILTERS);
  assert.equal(read(`?q=${'x'.repeat(900)}`).q.length, 200);
});

test('each chip counts what it would show with the other filters', () => {
  assert.deepEqual(showCounts(filterWork(jobs, read('?plan=beta')), TODAY), { all: 3, attention: 1, late: 1, blocked: 0, active: 1, open: 1, done: 1 });
  assert.equal(filterWork(jobs, NO_FILTERS), jobs);
});

test('tracks belong to the chosen plan, one spelling each, and a chosen value stays in its list', () => {
  const all = workChoices(jobs, NO_FILTERS);
  assert.deepEqual(all.tracks, [['app store', 'App Store'], ['login', 'Login']]);
  assert.deepEqual(all.plans, ['auth', 'beta']);
  assert.deepEqual(all.owners, ['agent:atlas', 'agent:sam', 'human:sam']);
  assert.deepEqual(workChoices(jobs, { ...NO_FILTERS, plan: 'auth' }).tracks, [['login', 'Login']]);
  const gone = workChoices(jobs, { ...NO_FILTERS, plan: 'old', track: 'gone', owner: 'agent:left' });
  assert.ok(gone.plans.includes('old') && gone.owners.includes('agent:left') && gone.tracks.some(([k]) => k === 'gone'));
});

const REPORT = 'lm:quiet:reconcile:report';
async function space(report) {
  const redis = createMemoryRedis();
  const store = createStore(redis, { space: 'quiet' });
  const at = Date.parse('2026-12-27T12:00:00Z');
  for (const [id, now] of [['blocked', { stage: 'blocked', blocked_on: { note: 'Waits' } }], ['late', { stage: 'open' }], ['quiet', { stage: 'active' }]]) {
    await store.setWho('job', id, { title: id, ...(id === 'late' ? { due: '2026-12-01' } : {}) });
    await store.setNow('job', id, now);
  }
  if (report !== undefined) await redis('SET', REPORT, report);
  return { redis, at };
}
const attention = (out) => normalizeJobs(out.jobs, out.stale).filter((j) => matchesShow(j, 'attention', TODAY)).map((j) => j.id).sort();

test('the last check marks the quiet jobs, and no check yet is not a problem', async () => {
  const good = await space(JSON.stringify({ at: 1, stale: [{ job: 'quiet' }] }));
  const out = await readWork(good.redis, 'quiet', good.at);
  assert.equal(out.quietUnknown, false);
  assert.deepEqual(attention(out), ['blocked', 'late', 'quiet']);
  const none = await space();
  assert.equal((await readWork(none.redis, 'quiet', none.at)).quietUnknown, false);
});

test('a report that cannot be read leaves the jobs on the page and says so', async () => {
  const bad = await space('{"stale": [');
  const good = await space();
  const failing = async (...cmd) => {
    if (cmd[0] === 'GET' && cmd[1] === REPORT) throw new Error('read failed');
    return good.redis(...cmd);
  };
  for (const [name, redis] of [['bad JSON', bad.redis], ['failed read', failing]]) {
    const out = await readWork(redis, 'quiet', good.at);
    assert.equal(out.quietUnknown, true, name);
    assert.deepEqual(attention(out), ['blocked', 'late'], name);
  }
});

test('jobs that cannot be read still fail, so the page never shows an empty list', async () => {
  await assert.rejects(readWork(async () => { throw new Error('down'); }, 'quiet', 1));
});
