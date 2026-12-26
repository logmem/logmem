// Pure rules for the Plans pages. The same rules as the vanilla Plans page (public/app/plans-model.js).
import { countWord, shortName } from './inbox-model.mjs';

const ISO = /^\d{4}-\d{2}-\d{2}/;
const DAY = 86_400_000;
export const PRIORITIES = Object.freeze([
  { id: 'p0', label: 'Top priority' },
  { id: 'active', label: 'Active' },
  { id: 'parked', label: 'Paused' },
]);
const NONE = 'none';
const known = (status) => (PRIORITIES.some((p) => p.id === status) ? status : NONE);
export const priorityLabel = (status) => PRIORITIES.find((p) => p.id === status)?.label ?? 'Not set';
const rank = (status) => {
  const at = PRIORITIES.findIndex((p) => p.id === status);
  return at === -1 ? PRIORITIES.length : at;
};
const text = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);
/** Why a plan waits and, when an agent gave it, when it can move again. */
const pauseReason = (lane) => {
  const why = text(lane?.why);
  const until = text(lane?.until);
  return why && until ? `${why} · until ${until}` : why;
};
const percent = (done, total) => (total ? Math.round((done / total) * 100) : 0);

export const todayISO = (now = Date.now()) => new Date(now).toISOString().slice(0, 10);

/** The plan name from the address bar. Old jobs can name a plan with spaces, so any short text is allowed. */
export function planName(raw) {
  try {
    const name = decodeURIComponent(String(raw || ''));
    return name && name.length <= 200 ? name : null;
  } catch {
    return null;
  }
}

/** A job is overdue when its due date has passed and it is not done. */
export function isOverdue(job, today) {
  return typeof job?.due === 'string' && ISO.test(job.due) && job.stage !== 'done' && job.due.slice(0, 10) < today;
}

