import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_PULSE_ORDER,
  normalizePulseOrder,
  reorderKeys,
  bucketRecentDays,
  surfaceAndKindBreakdown,
  stageBreakdown,
} from '../public/app/analytics-model.js';

test('analytics-model: normalizePulseOrder and reorderKeys preserve known keys', () => {
  assert.deepEqual(normalizePulseOrder(['activity', 'unknown', 'gauge']), ['activity', 'gauge', 'breakdown']);
  assert.deepEqual(reorderKeys(DEFAULT_PULSE_ORDER, 'gauge', 'breakdown'), ['activity', 'breakdown', 'gauge']);
});

test('analytics-model: bucketRecentDays counts real timestamps and keeps empty days zero', () => {
  const now = Date.UTC(2026, 11, 6, 12, 0, 0);
  const res = bucketRecentDays([
    { ts: now },
    { ts: now - 3600_000 },
    { ts: now - 2 * 86400_000 },
  ], now, 7);
  assert.equal(res.days.length, 7);
  assert.equal(res.total, 3);
  assert.equal(res.days[6].count, 2);
  assert.equal(res.days[6].planned, false);
  assert.equal(res.days[0].count, 0);
  assert.equal(res.days[0].planned, true);
});

test('analytics-model: surfaceAndKindBreakdown aggregates without inventing entries', () => {
  const empty = surfaceAndKindBreakdown([], []);
  assert.equal(empty.kindTotal, 0);
  assert.equal(empty.surfaceTotal, 0);

  const got = surfaceAndKindBreakdown(
    [{ id: 'a1', shift: { surface: 'claude-code' } }, { id: 'a2', shift: { surface: 'cursor' } }],
    [{ group: 'work' }, { kind: 'handoff' }, { kind: 'progress' }],
  );
  assert.equal(got.kindTotal, 3);
  assert.equal(got.surfaceTotal, 2);
  assert.equal(got.kinds[0].label, 'Work');
  assert.equal(got.kinds[0].count, 2);
});

test('analytics-model: stageBreakdown computes exact percentages', () => {
  const s = stageBreakdown({
    jobs: [
      { stage: 'done' },
      { stage: 'done' },
      { stage: 'active' },
      { stage: 'blocked' },
    ],
    counts: { all: 4 },
  });
  assert.equal(s.total, 4);
  assert.equal(s.done, 2);
  assert.equal(s.pct, 50);
});
