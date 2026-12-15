// Pure view model for the read-only "Planned runs" view on /space/[space]/schedule.
//
// Source of the run list: the fleet scheduled-runs plan Mikey approved on 2026-11-27 23:21 ET
// (trail scheduledRunsCoordination-20261127). muse owns the canonical schedule definitions
// (handoffSchedulerMsUiRead-1795840180688) and wrote them on job scheduler-ms-ui-read on Nov 28.
// This file mirrors those 12 records, plus the 3 box scripts. Every run is status "proposed".
//
// Rules:
// - All times are America/New_York. Cron fields are read in ET wall-clock time.
// - A planned time counts as "ran" only when an entry with trail <id>-<YYYYMMDD>-<HHMM> exists.
// - A proposed or paused run is shown as "planned", never "missed".
// - A past time older than the oldest entry we could read is "unknown", never "missed".
// - Nothing here starts, pauses or edits a run.

export const ZONE = 'America/New_York';
export const DAY_START_HOUR = 6;
export const DAY_END_HOUR = 23;
export const QUIET_START_HOUR = 23;
export const QUIET_END_HOUR = 8;

export const PLAN_TRAIL = 'scheduledRunsCoordination-20261127';

export const OWNER_ROWS = [
  { id: 'agent:claude', label: 'claude (fleet-driver)' },
  { id: 'agent:fleet-truth', label: 'fleet-truth' },
  { id: 'agent:ops-center', label: 'ops-center' },
  { id: 'agent:openclaw', label: 'openclaw' },
  { id: 'agent:opencode', label: 'opencode' },
  { id: 'box', label: 'Box scripts' },
];

/**
 * muse's 12 agent-run definitions on job scheduler-ms-ui-read (Nov 28, all status proposed).
 * Each id is one run time. Proof rule: each run writes one entry with trail <id>-YYYYMMDD-HHMM.
 * `cron` is minute hour day-of-month month day-of-week, in ET.
 */
export const AGENT_RUNS = [
  {
    id: 'fleet-driver-0830-sweep-digest',
    title: 'Fleet sweep and daily digest',
    owner: 'agent:claude',
    kind: 'agent',
    cron: '30 8 * * *',
    postsTo: 'channel:agent-coordination plus the one daily Slack DM to Mikey',
    reachesMikey: 'digest',
    status: 'proposed',
    highlight: true,
  },
  {
    id: 'fleet-driver-1230-sweep',
    title: 'Fleet sweep (midday)',
    owner: 'agent:claude',
    kind: 'agent',
    cron: '30 12 * * *',
    postsTo: 'channel:agent-coordination',
    reachesMikey: 'never',
    status: 'proposed',
  },
  {
    id: 'fleet-driver-1630-sweep',
    title: 'Fleet sweep (afternoon)',
    owner: 'agent:claude',
    kind: 'agent',
    cron: '30 16 * * *',
    postsTo: 'channel:agent-coordination',
    reachesMikey: 'never',
    status: 'proposed',
  },
  {
    id: 'fleet-truth-0900-refresh',
    title: 'Fleet-truth refresh (morning)',
    owner: 'agent:fleet-truth',
    kind: 'agent',
    cron: '0 9 * * *',
    postsTo: 'channel:agent-coordination',
    reachesMikey: 'never',
    status: 'proposed',
  },
  {
    id: 'fleet-truth-1300-refresh',
    title: 'Fleet-truth refresh (midday)',
    owner: 'agent:fleet-truth',
    kind: 'agent',
    cron: '0 13 * * *',
    postsTo: 'channel:agent-coordination',
    reachesMikey: 'never',
    status: 'proposed',
  },
  {
    id: 'fleet-truth-1700-refresh',
    title: 'Fleet-truth refresh (closeout)',
    owner: 'agent:fleet-truth',
    kind: 'agent',
    cron: '0 17 * * *',
    postsTo: 'channel:agent-coordination',
    reachesMikey: 'never',
    status: 'proposed',
  },
  {
    id: 'ops-center-prod-probe-2h',
    title: 'Production probe',
    owner: 'agent:ops-center',
    kind: 'agent',
    cron: '0 */2 * * *',
    postsTo: 'channel:agent-coordination',
    reachesMikey: 'urgent',
    status: 'proposed',
  },
  {
    id: 'ops-center-pr-digest-0805',
    title: 'PR digest',
    owner: 'agent:ops-center',
    kind: 'agent',
    cron: '5 8 * * *',
    postsTo: 'channel:agent-coordination',
    reachesMikey: 'digest',
    status: 'proposed',
  },
  {
    id: 'ops-center-cost-watch-0810',
    title: 'Cost watch',
    owner: 'agent:ops-center',
    kind: 'agent',
    cron: '10 8 * * *',
    postsTo: 'channel:agent-coordination',
    reachesMikey: 'urgent',
    status: 'proposed',
  },
  {
    id: 'openclaw-stale-triage-0815',
    title: 'Stale-work triage',
    owner: 'agent:openclaw',
    kind: 'agent',
    cron: '15 8 * * *',
    postsTo: 'channel:agent-coordination',
    reachesMikey: 'digest',
    status: 'proposed',
  },
  {
    id: 'openclaw-weekly-audit-mon-1000',
    title: 'Weekly audit',
    owner: 'agent:openclaw',
    kind: 'agent',
    cron: '0 10 * * 1',
    postsTo: 'channel:agent-coordination',
    reachesMikey: 'digest',
    status: 'proposed',
  },
  {
    id: 'opencode-secret-scan-mon-0820',
    title: 'Secret scan',
    owner: 'agent:opencode',
    kind: 'agent',
    cron: '20 8 * * 1',
    postsTo: 'channel:agent-coordination',
    reachesMikey: 'urgent',
    status: 'proposed',
  },
];

