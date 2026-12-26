// Pure view model for one request between agents. Every field comes from the stored record.
import { shortName } from './inbox-model.mjs';

const text = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);

/** Where to comment on a request in the Inbox list. A row read from an old log has no record of its own. */
export function requestHref(space, item) {
  if (item.source !== 'agent_log') return `/space/${space}/requests/${encodeURIComponent(item.id)}#comments`;
  const job = /^job:(.+)$/.exec(String(item.where ?? ''))?.[1];
  return job ? `/space/${space}/work/${encodeURIComponent(job)}#comments` : `/space/${space}/activity`;
}

/** What became of a request: a short label, its tone and the reason that was stored. */
function outcome(rec, now) {
  if (rec.response === 'open') return Number(rec.deadline) < now ? { label: 'Overdue', tone: 'danger', note: null } : { label: 'Waiting', tone: 'warning', note: null };
  const said = text(rec.disposition);
  if (said === 'manager-resolved') return { label: 'Resolved', tone: 'neutral', note: null };
  if (said === 'archived-stale') return { label: 'Archived', tone: 'neutral', note: null };
  const ended = /^(withdrawn|closed): ?([\s\S]*)$/.exec(said ?? '');
  if (ended) return { label: ended[1] === 'closed' ? 'Closed' : 'Withdrawn', tone: 'neutral', note: text(ended[2]) };
  if (rec.response === 'declined') return { label: 'Declined', tone: 'danger', note: said === 'declined' ? null : said };
  return { label: said === 'accepted' ? 'Accepted' : 'Answered', tone: 'success', note: null };
}

/** The request page. Null when this space has no such request. */
export function buildRequest(rec, namespace, now) {
  if (!rec?.id || rec.space !== namespace) return null;
  const where = text(rec.where);
  return {
    id: String(rec.id),
    summary: text(rec.summary) || 'Request',
    from: shortName(rec.from),
    to: shortName(rec.to),
    /** The stored recipient. The server refuses an answer when it is no longer this one. */
    toRef: String(rec.to || ''),
    toAgent: !String(rec.to || '').startsWith('human:'),
    open: rec.response === 'open',
    where: where ? shortName(where) : null,
    job: /^job:(.+)$/.exec(where ?? '')?.[1] ?? null,
    createdAt: Number(rec.created_at) || 0,
    deadline: Number(rec.deadline) || 0,
    settledBy: rec.settled_by ? shortName(rec.settled_by) : null,
    settledAt: Number(rec.settled_at) || 0,
    ...outcome(rec, now),
  };
}
