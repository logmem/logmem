// Pure rules for decisions. The Inbox and the Decisions page use the same ones.
import { approveProblem, decisionLock } from './actions-model.mjs';
import { relativeTime, shortName, sortDecisionsUrgency, whoLabel } from './inbox-model.mjs';

const text = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);

/** One waiting ask from the server's decisions view, with safe defaults. */
export function toDecision(a) {
  return {
    trail: String(a.trail ?? ''),
    summary: String(a.summary ?? 'Untitled decision'),
    by: String(a.by ?? 'unknown'),
    to: a.to ? String(a.to) : undefined,
    ts: Number(a.ts) || 0,
    where: a.where ? String(a.where) : undefined,
    ask_digest: a.ask_digest ? String(a.ask_digest) : undefined,
    deferred: a.deferred ?? null,
    payload: a.payload ?? {},
  };
}

/** The page of one decision, at its comments. */
export const decisionCommentsHref = (space, trail) => `/space/${space}/decisions/${encodeURIComponent(trail)}#comments`;

/** The page of the job a decision belongs to, or null. */
export function decisionJobHref(space, where) {
  const job = /^job:(.+)$/.exec(String(where ?? ''))?.[1];
  return job ? `/space/${space}/work/${encodeURIComponent(job)}` : null;
}

const VERDICT = { approve: { label: 'Approved', tone: 'success' }, reject: { label: 'Changes requested', tone: 'danger' } };

function toAnswered(space, { ask, answer }) {
  const payload = answer?.payload ?? {};
  return {
    trail: String(ask.trail),
    summary: text(ask.summary) ?? 'Untitled decision',
    askedBy: shortName(ask.by),
    answeredBy: answer?.by ? shortName(answer.by) : null,
    at: Number(answer?.ts) || 0,
    verdict: (Object.hasOwn(VERDICT, String(payload.verdict)) && VERDICT[payload.verdict]) || { label: 'Answered', tone: 'neutral' },
    note: text(payload.note),
    action: text(ask.payload?.action),
    where: ask.where ? shortName(ask.where) : null,
    href: decisionJobHref(space, ask.where),
  };
}

/** The three sections of the page. A postponed ask still waits, so it is not in Open. */
export function splitDecisions(view, space) {
  const waiting = sortDecisionsUrgency(view?.waiting).map(toDecision);
  const decided = Array.isArray(view?.decided) ? view.decided : [];
  return {
    open: waiting.filter((d) => !d.deferred),
    later: waiting.filter((d) => d.deferred),
    answered: decided.filter((r) => r?.ask).map((r) => toAnswered(space, r)).sort((a, b) => b.at - a.at),
  };
}

/** Every search word must be in the row. */
export function filterAnswered(rows, { query = '', agent = '' } = {}) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return rows.filter((d) => {
    if (agent && d.askedBy !== agent) return false;
    const row = [d.summary, d.askedBy, d.answeredBy, d.verdict.label, d.note, d.action, d.where].join(' ').toLowerCase();
    return words.every((w) => row.includes(w));
  });
}

/** The answered list as plain text, for a report or a chat. */
export function answeredText(rows, space) {
  const line = (d) => [d.summary, d.verdict.label, d.answeredBy ?? 'unknown', d.at ? new Date(d.at).toISOString() : 'time unknown', `trail ${d.trail}`].join(' | ');
  return ['LogMem answered decisions', `Space: ${space}`, ...rows.map((d) => `- ${line(d)}`)].join('\n');
}

/** What the decision card shows, and what this person can do with it. */
export function toTrayItem(d, { space, person, canApprove, now }) {
  const where = d.where ? d.where.replace(/^job:/, '') : undefined;
  const irreversible = d.payload?.reversible !== true;
  return {
    trail: d.trail,
    digest: d.ask_digest,
    summary: d.summary,
    by: d.by,
    byLabel: whoLabel(d.by, person) ?? 'unknown',
    ageLabel: relativeTime(d.ts, now),
    whereLabel: where,
    commentHref: decisionCommentsHref(space, d.trail),
    action: d.payload?.action,
    touches: where,
    blockedAgent: irreversible ? whoLabel(d.by, person) ?? undefined : undefined,
    irreversible,
    deferred: Boolean(d.deferred),
    deferredText: d.deferred ? `Postponed ${relativeTime(d.deferred.at, now)} by ${whoLabel(d.deferred.by, person) ?? 'unknown'}${text(d.deferred.note) ? `: ${text(d.deferred.note)}` : ''}` : undefined,
    locked: decisionLock(d, { person, canApprove }),
    approveProblem: approveProblem(d),
  };
}

/** A decision that can join a batch: this person can approve it now, and it can be undone. */
export const canBatch = (item) => item.irreversible === false && !item.locked && !item.approveProblem && Boolean(item.digest);

/** One pick is for one version of the action. A new version must be picked again. */
export const pickKey = (item) => `${item.trail} ${item.digest}`;

const LOST = (res) => res.unknown || res.status === 401 || res.status >= 500 || res.code === 'account_suspended';

/**
 * Answers several decisions, one after the other. The server checks each one. A batch never sends a
 * confirmation, so the server refuses an approval that cannot be undone. When LogMem does not answer,
 * the rest is not sent.
 */
export async function answerMany(items, verdict, note, send) {
  const saved = [];
  const failed = [];
  let stopped = false;
  for (const item of items) {
    if (stopped) {
      failed.push({ item, error: 'Not sent, because the answer before it did not go through.' });
      continue;
    }
    if (!canBatch(item)) {
      failed.push({ item, error: 'Answer this decision on its own.' });
      continue;
    }
    const res = await send({ trail: item.trail, verdict, expected_hash: item.digest, ...(note ? { note } : {}) });
    if (res.ok) saved.push(item);
    else {
      failed.push({ item, error: res.error });
      stopped = LOST(res);
    }
  }
  return { saved, failed };
}
