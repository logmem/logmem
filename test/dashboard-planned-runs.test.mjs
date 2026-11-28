import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  PLANNED_RUNS,
  OWNER_ROWS,
  buildPlannedRuns,
  cronToScheduleValue,
  describeCron,
  etParts,
  etToUtc,
  nextRunAfter,
  occurrenceStatus,
  occurrencesOn,
  parseCron,
  runTrail,
  weekOf,
} from '../apps/dashboard/lib/planned-runs-model.mjs';

const ROOT = join(import.meta.dirname, '..');
const run = (id) => PLANNED_RUNS.find((r) => r.id === id);

test('the plan holds exactly the 12 approved runs, all proposed, each on a known row', () => {
  assert.equal(PLANNED_RUNS.length, 12);
  assert.equal(new Set(PLANNED_RUNS.map((r) => r.id)).size, 12);
  const rowIds = new Set(OWNER_ROWS.map((r) => r.id));
  for (const r of PLANNED_RUNS) {
    assert.equal(r.status, 'proposed', r.id);
    assert.ok(rowIds.has(r.kind === 'box' ? 'box' : r.owner), r.id);
    if (r.cron) parseCron(r.cron);
  }
  assert.equal(PLANNED_RUNS.filter((r) => r.kind === 'box').length, 3);
  assert.equal(run('mac-disk-watch').cron, null);
  assert.equal(run('mac-disk-watch').owner, null);
  assert.equal(run('fleet-driver-digest').highlight, true);
});

test('parseCron reads lists, ranges, steps and day-of-week 7 as Sunday', () => {
  assert.deepEqual(parseCron('30 12,16 * * *').hours, [12, 16]);
  assert.deepEqual(parseCron('0 */2 * * *').hours, [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22]);
  assert.deepEqual(parseCron('30 8-16/4 * * *').hours, [8, 12, 16]);
  assert.deepEqual(parseCron('0 10 * * 7').dow, [0]);
  assert.throws(() => parseCron('0 25 * * *'));
  assert.throws(() => parseCron('0 9 * *'));
});

test('ET conversion handles standard time and daylight time', () => {
  // Nov 28 2026 is EST (UTC-5). Jul 1 2026 is EDT (UTC-4).
  assert.equal(etToUtc(2026, 11, 28, 8, 30), Date.UTC(2026, 10, 28, 13, 30));
  assert.equal(etToUtc(2026, 7, 1, 8, 30), Date.UTC(2026, 6, 1, 12, 30));
  const p = etParts(Date.UTC(2026, 10, 28, 4, 30));
  assert.deepEqual([p.year, p.month, p.day, p.hour, p.minute, p.weekday], [2026, 11, 27, 23, 30, 5]);
});

test('weekOf returns Monday to Sunday of the ET week, even late at night UTC', () => {
  // Sun Nov 29 2026 02:00 UTC is still Sat Nov 28 in ET.
  const week = weekOf(Date.UTC(2026, 10, 29, 2, 0));
  assert.equal(week.length, 7);
  assert.deepEqual([week[0].month, week[0].day, week[0].weekday], [11, 23, 1]);
  assert.deepEqual([week[6].month, week[6].day, week[6].weekday], [11, 29, 0]);
});

test('occurrences use ET wall clock and the run-ID-YYYYMMDD-HHMM trail', () => {
  const sat = { year: 2026, month: 11, day: 28 };
  const mon = { year: 2026, month: 11, day: 30 };
  const digest = occurrencesOn(run('fleet-driver-digest'), sat);
  assert.equal(digest.length, 1);
  assert.equal(digest[0].time, '08:30');
  assert.equal(digest[0].trail, 'run-fleet-driver-digest-20261128-0830');
  assert.equal(digest[0].ts, Date.UTC(2026, 10, 28, 13, 30));
  assert.equal(runTrail('cost-watch', '20261128', '0810'), 'run-cost-watch-20261128-0810');

  assert.equal(occurrencesOn(run('fleet-truth'), sat).length, 3);
  assert.equal(occurrencesOn(run('hermes-box-health'), sat).length, 48);
  assert.equal(occurrencesOn(run('secret-leak-scan'), sat).length, 0);
  assert.equal(occurrencesOn(run('secret-leak-scan'), mon).length, 1);
  assert.deepEqual(occurrencesOn(run('mac-disk-watch'), sat), []);
});

test('status: ran needs a matching trail, proposed is never missed, unread past is unknown', () => {
  const now = Date.UTC(2026, 10, 28, 20, 0);
  const active = { ...run('fleet-driver-digest'), status: 'active' };
  const [occ] = occurrencesOn(active, { year: 2026, month: 11, day: 28 });
  const trails = new Set([occ.trail]);

  assert.equal(occurrenceStatus(occ, active, { now, trails }), 'ran');
  assert.equal(occurrenceStatus(occ, run('fleet-driver-digest'), { now, trails: new Set() }), 'planned');
  assert.equal(occurrenceStatus(occ, { ...active, status: 'paused' }, { now, trails: new Set() }), 'planned');
  assert.equal(occurrenceStatus(occ, active, { now, trails: new Set(), coverageOldest: occ.ts - 1 }), 'missed');
  assert.equal(occurrenceStatus(occ, active, { now, trails: new Set(), coverageOldest: occ.ts + 1 }), 'unknown');
  assert.equal(occurrenceStatus(occ, active, { now, trails: new Set(), coverageOldest: null }), 'unknown');
  assert.equal(occurrenceStatus(occ, active, { now: occ.ts - 1, trails: new Set() }), 'upcoming');
  // A near-miss trail does not count.
  const wrong = new Set(['run-fleet-driver-digest-20261128-0831']);
  assert.equal(occurrenceStatus(occ, active, { now, trails: wrong, coverageOldest: occ.ts - 1 }), 'missed');
});

