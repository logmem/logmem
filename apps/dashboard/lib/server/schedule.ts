import 'server-only';
import { buildView } from '../../../../src/http/view.mjs';
import { requireSpace } from './auth';
import { buildSchedule } from '../schedule-model.mjs';
import { buildPlannedRuns, weekOf, etToUtc, runsFromDefinitions, DEFINITIONS_JOB } from '../planned-runs-model.mjs';

export interface ScheduleShift {
  id: string;
  agent: string;
  surface: string;
  startedAt: number;
  lastAt: number;
  state: string;
  statusLabel: string;
  doing: string | null;
}

export interface ScheduleDueItem {
  id: string;
  title: string;
  due: string;
  isMilestone: boolean;
  owner: string | null;
  stage: string;
  plan: string | null;
}

export type PlannedRunStatus = 'ran' | 'missed' | 'upcoming' | 'planned' | 'unknown';
export type PlannedRunCounts = Record<PlannedRunStatus, number>;

export interface PlannedRunBlock {
  runId: string;
  dateKey: string;
  hhmm: string;
  time: string;
  minuteOfDay: number;
  ts: number;
  trail: string;
  row: string;
  status: PlannedRunStatus;
}

export interface PlannedRunDay {
  dateKey: string;
  year: number;
  month: number;
  day: number;
  weekday: number;
  isToday: boolean;
  blocks: PlannedRunBlock[];
  outsideWindow: number;
  counts: PlannedRunCounts;
  byRow: Record<string, PlannedRunCounts>;
}

export interface PlannedRunDef {
  id: string;
  title: string;
  owner: string | null;
  kind: 'agent' | 'box';
  cron: string | null;
  postsTo: string;
  reachesMikey: 'digest' | 'urgent' | 'never';
  status: string;
  highlight?: boolean;
  note?: string;
  row: string;
  cadence: string;
  picker: { frequency: 'daily' | 'weekdays' | 'weekly'; time: string; days: number[] } | null;
  nextRun: { ts: number; dateKey: string; time: string; weekday: number } | null;
}

export interface PlannedRunsData {
  zone: string;
  source: string;
  planTrail: string;
  window: { startHour: number; endHour: number; quietStartHour: number; quietEndHour: number };
  now: number;
  nowMinuteOfDay: number;
  todayKey: string;
  rows: { id: string; label: string }[];
  runs: PlannedRunDef[];
  days: PlannedRunDay[];
  ranCount: number;
  coverage: { oldest: number | null; complete: boolean };
  urgentTriggers: string[];
  openItems: { id: string; label: string; state: 'set' | 'open'; detail: string }[];
}

export interface ScheduleData {
  shifts: ScheduleShift[];
  upcoming: ScheduleDueItem[];
  planned: PlannedRunsData | null;
  unavailable: boolean;
  now: number;
}

const MAX_LOG_PAGES = 6;

/**
 * Reads recent entries back to the start of this ET week, so ID-YYYYMMDD-HHMM trails can be
 * matched. Stops after MAX_LOG_PAGES pages. Anything older than what was read is shown as unknown.
 */
async function readRunEntries(redis: unknown, namespace: string, now: number) {
  const [monday] = weekOf(now);
  const weekStart = etToUtc(monday.year, monday.month, monday.day, 0, 0);
  const entries: { trail?: string; ts?: number }[] = [];
  let cursor: number | undefined;
  let oldest: number | null = null;
  let complete = false;
  for (let page = 0; page < MAX_LOG_PAGES; page += 1) {
    const view: any = await buildView(redis as any, namespace, 'log', cursor ? { limit: 500, cursor } : { limit: 500 }, now);
    const rows: any[] = Array.isArray(view?.entries) ? view.entries : [];
    for (const e of rows) {
      entries.push({ trail: typeof e?.trail === 'string' ? e.trail : undefined, ts: Number(e?.ts) });
      const ts = Number(e?.ts);
      if (ts > 0 && (oldest === null || ts < oldest)) oldest = ts;
    }
    const next = view?.next_cursor;
    if (view?.coverage?.source === 'index' && view?.coverage?.end === true) complete = true;
    if (complete || next == null || (oldest !== null && oldest < weekStart)) break;
    cursor = Number(next);
  }
  return { entries, oldest, complete };
}

/** Reads muse's schedule definitions from the job. Falls back to the code copy if the job can't be read. */
async function readDefinitions(redis: unknown, namespace: string, now: number) {
  try {
    const view: any = await buildView(redis as any, namespace, 'job', { id: DEFINITIONS_JOB }, now);
    return runsFromDefinitions(Array.isArray(view?.log) ? view.log : []);
  } catch {
    return runsFromDefinitions([]);
  }
}

export async function getScheduleData(space: string): Promise<ScheduleData> {
  const viewer = await requireSpace(space, 'read');
  const now = Date.now();
  try {
    const [agentsView, jobsView]: any[] = await Promise.all([
      buildView(viewer.redis, viewer.namespace, 'agents', {}, now),
      buildView(viewer.redis, viewer.namespace, 'jobs', {}, now),
    ]);
    const { shifts, upcoming } = buildSchedule(agentsView?.agents, jobsView?.jobs);
    let planned: PlannedRunsData | null = null;
    try {
      const [{ entries, oldest, complete }, defs] = await Promise.all([
        readRunEntries(viewer.redis, viewer.namespace, now),
        readDefinitions(viewer.redis, viewer.namespace, now),
      ]);
      planned = buildPlannedRuns({
        now,
        entries,
        coverageOldest: oldest,
        coverageComplete: complete,
        runs: defs.runs,
        source: defs.source,
      }) as PlannedRunsData;
    } catch {
      planned = null;
    }
    return { shifts, upcoming, planned, unavailable: false, now };
  } catch {
    return { shifts: [], upcoming: [], planned: null, unavailable: true, now };
  }
}
