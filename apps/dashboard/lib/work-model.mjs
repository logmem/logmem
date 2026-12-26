// Pure view model for the Next.js Work route (/space/[space]/work).
import { openWaits } from '../../../src/core/links.mjs';
import { countWord, shortName } from './inbox-model.mjs';

const STAGE_ORDER = ['blocked', 'active', 'open', 'done'];

export function normalizeJobs(rawJobs = []) {
  if (!Array.isArray(rawJobs)) return [];
  return rawJobs
    .filter((j) => j && typeof j === 'object' && j.milestone !== true)
    .map((j) => {
      const stage = typeof j.stage === 'string' && j.stage.trim() ? j.stage.trim().toLowerCase() : 'open';
      const ts = Number(j.last?.ts || j.stage_at || 0);
      return {
        id: String(j.id || ''),
        title: String(j.title || j.id || 'Untitled job'),
        stage,
        owner: j.owner ? shortName(String(j.owner)) : null,
        ownerIsPerson: String(j.owner || '').startsWith('human:'),
        plan: j.plan ? String(j.plan) : null,
        track: j.track ? String(j.track) : null,
        due: j.due ? String(j.due) : null,
        blockedNote:
          j.blocked_on && typeof j.blocked_on === 'object' && j.blocked_on.note
            ? String(j.blocked_on.note)
            : null,
        blockedType: typeof j.blocked_on?.type === 'string' ? j.blocked_on.type : null,
        blockedRef: typeof j.blocked_on?.ref === 'string' ? j.blocked_on.ref : null,
        /** The decisions and tasks it still waits on. Only an answer ends such a wait. */
        waits: openWaits(j).map((w) => ({ type: w.type, ref: w.ref ? String(w.ref) : null, note: String(w.note || '') })),
        /** With the stage, it tells the server which version of the job this screen shows. */
        stageAt: Number(j.stage_at) || 0,
        lastSummary: j.last?.summary ? String(j.last.summary) : null,
        updatedAt: Number.isFinite(ts) && ts > 0 ? ts : null,
      };
    })
    .filter((j) => j.id)
    .sort((a, b) => {
      const ia = STAGE_ORDER.indexOf(a.stage);
      const ib = STAGE_ORDER.indexOf(b.stage);
      const ra = ia === -1 ? 99 : ia;
      const rb = ib === -1 ? 99 : ib;
      if (ra !== rb) return ra - rb;
      return (b.updatedAt || 0) - (a.updatedAt || 0);
    });
}

export function stageCounts(jobs = []) {
  const c = { all: jobs.length, active: 0, blocked: 0, open: 0, done: 0 };
  for (const j of jobs) {
    if (j.stage === 'active') c.active += 1;
    else if (j.stage === 'blocked') c.blocked += 1;
    else if (j.stage === 'done') c.done += 1;
    else c.open += 1;
  }
  return c;
}

export function filterJobsByStage(jobs = [], stage = 'all') {
  if (stage === 'all') return jobs;
  if (stage === 'open') {
    return jobs.filter((j) => !['active', 'blocked', 'done'].includes(j.stage));
  }
  return jobs.filter((j) => j.stage === stage);
}

/** The column of the board a job stands in. A stage nobody knows is in Open. */
export const columnOf = (job) => (['active', 'blocked', 'done'].includes(job.stage) ? job.stage : 'open');

/**
 * The jobs with the moves this person just made on top. A move stays until the server shows it.
 * `moves` maps a job id to { to, at }. `at` is the time the server saved it, or missing while it saves.
 */
export function applyMoves(jobs, moves) {
  const moved = [], rest = [];
  for (const j of jobs) {
    const m = moves[j.id];
    if (!m || (m.at && j.stageAt >= m.at)) rest.push(j);
    else moved.push({ ...j, stage: m.to, stageAt: m.at ?? j.stageAt, blockedNote: null, blockedType: null, blockedRef: null, moving: true });
  }
  // The newest change stands first, as it will after the next read.
  return moved.length ? [...moved, ...rest] : jobs;
}

/** The sentence under the title of Work. */
export function workSentence({ all, active, blocked }) {
  if (!all) return 'Each job has one owner, one stage and its own log.';
  const moving = `${countWord(active)} ${active === 1 ? 'job is' : 'jobs are'} moving.`;
  return blocked ? `${moving} ${countWord(blocked)} ${blocked === 1 ? 'is' : 'are'} blocked.` : `${moving} None is blocked.`;
}

/** Whole percent. It says 100 only when every job is done, and 0 only when none is. */
export function donePercent(done, total) {
  if (!total) return 0;
  return done === total ? 100 : Math.min(99, Math.max(done ? 1 : 0, Math.round((done / total) * 100)));
}
