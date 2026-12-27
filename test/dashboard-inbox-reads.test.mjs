// The Inbox reads only what it shows. These tests compare it with the full views it used to load,
// so a faster read can never mean a missing request, task, review, decision or agent.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryRedis } from '../src/lib/memory-redis.mjs';
import { createStore } from '../src/core/store.mjs';
import { buildView } from '../src/http/view.mjs';
import { readInbox } from '../apps/dashboard/lib/server/inbox-reads.mjs';

const SPACE = 'inboxread';
const NOW = Date.now();
const PERSON = 'human:sam';

async function seeded() {
  const redis = createMemoryRedis();
  const store = createStore(redis, { space: SPACE });
  for (let i = 0; i < 6; i++) {
    await store.setWho('agent', `a${i}`, { name: `Agent ${i}` });
    await store.setNow('agent', `a${i}`, { doing: `work ${i}` });
    await store.append('agent', `a${i}`, { ts: NOW - 5000 - i * 3_600_000, kind: 'progress', by: `agent:a${i}`, trail: `row-${i}`, summary: `row ${i}` });
  }
  for (let i = 0; i < 25; i++) {
    await store.setWho('job', `j${i}`, { title: `Job ${i}`, plan: 'beta' });
    // Job 24 has no stage: a data error. Jobs 0 to 4 are done.
    await store.setNow('job', `j${i}`, i === 24 ? { note: 'x' } : { stage: i < 5 ? 'done' : 'open', ...(i < 3 ? { handoff_trail: `hand-${i}` } : {}) });
  }
  // Agent a1 waits on 24 handoffs. Jobs 0 to 2 are done with that handoff, so 21 stay open.
  for (let i = 0; i < 24; i++) {
    await store.append('agent', 'a1', { ts: NOW - 100_000 - i * 1000, kind: 'handoff', by: 'agent:a0', to: 'agent:a1', trail: `hand-${i}`, job: `job:j${i}`, summary: `Take job ${i}` });
  }
  await store.append('agent', 'a1', { ts: NOW + 9_000_000, kind: 'handoff', by: 'agent:a0', to: 'agent:a1', trail: 'hand-future', summary: 'A wrong clock' });
  // An answered handoff stays away.
  await store.append('agent', 'a2', { ts: NOW - 50_000, kind: 'handoff', by: 'agent:a0', to: 'agent:a2', trail: 'hand-taken', summary: 'Taken' });
  await store.append('agent', 'a2', { ts: NOW - 40_000, kind: 'accepted', by: 'agent:a2', trail: 'took-1', origin: 'hand-taken', summary: 'Took it' });
  await store.append('job', 'j7', { ts: NOW - 30_000, kind: 'approval', by: 'agent:a3', trail: 'ask-1', summary: 'Publish it?', action: 'publish', reversible: false });
  await redis('SET', `lm:${SPACE}:reconcile:report`, JSON.stringify({ at: NOW - 1000, suggestions: [{ job: 'j8', title: 'Looks done', evidence: 'PR merged', owner: 'agent:a4' }], stale: [] }));
  return redis;
}

/** Records every key that is read and how many reads overlap. */
function watched(redis, fail) {
  const seen = { keys: [], open: 0, peak: 0 };
  const run = async (...cmd) => {
    seen.keys.push(cmd.slice(1).join(' '));
    seen.peak = Math.max(seen.peak, ++seen.open);
    try {
      await new Promise((r) => setTimeout(r, 1));
      if (fail?.(cmd)) throw new Error('no answer');
      return await redis(...cmd);
    } finally {
      seen.open--;
    }
  };
  return { run, seen };
}

test('the Inbox shows the same requests, errors, agents, tasks, reviews, decisions and entries as the full views', async () => {
  const redis = await seeded();
  const opts = { person: PERSON };
  const [audit, home, decisions, log] = await Promise.all([
    buildView(redis, SPACE, 'audit', { limit: 200, ...opts }, NOW),
    buildView(redis, SPACE, 'home', opts, NOW),
    buildView(redis, SPACE, 'decisions', opts, NOW),
    buildView(redis, SPACE, 'log', { limit: 120, ...opts }, NOW),
  ]);
  const got = (await readInbox(redis, SPACE, { person: PERSON, now: NOW })).map((x) => x.value);

  assert.equal(audit.pending.items.length, 21);
  assert.deepEqual(got[0].pending, audit.pending);
  assert.equal(got[0].coverage, audit.coverage);
  assert.deepEqual(got[0].data_errors, audit.data_errors);
  assert.deepEqual(audit.data_errors.map((e) => e.type).sort(), ['invalid_handoff_timestamp', 'missing_stage']);
  assert.deepEqual(got[1].agents, home.agents);
  assert.deepEqual(got[1].needs, home.needs_items.filter((n) => n.type !== 'decision'));
  assert.equal(got[1].needs.length, 1);
  assert.deepEqual(got[2], decisions);
  assert.equal(got[2].waiting.length, 1);
  assert.deepEqual(got[3], log);
});

test('the Inbox reads no run slots, scorecard, plans or job titles, and keeps its reads within a bound', async () => {
  const { run, seen } = watched(await seeded());
  await readInbox(run, SPACE, { person: PERSON, now: NOW });
  const has = (re) => seen.keys.filter((k) => re.test(k));
  assert.deepEqual(has(/slot|receipt|scorecard|audit/i), []);
  assert.deepEqual(has(/:plan:|:plans/), []);
  assert.ok(new Set(has(/:job:j\d+:who/)).size <= 2, 'only the jobs that a listed item names');
  assert.ok(seen.peak >= 20, `expected overlapping reads, peak was ${seen.peak}`);
  assert.ok(seen.peak <= 260, `expected a bounded number of reads, peak was ${seen.peak}`);
});

test('one failed read leaves the other sections standing', async (t) => {
  // The read-only guard waits between its retries. The test does not.
  const wait = globalThis.setTimeout;
  t.mock.method(globalThis, 'setTimeout', (fn, ms, ...rest) => wait(fn, Math.min(ms ?? 0, 1), ...rest));
  const { run } = watched(await seeded(), (cmd) => String(cmd[1]).includes('reconcile:report'));
  const got = await readInbox(run, SPACE, { person: PERSON, now: NOW });
  assert.deepEqual(got.map((x) => x.status), ['fulfilled', 'rejected', 'fulfilled', 'fulfilled']);
});
