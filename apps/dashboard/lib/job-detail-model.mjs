// Pure view models for the job page and the task page. Every field comes from the stored record.
import { seenKey } from './activity-model.mjs';
import { shortName } from './inbox-model.mjs';

const RECORD_ID = /^[A-Za-z0-9_][A-Za-z0-9_.:@+-]{0,199}$/;
const text = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);

/** A job id or a task trail from the address bar, or null when it cannot be one. */
export function recordId(raw) {
  let id;
  try {
    id = decodeURIComponent(String(raw || ''));
  } catch {
    return null;
  }
  return RECORD_ID.test(id) && !id.includes('..') ? id : null;
}

/** Only http and https links become links. Anything else stays plain text. */
export function safeHref(value) {
  try {
    const url = new URL(String(value || '').trim());
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
  } catch {
    return null;
  }
}

const entryRow = (e) => ({
  ts: Number(e.ts) || 0,
  kind: String(e.kind || 'entry'),
  by: shortName(e.by),
  /** The author as stored, for the logo and the name. */
  byRef: String(e.by || ''),
  summary: String(e.summary || ''),
  trail: text(e.trail),
  origin: text(e.origin),
  // The same mark as in normalizeEntries.
  unverified: e.unverified === true,
});

/** The log rows. The key stays the same when newer entries push a row down, so an open row stays open. */
const logRows = (entries) => {
  const seen = new Map();
  return entries.map(entryRow).map((e) => ({ ...e, key: seenKey(seen, [e.ts, e.trail || '', e.kind, e.byRef, e.summary]) }));
};

/** The job page. Null when the space has no such job. */
export function buildJobDetail(view) {
  if (!view || (!view.who && !(view.log || []).length)) return null;
  const who = view.who || {};
  const now = view.now || {};
  const owner = now.owner || who.owner || null;
  const blocked = now.blocked_on && typeof now.blocked_on === 'object' ? now.blocked_on : null;
  const stage = text(now.stage)?.toLowerCase() || 'open';
  return {
    id: String(view.id),
    title: text(who.title) || String(view.id),
    desc: text(who.desc),
    evidence: text(who.evidence),
    stage,
    owner: owner ? shortName(owner) : null,
    /** The stored owner. A reassignment names it, so the server can refuse a change on old data. */
    ownerRef: String(owner || ''),
    ownerIsPerson: String(owner || '').startsWith('human:'),
    /** A walkthrough makes the job wait, so a finished job takes none. The writer needs a plain job id. */
    canWalk: Boolean(view.who) && stage !== 'done' && /^[A-Za-z0-9_.-]{1,120}$/.test(String(view.id)),
    plan: text(who.plan),
    track: text(who.track),
    due: text(who.due),
    next: stage === 'done' ? null : text(now.next),
    blockedNote: text(blocked?.note),
    blockedType: text(blocked?.type),
    blockedRef: text(blocked?.ref),
    decisions: (view.open_asks || []).map((a) => ({ trail: String(a.trail), summary: String(a.summary || ''), by: shortName(a.by), ts: Number(a.ts) || 0 })),
    tasks: (view.tasks || []).map((t) => ({ trail: String(t.trail), summary: String(t.summary || ''), to: String(t.to || ''), by: String(t.by || ''), steps: Number(t.steps) || 0, stepsDone: Number(t.steps_done) || 0 })),
    log: logRows(view.log || []),
    nextCursor: text(view.next_cursor),
  };
}

/** Comments, newest first. */
export function buildComments(discussion) {
  return (discussion?.entries || []).map((e) => ({ ...entryRow(e), action: text(e.payload?.interaction) || 'comment' }));
}

/** Who a task is from or for. An account id tells the reader nothing. */
const personName = (ref, person) => (ref === person ? 'you' : /^human:user_/.test(String(ref)) ? 'a teammate' : shortName(ref));

/** The task page. Only the person it is for, the one who asked, and a fleet admin may read it. */
export function buildTask(rec, person, operator = false) {
  if (!rec || (rec.to !== person && rec.by !== person && !operator)) return null;
  const w = rec.walkthrough || {};
  const done = new Set(rec.steps_done || []);
  return {
    trail: String(rec.trail),
    summary: String(rec.summary || 'Task'),
    by: personName(rec.by, person),
    to: personName(rec.to, person),
    toRef: String(rec.to || ''),
    mine: rec.to === person,
    asked: rec.by === person,
    canFinish: rec.to === person || operator,
    /** Only the person who wrote it may edit it, until the first tick. */
    canEdit: rec.by === person && !rec.done && !rec.started_at && done.size === 0,
    job: String(rec.where || '').startsWith('job:') ? String(rec.where).slice(4) : null,
    rev: Number.isInteger(rec.rev) ? rec.rev : 0,
    time: text(w.time),
    place: text(w.place),
    due: text(w.due),
    doneWhen: text(w.done_when),
    reply: text(w.reply) || '',
    steps: (w.steps || []).map((s, i) => ({ title: String(s.title), go: text(s.go), href: safeHref(s.go), detail: text(s.detail), cmd: text(s.cmd), see: text(s.see), done: done.has(i) })),
    closed: rec.done ? (rec.outcome === 'cant_do' ? { cantDo: true, note: text(rec.reason) } : { cantDo: false, note: text(rec.note) }) : null,
  };
}