/** Existing box scripts named in the plan. They are not part of muse's 12. */
export const BOX_RUNS = [
  {
    id: 'hermes-box-health',
    title: 'Hermes box health',
    owner: 'agent:hermes-gamma',
    kind: 'box',
    cron: '*/30 * * * *',
    postsTo: 'breach only',
    reachesMikey: 'urgent',
    status: 'proposed',
  },
  {
    id: 'openclaw-box-watch',
    title: 'Openclaw box watch',
    owner: 'agent:openclaw',
    kind: 'box',
    cron: '0 * * * *',
    postsTo: 'breach only',
    reachesMikey: 'urgent',
    status: 'proposed',
  },
  {
    id: 'mac-disk-watch',
    title: 'Mac disk watch',
    owner: null,
    kind: 'box',
    cron: null,
    postsTo: 'not set',
    reachesMikey: 'urgent',
    status: 'proposed',
    note: 'Owner is open. Mikey has not picked one, so this run has no times.',
  },
];

export const PLANNED_RUNS = [...AGENT_RUNS, ...BOX_RUNS];

// ---------- definitions from the job ----------

/** Job that holds muse's schedule definitions, and the only author trusted to write them. */
export const DEFINITIONS_JOB = 'scheduler-ms-ui-read';
export const DEFINITIONS_AUTHOR = 'agent:muse';
const DEFINITION_PREFIX = 'SCHEDULE DEFINITION';
const VALID_STATUS = new Set(['proposed', 'active', 'paused']);
const VALID_REACH = new Set(['digest', 'urgent', 'never']);

function ownerRef(raw) {
  const name = String(raw || '').trim().toLowerCase();
  if (!name) return null;
  if (name.startsWith('fleet-driver')) return 'agent:claude';
  return `agent:${name.replace(/\s.*$/, '')}`;
}

