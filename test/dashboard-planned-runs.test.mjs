import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  AGENT_RUNS,
  BOX_RUNS,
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
  parseDefinition,
  runsFromDefinitions,
  parseCron,
  runTrail,
  weekOf,
} from '../apps/dashboard/lib/planned-runs-model.mjs';

const ROOT = join(import.meta.dirname, '..');
const run = (id) => PLANNED_RUNS.find((r) => r.id === id);

const MUSE_IDS = [
  'fleet-driver-0830-sweep-digest',
  'fleet-driver-1230-sweep',
  'fleet-driver-1630-sweep',
  'fleet-truth-0900-refresh',
  'fleet-truth-1300-refresh',
  'fleet-truth-1700-refresh',
  'ops-center-prod-probe-2h',
  'ops-center-pr-digest-0805',
  'ops-center-cost-watch-0810',
  'openclaw-stale-triage-0815',
  'openclaw-weekly-audit-mon-1000',
  'opencode-secret-scan-mon-0820',
];

test("agent runs are exactly muse's 12 ids, all proposed, each on a known row", () => {
  assert.deepEqual(AGENT_RUNS.map((r) => r.id), MUSE_IDS);
  assert.equal(BOX_RUNS.length, 3);
  assert.equal(PLANNED_RUNS.length, 15);
  assert.equal(new Set(PLANNED_RUNS.map((r) => r.id)).size, 15);
  const rowIds = new Set(OWNER_ROWS.map((r) => r.id));
  for (const r of PLANNED_RUNS) {
    assert.equal(r.status, 'proposed', r.id);
    assert.ok(rowIds.has(r.kind === 'box' ? 'box' : r.owner), r.id);
    if (r.cron) parseCron(r.cron);
  }
  for (const r of AGENT_RUNS) assert.equal(r.kind, 'agent', r.id);
  assert.equal(run('mac-disk-watch').cron, null);
  assert.equal(run('mac-disk-watch').owner, null);
  assert.deepEqual(PLANNED_RUNS.filter((r) => r.highlight).map((r) => r.id), ['fleet-driver-0830-sweep-digest']);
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

test('occurrences use ET wall clock and the ID-YYYYMMDD-HHMM trail', () => {
  const sat = { year: 2026, month: 11, day: 28 };
  const mon = { year: 2026, month: 11, day: 30 };
  const digest = occurrencesOn(run('fleet-driver-0830-sweep-digest'), sat);
  assert.equal(digest.length, 1);
  assert.equal(digest[0].time, '08:30');
  assert.equal(digest[0].trail, 'fleet-driver-0830-sweep-digest-20261128-0830');
  assert.equal(digest[0].ts, Date.UTC(2026, 10, 28, 13, 30));
  assert.equal(runTrail('ops-center-cost-watch-0810', '20261128', '0810'), 'ops-center-cost-watch-0810-20261128-0810');

  assert.equal(occurrencesOn(run('fleet-truth-1300-refresh'), sat).length, 1);
  assert.equal(occurrencesOn(run('hermes-box-health'), sat).length, 48);
  assert.equal(occurrencesOn(run('opencode-secret-scan-mon-0820'), sat).length, 0);
  assert.equal(occurrencesOn(run('opencode-secret-scan-mon-0820'), mon).length, 1);
  assert.deepEqual(occurrencesOn(run('mac-disk-watch'), sat), []);
});

test('status: ran needs a matching trail, proposed is never missed, unread past is unknown', () => {
  const now = Date.UTC(2026, 10, 28, 20, 0);
  const active = { ...run('fleet-driver-0830-sweep-digest'), status: 'active' };
  const [occ] = occurrencesOn(active, { year: 2026, month: 11, day: 28 });
  const trails = new Set([occ.trail]);

  assert.equal(occurrenceStatus(occ, active, { now, trails }), 'ran');
  assert.equal(occurrenceStatus(occ, run('fleet-driver-0830-sweep-digest'), { now, trails: new Set() }), 'planned');
  assert.equal(occurrenceStatus(occ, { ...active, status: 'paused' }, { now, trails: new Set() }), 'planned');
  assert.equal(occurrenceStatus(occ, active, { now, trails: new Set(), coverageOldest: occ.ts - 1 }), 'missed');
  assert.equal(occurrenceStatus(occ, active, { now, trails: new Set(), coverageOldest: occ.ts + 1 }), 'unknown');
  assert.equal(occurrenceStatus(occ, active, { now, trails: new Set(), coverageOldest: null }), 'unknown');
  assert.equal(occurrenceStatus(occ, active, { now: occ.ts - 1, trails: new Set() }), 'upcoming');
  // A near-miss trail does not count.
  const wrong = new Set(['fleet-driver-0830-sweep-digest-20261128-0831']);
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
      { trail: 'fleet-driver-0830-sweep-digest-20261128-0830' },
      { trail: 'fleetTruth-20261128-morning' },
      { trail: 'run-fleet-truth-0900-refresh-20261128-0900' },
      { trail: null },
      null,
    ],
    coverageComplete: true,
  });
  const today = view.days.find((d) => d.isToday);
  const digest = today.blocks.find((b) => b.runId === 'fleet-driver-0830-sweep-digest');
  assert.equal(digest.status, 'ran');
  assert.equal(digest.row, 'agent:claude');
  assert.equal(view.ranCount, 1);
  assert.equal(today.byRow['agent:claude'].ran, 1);
  const truth = today.blocks.filter((b) => b.runId.startsWith('fleet-truth-'));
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
    [nextRunAfter(run('fleet-driver-0830-sweep-digest'), now).dateKey, nextRunAfter(run('fleet-driver-0830-sweep-digest'), now).time],
    ['20261129', '08:30'],
  );
  const scan = nextRunAfter(run('opencode-secret-scan-mon-0820'), now);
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

