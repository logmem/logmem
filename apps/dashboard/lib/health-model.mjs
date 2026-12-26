// Pure rules for the Health page: requests that wait, the daily check, and the saved receipts.
// The page only shows what the server recorded. A field that was not recorded is said to be unknown.
import { decisionJobHref } from './decisions-model.mjs';
import { countWord, shortName } from './inbox-model.mjs';

const DAY = 86_400_000;
const OLD_MS = 48 * 3600e3;
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
export const CHECK_JOB = 'logmem-dogfood';
export const SLOTS = ['morning', 'midday', 'closeout'];

const list = (v) => (Array.isArray(v) ? v : []);
const count = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null);
const text = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);

/** A deadline before the creation time is a wrong record, so it does not count as late. */
function isOverdue(item, now) {
  const due = Number(item.deadline);
  const made = Number(item.created_at);
  return Number.isFinite(due) && due > 0 && due < now && (item.created_at == null || (made > 0 && made <= now && due >= made));
}

export function toRequest(item, space, now = Date.now()) {
  const overdue = isOverdue(item, now);
  const to = String(item.to || '');
  return {
    key: String(item.id || item.request_trail || `${item.from}-${item.created_at}`),
    trail: text(item.request_trail),
    type: text(item.type) ?? 'handoff',
    from: shortName(item.from) || 'unknown',
    to: shortName(to) || 'unknown',
    agentHref: to.startsWith('agent:') ? `/space/${space}/agents/${encodeURIComponent(to.slice(6))}` : null,
    summary: text(item.summary) ?? 'No summary recorded',
    where: text(item.where),
    href: decisionJobHref(space, item.where),
    createdAt: count(item.created_at),
    deadline: count(item.deadline),
    overdue,
    old: overdue && now - Number(item.deadline) >= OLD_MS,
    // No index item exists, so nobody can settle it from the Inbox yet.
    indexed: item.read_only !== true && Boolean(item.id),
  };
}

export function filterRequests(rows, filter) {
  if (filter === 'overdue') return rows.filter((r) => r.overdue);
  if (filter === 'unindexed') return rows.filter((r) => !r.indexed);
  return rows;
}

const RESULT = {
  paused: { label: 'Paused', tone: 'neutral' },
  pass: { label: 'Pass', tone: 'success' },
  low: { label: 'Low volume', tone: 'warning' },
  fail: { label: 'Fail', tone: 'danger' },
  unknown: { label: 'Unknown', tone: 'neutral' },
};

function toDay(d) {
  const kind = d.paused === true ? 'paused' : d.pass === true ? 'pass' : d.health_pass === true ? 'low' : d.pass === false ? 'fail' : 'unknown';
  const agents = Array.isArray(d.agents) ? d.agents.length : null;
  const handoffs = count(d.handoffs);
  const accepted = count(d.accepted);
  const signal = (key, label, short, value, note) => ({ key, label, short, value, note, active: value !== null && value > 0 });
  return {
    date: String(d.date),
    result: { kind, ...RESULT[kind] },
    entries: count(d.entries),
    optOuts: count(d.mirror_opt_out),
    window: Array.isArray(d.window) && d.window.length === 2 ? d.window : null,
    trail: `dogfoodCheck-${d.date}`,
    signals: [
      signal('mirror', 'Missing copies', 'missing copies', d.mirror_checked === true ? count(d.mirror_mismatches) : null, d.mirror_checked === true ? 'in this check window' : 'the copy check was off'),
      signal('unanswered', 'Requests with no answer after 24 hours', 'unanswered', count(d.unanswered_24h), 'on that day, not now'),
      signal('degraded', 'Degraded sessions', 'degraded', count(d.degraded_sessions), 'recorded that day'),
    ],
    volume: [
      { label: 'At least 3 agents reported', value: agents, pass: agents === null ? null : agents >= 3 },
      { label: 'At least 1 request', value: handoffs, pass: handoffs === null ? null : handoffs >= 1 },
      { label: 'Every request accepted', value: accepted === null || handoffs === null ? null : `${accepted} of ${handoffs}`, pass: accepted === null || handoffs === null ? null : accepted >= handoffs },
    ],
  };
}