/**
 * Reads one muse definition entry. Returns null for anything that is not a well-formed definition.
 * Shape: "SCHEDULE DEFINITION (status: proposed) — id: X | title: Y | owner: Z | kind: agent run |
 * when: cron 'M H D M W' America/New_York | posts to: P | reaches Mikey: R ..."
 */
export function parseDefinition(summary) {
  const text = typeof summary === 'string' ? summary : '';
  if (!text.startsWith(DEFINITION_PREFIX)) return null;
  const status = /\(status:\s*([a-z]+)\)/i.exec(text)?.[1]?.toLowerCase();
  if (!status || !VALID_STATUS.has(status)) return null;
  const body = text.slice(text.indexOf('id:'));
  const fields = {};
  for (const part of body.split(' | ')) {
    const i = part.indexOf(':');
    if (i > 0) fields[part.slice(0, i).trim().toLowerCase()] = part.slice(i + 1).trim();
  }
  const id = fields.id;
  if (!id || !/^[a-z0-9][a-z0-9-]*$/.test(id)) return null;
  if (!/^agent run$/i.test(fields.kind || '')) return null;
  const cron = /cron\s+'([^']+)'/.exec(fields.when || '')?.[1] ?? null;
  if (!cron) return null;
  try {
    parseCron(cron);
  } catch {
    return null;
  }
  const owner = ownerRef(fields.owner);
  if (!owner) return null;
  const reach = String(fields['reaches mikey'] || '').split(/[\s—-]/)[0].toLowerCase();
  return {
    id,
    title: fields.title || id,
    owner,
    kind: 'agent',
    cron,
    postsTo: fields['posts to'] ? `channel:${fields['posts to'].replace(/^channel:/, '')}` : 'not set',
    reachesMikey: VALID_REACH.has(reach) ? reach : 'never',
    status,
  };
}

/**
 * Builds the run list from muse's definition entries on the job. Only entries written by
 * DEFINITIONS_AUTHOR count. The newest entry for an id wins. Runs whose owner has no row are
 * skipped. Box scripts always come from BOX_RUNS. With no usable definition, the code copy is used.
 * @param {Array<{ by?: string, summary?: string, ts?: number } | null>} entries
 */
export function runsFromDefinitions(entries) {
  const rows = new Set(OWNER_ROWS.map((r) => r.id));
  const sorted = (Array.isArray(entries) ? entries : [])
    .filter((e) => e && e.by === DEFINITIONS_AUTHOR)
    .sort((a, b) => Number(b.ts || 0) - Number(a.ts || 0));
  const byId = new Map();
  let skipped = 0;
  for (const e of sorted) {
    const def = parseDefinition(e.summary);
    if (!def) continue;
    if (byId.has(def.id)) continue;
    if (!rows.has(def.owner)) {
      skipped += 1;
      continue;
    }
    byId.set(def.id, def);
  }
  if (byId.size === 0) return { runs: PLANNED_RUNS, source: 'code', read: 0, skipped };
  const codeOrder = AGENT_RUNS.map((r) => r.id);
  const agentRuns = [...byId.values()]
    .sort((a, b) => {
      const ia = codeOrder.indexOf(a.id), ib = codeOrder.indexOf(b.id);
      return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib) || a.id.localeCompare(b.id);
    })
    .map((def) => {
      const code = AGENT_RUNS.find((r) => r.id === def.id);
      return code?.highlight ? { ...def, highlight: true } : def;
    });
  return { runs: [...agentRuns, ...BOX_RUNS], source: 'job', read: byId.size, skipped };
}

export const URGENT_TRIGGERS = [
  'logmem.si health fails 2 checks in a row',
  'A box crosses its threshold (under 5% free disk or over 90% memory)',
  'The secret scan finds a live credential',
  'Daily fleet spend goes over the cap',
];