function daysUntil(date, today) {
  if (typeof date !== 'string' || !ISO.test(date)) return null;
  const days = Math.round((Date.parse(`${date.slice(0, 10)}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / DAY);
  return Number.isFinite(days) ? days : null;
}

export function dayText(days) {
  if (days == null) return null;
  if (days === 0) return 'today';
  const n = Math.abs(days);
  return `${days > 0 ? 'in ' : ''}${n} ${n === 1 ? 'day' : 'days'}${days < 0 ? ' ago' : ''}`;
}

/** One row per plan. Top priority first, then Active, Paused and Not set. "general" is last. */
export function buildPlanRows(lanes = [], jobs = [], now = Date.now()) {
  const today = todayISO(now);
  const late = new Map();
  for (const j of jobs) if (j?.plan && j.milestone !== true && isOverdue(j, today)) late.set(j.plan, (late.get(j.plan) || 0) + 1);
  return lanes
    .map((l) => {
      const general = l.id === 'general';
      const total = Number(l.jobs) || 0;
      const done = Number(l.done) || 0;
      return {
        id: String(l.id),
        title: general ? 'Not in a plan' : text(l.title) || String(l.id),
        general,
        status: general ? NONE : known(l.lane?.status),
        why: pauseReason(l.lane),
        total,
        done,
        percent: percent(done, total),
        blocked: Number(l.blocked_count) || 0,
        overdue: late.get(l.id) || 0,
        next: l.next_milestone ? { title: String(l.next_milestone.title), date: text(l.next_milestone.date) } : null,
      };
    })
    .sort((a, b) => Number(a.general) - Number(b.general) || rank(a.status) - rank(b.status) || b.total - a.total || a.title.localeCompare(b.title));
}

/** Days before its date when a milestone with open jobs reads At risk. */
const AT_RISK_DAYS = 3;
function milestoneStatus(milestone, jobs, days, today) {
  if (milestone.stage === 'done') return 'done';
  if (days != null && days < 0) return 'overdue';
  const open = jobs.filter((j) => j.stage !== 'done');
  const risk = open.some((j) => j.stage === 'blocked' || isOverdue(j, today)) || (days != null && days <= AT_RISK_DAYS && open.length > 0);
  return risk ? 'at_risk' : 'on_track';
}

/** What a blocked job waits on, in plain words. */
function waitsOn(job) {
  if (job.stage !== 'blocked') return null;
  const w = job.blocked_on;
  if (!w) return 'Blocked with no reason given';
  if (w.parked) return w.note ? `Paused: ${w.note}` : 'Paused';
  if (w.type === 'agent') return `Waits on ${w.ref ? shortName(w.ref) : 'an agent'}`;
  if (w.type === 'decision') return 'Waits on a decision';
  if (w.type === 'task') return 'Waits on a person';
  return 'Waits on something outside the team';
}

const STAGE_ORDER = ['blocked', 'active', 'open', 'done'];
const stageRank = (stage) => (STAGE_ORDER.includes(stage) ? STAGE_ORDER.indexOf(stage) : 2);
const jobRows = (jobs, today) =>
  jobs
    .map((j) => ({ id: String(j.id), title: String(j.title), stage: String(j.stage), owner: j.owner ? shortName(j.owner) : null, ownerRef: j.owner ? String(j.owner) : null, due: text(j.due), overdue: isOverdue(j, today), waits: waitsOn(j) }))
    .sort((a, b) => stageRank(a.stage) - stageRank(b.stage) || a.title.localeCompare(b.title));

/** One plan with its milestones in date order. Null when the space has no such plan. */
export function buildPlanDetail(view, name, now = Date.now()) {
  // The server opens another plan when it does not know the name.
  if (!view?.plan || view.plan !== name) return null;
  const today = todayISO(now);
  const items = (view.tracks || []).flatMap((t) => t.items || []);
  const used = new Set();
  const milestones = [...(view.milestones || [])]
    .sort((a, b) => String(a.date || '9999').localeCompare(String(b.date || '9999')))
    .map((m) => {
      // A job names its milestone by id. Older jobs use the start of the title ("M1: Launch").
      const mine = items.filter((i) => i.milestone && (i.milestone === m.id || String(m.title || '').startsWith(`${i.milestone}:`)));
      for (const i of mine) used.add(i.id);
      const days = daysUntil(m.date, today);
      return { id: String(m.id), title: String(m.title), date: text(m.date), days, criteria: text(m.criteria), status: milestoneStatus(m, mine, days, today), done: mine.filter((i) => i.stage === 'done').length, jobs: jobRows(mine, today) };
    });
  const done = items.filter((i) => i.stage === 'done').length;
  return {
    id: view.plan,
    title: view.plan === 'general' ? 'Not in a plan' : text(view.title) || view.plan,
    general: view.plan === 'general',
    desc: text(view.desc),
    status: view.plan === 'general' ? NONE : known(view.lane?.status),
    why: pauseReason(view.lane),
    total: items.length,
    done,
    percent: percent(done, items.length),
    blocked: items.filter((i) => i.stage === 'blocked' && !i.blocked_on?.parked).length,
    overdue: items.filter((i) => isOverdue(i, today)).length,
    milestones,
    loose: jobRows(items.filter((i) => !used.has(i.id)), today),
  };
}

/** The line to show after a saved change. */
export function priorityNotice(title, status, demoted = []) {
  const moved = demoted.length ? ` ${demoted.join(', ')} moved to Active.` : '';
  return `${title} is now ${priorityLabel(status)}.${moved}`;
}

/** The sentence under the title of Plans. */
export function plansSentence(plans = []) {
  const n = plans.filter((p) => !p.general).length;
  if (!n) return 'Every job belongs to one plan.';
  const top = plans.find((p) => p.status === 'p0');
  return `${countWord(n)} ${n === 1 ? 'plan' : 'plans'}. ${top ? `${top.title} has top priority.` : 'None has top priority.'}`;
}