export function filterDays(days, filter) {
  return filter === 'all' ? days : days.filter((d) => d.signals.some((s) => s.key === filter && s.active));
}

/** Full UTC days with no saved check. Today does not count, because its check may still come. */
export function missedDays(lastDate, now = Date.now()) {
  return Math.max(0, Math.floor(now / DAY) - Math.floor(Date.parse(lastDate) / DAY) - 1);
}

/**
 * The first date the 7-day gate can pass, if every day from now on passes. A paused day does not
 * count and does not break the run, which is the rule of gate() in scripts/dogfood-check.mjs.
 * Null when the gate passes, when the seven days are there already, or when the check does not run.
 */
export function earliestPass(days, gate, now = Date.now()) {
  const rows = list(days).filter((d) => d && ISO_DAY.test(String(d.date))).sort((a, b) => a.date.localeCompare(b.date));
  if (gate?.pass || !rows.length) return null;
  const last = rows.at(-1);
  // No date can be promised while the check is paused or stopped.
  if (last.paused || missedDays(last.date, now)) return null;
  let streak = 0;
  let after = null;
  for (const d of rows.toReversed()) {
    const at = Date.parse(d.date);
    if (after !== null && after - at !== DAY) break;
    after = at;
    if (d.paused) continue;
    if (d.pass !== true) break;
    streak += 1;
  }
  if (streak >= 7) return null;
  return { streak, date: new Date(Date.parse(last.date) + (7 - streak) * DAY).toISOString().slice(0, 10) };
}

/** The `audit` view as the three parts of the page. A part is null when it could not be read. */
export function buildHealth(view, space, now = Date.now()) {
  const pending = view?.pending ?? {};
  const counts = pending.counts ?? {};
  const requests = list(pending.items).map((i) => toRequest(i, space, now));
  const total = count(pending.total) ?? requests.length;
  const errors = {};
  for (const e of list(view?.data_errors)) {
    const type = String(e?.type ?? 'unknown').replaceAll('_', ' ');
    errors[type] = (errors[type] ?? 0) + 1;
  }

  let check = null;
  if (view?.source_status?.audit !== 'error') {
    const raw = list(view?.days).filter((d) => d && ISO_DAY.test(String(d.date)));
    const days = raw.map(toDay).sort((a, b) => b.date.localeCompare(a.date));
    const gate = view?.gate ?? {};
    check = {
      days,
      pass: gate.pass === true,
      passing: count(gate.days_passing) ?? 0,
      earliest: earliestPass(raw, gate, now),
      missed: days.length ? missedDays(days[0].date, now) : 0,
      deliverable: { job: text(view?.deliverable?.job), stage: text(view?.deliverable?.stage) ?? 'missing' },
    };
  }

  const receipts = view?.source_status?.receipts === 'error' ? null : list(view?.slots)
    .filter((a) => SLOTS.some((s) => a?.slots?.[s]?.attempts?.length))
    .map((a) => ({
      agent: String(a.agent),
      date: text(a.date),
      slots: SLOTS.map((s) => ({ slot: s, state: text(a.slots?.[s]?.state) ?? 'unknown', attempts: list(a.slots?.[s]?.attempts).length })),
    }))
    .sort((a, b) => a.agent.localeCompare(b.agent));

  return {
    requests,
    total,
    handoffs: count(counts.handoffs) ?? 0,
    others: (count(counts.seats) ?? 0) + (count(counts.directed) ?? 0),
    overdue: count(counts.overdue) ?? 0,
    complete: view?.coverage === 'full',
    dataErrors: Object.entries(errors).map(([type, n]) => ({ type, count: n })),
    check,
    receipts,
  };
}

/** The sentence under the title of Health. */
export function healthSentence({ total, overdue }) {
  if (!total) return 'No request waits for an answer.';
  return `${countWord(total)} ${total === 1 ? 'request waits' : 'requests wait'} for an answer. ${overdue ? `${countWord(overdue)} ${overdue === 1 ? 'is' : 'are'} overdue.` : 'None is overdue.'}`;
}