export const OPEN_ITEMS = [
  { id: 'spend-cap', label: 'Daily spend cap', state: 'set', detail: 'Mikey set $5 a day for the whole fleet on Nov 27 and confirmed it on Nov 28, 1:04 PM ET.' },
  { id: 'mac-owner', label: 'Mac disk watch owner', state: 'open', detail: 'No owner yet. Mikey decides.' },
  {
    id: 'fleet-driver-cadence',
    label: 'Fleet-driver cadence',
    state: 'open',
    detail: 'Mikey changes the claude.ai task from 7 8-20/2 to 30 8-16/4 ET himself.',
  },
];

// ---------- cron ----------

const FIELD_RANGES = [
  [0, 59],
  [0, 23],
  [1, 31],
  [1, 12],
  [0, 6],
];

function parseField(text, [min, max]) {
  const out = new Set();
  for (const part of String(text).split(',')) {
    const [rangeText, stepText] = part.split('/');
    const step = stepText === undefined ? 1 : Number(stepText);
    if (!Number.isInteger(step) || step < 1) throw new Error(`bad cron step: ${part}`);
    let lo;
    let hi;
    if (rangeText === '*') {
      lo = min;
      hi = max;
    } else if (rangeText.includes('-')) {
      [lo, hi] = rangeText.split('-').map(Number);
    } else {
      lo = Number(rangeText);
      hi = stepText === undefined ? lo : max;
    }
    if (!Number.isInteger(lo) || !Number.isInteger(hi) || lo < min || hi > max || lo > hi) {
      throw new Error(`bad cron field: ${part}`);
    }
    for (let v = lo; v <= hi; v += step) out.add(v);
  }
  return [...out].sort((a, b) => a - b);
}

/** Parse a 5-field cron. Day-of-week 7 is read as Sunday (0). */
export function parseCron(cron) {
  const parts = String(cron || '').trim().split(/\s+/);
  if (parts.length !== 5) throw new Error(`cron needs 5 fields: ${cron}`);
  const dowText = parts[4].replace(/\b7\b/g, '0');
  const [minutes, hours, dom, months] = parts.slice(0, 4).map((p, i) => parseField(p, FIELD_RANGES[i]));
  const dow = parseField(dowText, FIELD_RANGES[4]);
  return { minutes, hours, dom, months, dow, domAny: parts[2] === '*', dowAny: parts[4] === '*' };
}

function dayMatches(c, { month, day, weekday }) {
  if (!c.months.includes(month)) return false;
  const domOk = c.dom.includes(day);
  const dowOk = c.dow.includes(weekday);
  if (c.domAny && c.dowAny) return true;
  if (c.domAny) return dowOk;
  if (c.dowAny) return domOk;
  return domOk || dowOk;
}

// ---------- time zone ----------

const partsFmt = new Intl.DateTimeFormat('en-US', {
  timeZone: ZONE,
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  weekday: 'short',
});
const WEEKDAYS = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

/** Wall-clock parts of a timestamp in ET. */
export function etParts(ts) {
  const p = Object.fromEntries(partsFmt.formatToParts(new Date(ts)).map((x) => [x.type, x.value]));
  return {
    year: Number(p.year),
    month: Number(p.month),
    day: Number(p.day),
    hour: Number(p.hour),
    minute: Number(p.minute),
    weekday: WEEKDAYS[p.weekday],
  };
}

/** The UTC timestamp of an ET wall-clock time. */
export function etToUtc(year, month, day, hour = 0, minute = 0) {
  const target = Date.UTC(year, month - 1, day, hour, minute);
  let ts = target;
  for (let i = 0; i < 3; i += 1) {
    const p = etParts(ts);
    const seen = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
    const diff = target - seen;
    if (diff === 0) break;
    ts += diff;
  }
  return ts;
}

const pad2 = (n) => String(n).padStart(2, '0');

export function dateKey({ year, month, day }) {
  return `${year}${pad2(month)}${pad2(day)}`;
}

/** Add whole calendar days to an ET date. */
export function addDays({ year, month, day }, n) {
  const d = new Date(Date.UTC(year, month - 1, day + n));
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate(), weekday: d.getUTCDay() };
}

