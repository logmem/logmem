// The agent page: older pages of the log and the list of shifts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryRedis } from '../src/lib/memory-redis.mjs';
import { createStore } from '../src/core/store.mjs';
import { buildView } from '../src/http/view.mjs';
import { agentLogPage, buildAgentDetail } from '../apps/dashboard/lib/agent-detail-model.mjs';

const BASE = 1_790_000_000_000;

test('paging back shows each entry of the agent once, also when entries share a millisecond', async () => {
  const redis = createMemoryRedis();
  const store = createStore(redis, { space: 'hist' });
  // Three entries in each millisecond, so page edges fall inside one. All share one trail.
  for (let i = 0; i < 430; i++) await store.append('agent', 'atlas', { ts: BASE + Math.floor(i / 3), kind: 'progress', by: 'agent:atlas', trail: 'same', summary: `row ${i}` });
  const seen = [];
  let cursor, pages = 0;
  do {
    const view = await buildView(redis, 'hist', 'agent', { id: 'atlas', ...(cursor ? { cursor } : {}) }, BASE + 1e6);
    const page = agentLogPage(view.log, view.next_cursor);
    assert.equal(new Set(page.log.map((e) => e.key)).size, page.log.length, 'keys are unique');
    seen.push(...page.log.map((e) => e.summary));
    cursor = page.nextCursor;
    pages++;
  } while (cursor && pages < 30);
  assert.equal(seen.length, 430);
  assert.equal(new Set(seen).size, 430);
  assert.equal(seen[0], 'row 429');
  assert.ok(pages >= 8);
});

test('a short log has one page, and an empty one has no older entries', () => {
  assert.equal(agentLogPage([{ ts: 5, trail: 'a' }]).nextCursor, null);
  assert.deepEqual(agentLogPage([]), { log: [], nextCursor: null });
  assert.deepEqual(agentLogPage(null), { log: [], nextCursor: null });
});

test('a shift keeps its start, client and model, and says when LogMem opened it', async () => {
  const redis = createMemoryRedis();
  const store = createStore(redis, { space: 'hist' });
  await store.addShift('atlas', { ts: BASE, shift: 's-1', session_id: 'x', surface: 'codex', model_id: 'unknown', auto: true });
  await store.addShift('atlas', { ts: BASE + 9, shift: 's-2', session_id: 'y', surface: 'claude-code', model_id: 'opus', auto: false });
  const agent = buildAgentDetail(await buildView(redis, 'hist', 'agent', { id: 'atlas' }, BASE + 10), [], BASE + 10);
  assert.deepEqual(agent.shifts, [
    { id: 's-2', surface: 'claude-code', startedAt: BASE + 9, endedAt: null, auto: false, model: 'opus' },
    { id: 's-1', surface: 'codex', startedAt: BASE, endedAt: null, auto: true, model: null },
  ]);
  assert.ok(!JSON.stringify(agent).includes('session_id'));
});