const DEF = (id, title, owner, cron, reach, status = 'proposed') =>
  `SCHEDULE DEFINITION (status: ${status}) — id: ${id} | title: ${title} | owner: ${owner} | kind: agent run | when: cron '${cron}' America/New_York | posts to: agent-coordination | reaches Mikey: ${reach} | replaces: the separate proposals | proof rule: this run writes one entry with trail ${id}-YYYYMMDD-HHMM.`;

test("parseDefinition reads muse's definition format and rejects anything else", () => {
  const d = parseDefinition(DEF('fleet-driver-0830-sweep-digest', 'Fleet sweep + daily digest', 'fleet-driver (claude)', '30 8 * * *', 'digest — this run sends the one daily Slack DM'));
  assert.deepEqual(d, {
    id: 'fleet-driver-0830-sweep-digest',
    title: 'Fleet sweep + daily digest',
    owner: 'agent:claude',
    kind: 'agent',
    cron: '30 8 * * *',
    postsTo: 'channel:agent-coordination',
    reachesMikey: 'digest',
    status: 'proposed',
  });
  assert.equal(parseDefinition(DEF('ops-center-cost-watch-0810', 'Cost watch', 'ops-center', '10 8 * * *', 'urgent — over the cap', 'active')).status, 'active');
  assert.equal(parseDefinition('All 12 schedule definitions are now written on this job'), null);
  assert.equal(parseDefinition(DEF('x-1', 'X', 'ops-center', '0 25 * * *', 'never')), null); // bad cron
  assert.equal(parseDefinition(DEF('x-1', 'X', 'ops-center', '0 9 * * *', 'never', 'deleted')), null); // bad status
  assert.equal(parseDefinition(DEF('x-1', 'X', 'ops-center', '0 9 * * *', 'never').replace('agent run', 'box script')), null);
  assert.equal(parseDefinition(null), null);
});

test('runsFromDefinitions trusts only muse, keeps the newest per id, and keeps box scripts', () => {
  const entries = [
    { by: 'agent:muse', ts: 10, summary: DEF('fleet-truth-0900-refresh', 'Morning', 'fleet-truth', '0 9 * * *', 'never') },
    { by: 'agent:muse', ts: 20, summary: DEF('fleet-truth-0900-refresh', 'Morning v2', 'fleet-truth', '15 9 * * *', 'never', 'active') },
    { by: 'agent:muse', ts: 5, summary: DEF('fleet-driver-0830-sweep-digest', 'Digest', 'fleet-driver (claude)', '30 8 * * *', 'digest') },
    { by: 'agent:intruder', ts: 30, summary: DEF('fleet-truth-0900-refresh', 'Hijack', 'fleet-truth', '0 3 * * *', 'urgent', 'active') },
    { by: 'agent:muse', ts: 6, summary: DEF('unknown-agent-run', 'Ghost', 'ghost', '0 9 * * *', 'never') },
    null,
  ];
  const out = runsFromDefinitions(entries);
  assert.equal(out.source, 'job');
  assert.equal(out.read, 2);
  assert.equal(out.skipped, 1);
  const truth = out.runs.find((r) => r.id === 'fleet-truth-0900-refresh');
  assert.equal(truth.title, 'Morning v2');
  assert.equal(truth.cron, '15 9 * * *');
  assert.equal(truth.status, 'active');
  assert.equal(out.runs[0].id, 'fleet-driver-0830-sweep-digest');
  assert.equal(out.runs[0].highlight, true);
  assert.deepEqual(out.runs.filter((r) => r.kind === 'box').map((r) => r.id), BOX_RUNS.map((r) => r.id));
  assert.ok(!out.runs.some((r) => r.id === 'unknown-agent-run'));
});

test('runsFromDefinitions falls back to the code copy when no definition is usable', () => {
  const out = runsFromDefinitions([{ by: 'agent:muse', summary: 'note without a definition' }]);
  assert.equal(out.source, 'code');
  assert.equal(out.runs, PLANNED_RUNS);
});

test('an active run from the job is missed when no trail exists, and ran when it does', () => {
  const now = Date.UTC(2026, 10, 30, 20, 0); // Mon 3 PM ET
  const { runs } = runsFromDefinitions([
    { by: 'agent:muse', ts: 1, summary: DEF('fleet-truth-0900-refresh', 'Morning', 'fleet-truth', '0 9 * * *', 'never', 'active') },
    { by: 'agent:muse', ts: 1, summary: DEF('fleet-truth-1300-refresh', 'Midday', 'fleet-truth', '0 13 * * *', 'never', 'active') },
  ]);
  const view = buildPlannedRuns({
    now,
    runs,
    source: 'job',
    entries: [{ trail: 'fleet-truth-1300-refresh-20261130-1300' }],
    coverageComplete: true,
  });
  assert.equal(view.source, 'job');
  const today = view.days.find((d) => d.isToday);
  assert.equal(today.blocks.find((b) => b.runId === 'fleet-truth-0900-refresh').status, 'missed');
  assert.equal(today.blocks.find((b) => b.runId === 'fleet-truth-1300-refresh').status, 'ran');
});
