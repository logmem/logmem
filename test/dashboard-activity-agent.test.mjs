// The Activity page can show the entries of one agent. The index is not sorted by author, so these
// tests check that no entry is lost, repeated or shown for the wrong agent while a person pages back.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createMemoryRedis } from '../src/lib/memory-redis.mjs';
import { createStore } from '../src/core/store.mjs';
import { buildView } from '../src/http/view.mjs';
import { activityKey } from '../src/core/activity.mjs';
import { authorChoices, authorParam } from '../apps/dashboard/lib/activity-model.mjs';

const SPACE = 'byagent';
const BASE = 1_790_000_000_000;

async function seeded(count, author) {
  const redis = createMemoryRedis();
  const store = createStore(redis, { space: SPACE });
  for (let i = 0; i < count; i++) await store.append('job', `j${i % 7}`, { ts: BASE + Math.floor(i / 2), kind: 'progress', by: author(i), trail: `t-${i}`, summary: `row ${i}` });
  return redis;
}

async function everyPage(redis, by, limit = 200) {
  const rows = [], sizes = [];
  let cursor;
  do {
    const page = await buildView(redis, SPACE, 'log', { limit, by, ...(cursor ? { cursor } : {}) }, BASE + 1e9);
    rows.push(...page.entries);
    sizes.push(page.entries.length);
    cursor = page.next_cursor;
  } while (cursor && sizes.length < 50);
  return { rows, sizes };
}

test('paging gives each entry of the agent once, newest first', async () => {
  const redis = await seeded(900, (i) => (i % 3 ? 'agent:atlas' : 'agent:quill'));
  const { rows, sizes } = await everyPage(redis, 'agent:quill', 50);
  assert.equal(rows.length, 300);
  assert.equal(new Set(rows.map((e) => e.trail)).size, 300);
  assert.ok(rows.every((e) => e.by === 'agent:quill'));
  assert.deepEqual(rows.map((e) => e.ts), rows.map((e) => e.ts).sort((a, b) => b - a));
  assert.ok(sizes.length >= 6);
});

test('an agent that wrote long ago is found, even when the newest pages have nothing of it', async () => {
  const redis = await seeded(6200, (i) => (i < 3 ? 'agent:old' : 'agent:atlas'));
  const first = await buildView(redis, SPACE, 'log', { limit: 200, by: 'agent:old' }, BASE + 1e9);
  assert.equal(first.entries.length, 0);
  assert.ok(first.next_cursor, 'an empty page must say that older entries still wait');
  assert.equal((await everyPage(redis, 'agent:old')).rows.length, 3);
});

test('an agent without entries ends with an empty list, and one name is not part of another', async () => {
  const redis = await seeded(300, () => 'agent:atlas');
  assert.deepEqual((await everyPage(redis, 'agent:atl')).rows, []);
  assert.equal((await everyPage(redis, 'agent:atlas')).rows.length, 300);
});

test('a space without an index still filters', async () => {
  const redis = await seeded(40, (i) => (i % 2 ? 'agent:atlas' : 'agent:quill'));
  await redis('DEL', activityKey(SPACE));
  const page = await buildView(redis, SPACE, 'log', { limit: 200, by: 'agent:quill' }, BASE + 1e9);
  assert.equal(page.entries.length, 20);
  assert.equal(page.coverage.partial, true);
});

test('the address takes one agent, and the list always holds the chosen one', () => {
  assert.equal(authorParam('agent:atlas'), 'agent:atlas');
  assert.equal(authorParam(['agent:a', 'agent:b']), 'agent:a');
  for (const bad of ['atlas', 'human:sam', 'agent:', 'agent:a b', 'agent:<b>', `agent:${'x'.repeat(200)}`, undefined, 7]) assert.equal(authorParam(bad), null, String(bad));
  assert.deepEqual(authorChoices(['quill'], [{ by: 'agent:atlas' }, { by: 'bare' }, { by: 'human:sam' }, { by: null }], 'agent:gone'), ['agent:atlas', 'agent:bare', 'agent:gone', 'agent:quill']);
});

test('the route for older updates refuses a wrong agent, and never answers with every entry', () => {
  const src = readFileSync(new URL('../apps/dashboard/app/api/space/[space]/activity/route.ts', import.meta.url), 'utf8');
  assert.match(src, /by != null && !authorParam\(by\)\) return Response\.json\(\{ error: 'bad_author' \}, \{ status: 400/);
  assert.ok(src.indexOf('bad_author') < src.indexOf('await getActivityData'));
});