test('buildPlannedRuns never invents a run: no entries means nothing ran', () => {
  const now = Date.UTC(2026, 10, 28, 20, 0); // Sat 3 PM ET
  const view = buildPlannedRuns({ now, entries: [], coverageComplete: true });
  assert.equal(view.zone, 'America/New_York');
  assert.equal(view.days.length, 7);
  assert.equal(view.ranCount, 0);
  const today = view.days.find((d) => d.isToday);
  assert.equal(today.dateKey, '20261128');
  assert.equal(today.counts.missed, 0);
  assert.equal(today.counts.ran, 0);
  assert.ok(today.blocks.every((b) => b.status === 'planned'));
  assert.ok(today.blocks.every((b) => b.minuteOfDay >= 6 * 60 && b.minuteOfDay < 23 * 60));
  assert.ok(today.outsideWindow > 0);
  assert.equal(view.nowMinuteOfDay, 15 * 60);
  assert.ok(view.runs.find((r) => r.id === 'mac-disk-watch').nextRun === null);
});

test('buildPlannedRuns marks a run as ran only from a matching entry trail', () => {
  const now = Date.UTC(2026, 10, 28, 20, 0);
  const view = buildPlannedRuns({
    now,
    entries: [
      { trail: 'run-fleet-driver-digest-20261128-0830' },
      { trail: 'fleetTruth-20261128-morning' },
      { trail: null },
      null,
    ],
    coverageComplete: true,
  });
  const today = view.days.find((d) => d.isToday);
  const digest = today.blocks.find((b) => b.runId === 'fleet-driver-digest');
  assert.equal(digest.status, 'ran');
  assert.equal(digest.row, 'agent:claude');
  assert.equal(view.ranCount, 1);
  assert.equal(today.byRow['agent:claude'].ran, 1);
  const truth = today.blocks.filter((b) => b.runId === 'fleet-truth');
  assert.ok(truth.every((b) => b.status === 'planned'));
});

test('box scripts sit in their own row', () => {
  const view = buildPlannedRuns({ now: Date.UTC(2026, 10, 28, 20, 0) });
  const box = view.runs.filter((r) => r.row === 'box').map((r) => r.id).sort();
  assert.deepEqual(box, ['hermes-box-health', 'mac-disk-watch', 'openclaw-box-watch']);
  assert.ok(view.runs.filter((r) => r.row === 'agent:openclaw').every((r) => r.kind === 'agent'));
});

test('cron to picker value: daily and weekly map, sub-daily cadences fall back to text', () => {
  assert.deepEqual(cronToScheduleValue('30 8 * * *'), { frequency: 'daily', time: '08:30', days: [] });
  assert.deepEqual(cronToScheduleValue('0 10 * * 1'), { frequency: 'weekly', time: '10:00', days: [1] });
  assert.deepEqual(cronToScheduleValue('0 9 * * 1-5'), { frequency: 'weekdays', time: '09:00', days: [1, 2, 3, 4, 5] });
  for (const c of ['*/30 * * * *', '0 * * * *', '0 */2 * * *', '30 12,16 * * *', null]) {
    assert.equal(cronToScheduleValue(c), null, String(c));
  }
  assert.equal(describeCron('*/30 * * * *'), 'Every 30 minutes, every day, ET.');
  assert.equal(describeCron('0 * * * *'), 'Every hour at :00, every day, ET.');
  assert.equal(describeCron('0 */2 * * *'), 'Every 2 hours at :00, every day, ET.');
  assert.equal(describeCron('30 12,16 * * *'), '12:30 PM, 4:30 PM ET, every day.');
  assert.equal(describeCron('20 8 * * 1'), '8:20 AM ET, every Monday.');
  assert.equal(describeCron(null), 'No times set.');
});

test('nextRunAfter is computed in ET', () => {
  const now = Date.UTC(2026, 10, 28, 20, 0); // Sat 3 PM ET
  assert.deepEqual(
    [nextRunAfter(run('fleet-driver-digest'), now).dateKey, nextRunAfter(run('fleet-driver-digest'), now).time],
    ['20261129', '08:30'],
  );
  const scan = nextRunAfter(run('secret-leak-scan'), now);
  assert.deepEqual([scan.dateKey, scan.time, scan.weekday], ['20261130', '08:20', 1]);
});

test('the Planned runs view is read only and wired into the Schedule page', () => {
  const view = readFileSync(
    join(ROOT, 'apps/dashboard/app/(workspace)/space/[space]/components/planned-runs-view.tsx'),
    'utf8',
  );
  assert.doesNotMatch(view, /fetch\(|method:\s*['"]POST|onSubmit|formAction|draggable/);
  assert.match(view, /Read only/);
  const page = readFileSync(join(ROOT, 'apps/dashboard/app/(workspace)/space/[space]/schedule/page.tsx'), 'utf8');
  assert.match(page, /PlannedRunsView/);
});