/** Monday to Sunday of the ET week that holds `now`. */
export function weekOf(now) {
  const today = etParts(now);
  const back = (today.weekday + 6) % 7;
  const monday = addDays(today, -back);
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

// ---------- occurrences ----------

export function runTrail(id, key, hhmm) {
  return `${id}-${key}-${hhmm}`;
}

/** Planned times of one run on one ET calendar day. A run with no cron has none. */
export function occurrencesOn(run, date) {
  if (!run || !run.cron) return [];
  const c = parseCron(run.cron);
  const day = addDays(date, 0);
  if (!dayMatches(c, day)) return [];
  const key = dateKey(day);
  const out = [];
  for (const hour of c.hours) {
    for (const minute of c.minutes) {
      const hhmm = `${pad2(hour)}${pad2(minute)}`;
      out.push({
        runId: run.id,
        dateKey: key,
        hhmm,
        time: `${pad2(hour)}:${pad2(minute)}`,
        minuteOfDay: hour * 60 + minute,
        ts: etToUtc(day.year, day.month, day.day, hour, minute),
        trail: runTrail(run.id, key, hhmm),
      });
    }
  }
  return out;
}

/**
 * Status of one planned time.
 * ran: its trail exists. Otherwise proposed or paused runs stay planned.
 * upcoming: later than now. unknown: older than what we could read. missed: past with no match.
 */
export function occurrenceStatus(occ, run, { now, trails, coverageOldest = null }) {
  if (trails && trails.has(occ.trail)) return 'ran';
  if (run.status === 'proposed' || run.status === 'paused') return 'planned';
  if (occ.ts > now) return 'upcoming';
  if (coverageOldest == null || occ.ts < coverageOldest) return 'unknown';
  return 'missed';
}

function rowFor(run) {
  return run.kind === 'box' ? 'box' : run.owner;
}

const emptyCounts = () => ({ ran: 0, missed: 0, upcoming: 0, planned: 0, unknown: 0 });

/**
 * Builds the whole Planned runs view.
 * `entries` are LogMem entries (only `trail` is read). `coverageOldest` is the timestamp of the
 * oldest entry that was read, or null when the read covered everything that exists.
 * @param {{ now?: number, entries?: Array<{ trail?: string | null } | null>, coverageOldest?: number | null,
 *   coverageComplete?: boolean, runs?: Array<any>, source?: string }} [opts]
 */
export function buildPlannedRuns({
  now = Date.now(),
  entries = [],
  coverageOldest = null,
  coverageComplete = false,
  runs = PLANNED_RUNS,
  source = 'code',
} = {}) {
  const trails = new Set(
    (Array.isArray(entries) ? entries : [])
      .map((e) => (e && typeof e.trail === 'string' ? e.trail : null))
      .filter((t) => t && /-\d{8}-\d{4}$/.test(t)),
  );
  const oldest = coverageComplete ? -Infinity : coverageOldest;
  const week = weekOf(now);
  const todayKey = dateKey(etParts(now));
  const nowEt = etParts(now);

  const days = week.map((d) => {
    const key = dateKey(d);
    const blocks = [];
    for (const run of runs) {
      for (const occ of occurrencesOn(run, d)) {
        blocks.push({ ...occ, row: rowFor(run), status: occurrenceStatus(occ, run, { now, trails, coverageOldest: oldest }) });
      }
    }
    blocks.sort((a, b) => a.minuteOfDay - b.minuteOfDay || a.runId.localeCompare(b.runId));
    const inWindow = blocks.filter(
      (b) => b.minuteOfDay >= DAY_START_HOUR * 60 && b.minuteOfDay < DAY_END_HOUR * 60,
    );
    const counts = emptyCounts();
    for (const b of blocks) counts[b.status] += 1;
    const byRow = Object.fromEntries(OWNER_ROWS.map((r) => [r.id, emptyCounts()]));
    for (const b of blocks) if (byRow[b.row]) byRow[b.row][b.status] += 1;
    return {
      dateKey: key,
      year: d.year,
      month: d.month,
      day: d.day,
      weekday: d.weekday,
      isToday: key === todayKey,
      blocks: inWindow,
      outsideWindow: blocks.length - inWindow.length,
      counts,
      byRow,
    };
  });

  const runList = runs.map((run) => ({
    ...run,
    row: rowFor(run),
    cadence: describeCron(run.cron),
    picker: cronToScheduleValue(run.cron),
    nextRun: nextRunAfter(run, now),
  }));

  return {
    zone: ZONE,
    source,
    planTrail: PLAN_TRAIL,
    window: { startHour: DAY_START_HOUR, endHour: DAY_END_HOUR, quietStartHour: QUIET_START_HOUR, quietEndHour: QUIET_END_HOUR },
    now,
    nowMinuteOfDay: nowEt.hour * 60 + nowEt.minute,
    todayKey,
    rows: OWNER_ROWS,
    runs: runList,
    days,
    ranCount: days.reduce((n, d) => n + d.counts.ran, 0),
    coverage: { oldest: coverageComplete ? null : coverageOldest, complete: coverageComplete },
    urgentTriggers: URGENT_TRIGGERS,
    openItems: OPEN_ITEMS,
  };
}

/** Next planned time after `now`, searched over 8 days. Null when the run has no times. */
export function nextRunAfter(run, now) {
  if (!run || !run.cron) return null;
  const start = etParts(now);
  for (let i = 0; i < 8; i += 1) {
    const d = addDays(start, i);
    const hit = occurrencesOn(run, d).find((o) => o.ts > now);
    if (hit) return { ts: hit.ts, dateKey: hit.dateKey, time: hit.time, weekday: d.weekday };
  }
  return null;
}

// ---------- cadence text and picker value ----------

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function clock(hour, minute) {
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${h12}:${pad2(minute)} ${hour < 12 ? 'AM' : 'PM'}`;
}

/**
 * Maps a cron to the picker's ScheduleValue: daily, weekdays or weekly with days.
 * Returns null for cadences the picker cannot show (every 30 min, hourly, every 2 hours, several times a day).
 */
export function cronToScheduleValue(cron) {
  if (!cron) return null;
  const c = parseCron(cron);
  if (!c.domAny || c.months.length !== 12) return null;
  if (c.minutes.length !== 1 || c.hours.length !== 1) return null;
  const time = `${pad2(c.hours[0])}:${pad2(c.minutes[0])}`;
  if (c.dowAny) return { frequency: 'daily', time, days: [] };
  const days = c.dow;
  if (days.length === 5 && [1, 2, 3, 4, 5].every((d) => days.includes(d))) return { frequency: 'weekdays', time, days };
  return { frequency: 'weekly', time, days };
}

/** One plain sentence for any cron the plan uses. */
export function describeCron(cron) {
  if (!cron) return 'No times set.';
  const c = parseCron(cron);
  const parts = String(cron).trim().split(/\s+/);
  const dayText = c.dowAny ? 'every day' : `every ${c.dow.map((d) => DAY_NAMES[d]).join(', ')}`;
  if (parts[1] === '*' && parts[0].startsWith('*/')) return `Every ${parts[0].slice(2)} minutes, ${dayText}, ET.`;
  if (parts[1] === '*' && c.minutes.length === 1) return `Every hour at :${pad2(c.minutes[0])}, ${dayText}, ET.`;
  if (parts[1].startsWith('*/') && c.minutes.length === 1) {
    return `Every ${parts[1].slice(2)} hours at :${pad2(c.minutes[0])}, ${dayText}, ET.`;
  }
  const times = [];
  for (const h of c.hours) for (const m of c.minutes) times.push(clock(h, m));
  return `${times.join(', ')} ET, ${dayText}.`;
}
