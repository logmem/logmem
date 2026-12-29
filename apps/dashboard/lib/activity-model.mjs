// Pure view model for the Next.js Activity route (/space/[space]/activity).
import { whoLabel } from './inbox-model.mjs';

const GROUPS = {
  assigned: 'work',
  progress: 'work',
  done: 'work',
  shared: 'work',
  research: 'work',
  checkup: 'work',
  feedback: 'work',
  handoff: 'handoff',
  accepted: 'handoff',
  stuck: 'signal',
  alert: 'signal',
  memo: 'signal',
  huddle: 'signal',
  approval: 'decision',
  decided: 'decision',
  pivot: 'decision',
  problem: 'error',
  fix: 'error',
  started: 'system',
  ping: 'system',
  recap: 'system',
  joined: 'system',
  setup: 'system',
};

export function entryKindGroup(kind) {
  if (!kind) return 'neutral';
  return GROUPS[String(kind).toLowerCase()] || 'neutral';
}

/** The agent in the address of a filtered Activity page, such as `agent:atlas`. Anything else is null. */
export function authorParam(raw) {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return typeof value === 'string' && /^agent:[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/.test(value) ? value : null;
}

/**
 * The choices of the filter: every agent of the space and every agent on the page, with the chosen one always there.
 * @param {string[]} agents @param {{by: string | null}[]} entries @param {string | null} chosen
 */
export function authorChoices(agents = [], entries = [], chosen = null) {
  const refs = [...agents.map((id) => `agent:${id}`), ...entries.map((e) => (e.by && !e.by.includes(':') ? `agent:${e.by}` : e.by)), chosen];
  return [...new Set(refs.filter(authorParam))].sort((a, b) => a.localeCompare(b));
}

export function normalizeEntries(rawEntries = []) {
  if (!Array.isArray(rawEntries)) return [];
  const seen = new Map();
  return rawEntries
    .filter((e) => e && typeof e === 'object')
    .map((e) => {
      const ts = Number(e.ts || 0);
      const kind = e.kind ? String(e.kind) : 'memo';
      return {
        key: seenKey(seen, [ts, e.trail || '', kind, e.by || '', e.where || '']),
        ts: Number.isFinite(ts) && ts > 0 ? ts : 0,
        kind,
        group: entryKindGroup(kind),
        by: e.by ? String(e.by) : null,
        actor: whoLabel(e.by) ?? 'unknown',
        summary: String(e.summary || '(no summary)'),
        where: e.where ? String(e.where) : null,
        trail: e.trail ? String(e.trail) : null,
        origin: e.origin ? String(e.origin) : null,
        via: e.via ? String(e.via) : null,
        // The server could not match this decision to its question and a valid signature.
        unverified: e.unverified === true,
      };
    })
    .sort((a, b) => b.ts - a.ts);
}

/** The same entry keeps its key when newer entries push it down the list. */
export function seenKey(seen, parts) {
  const key = parts.join('|');
  const n = seen.get(key) || 0;
  seen.set(key, n + 1);
  return n ? `${key}#${n}` : key;
}

/**
 * The newest page together with the older pages a person loaded. A refresh moves the newest page up,
 * so the older pages keep a copy of what they joined. Null when a gap opened between the two.
 */
export function joinOlder(newest = [], held = []) {
  if (!held.length || !newest.length) return null;
  if (newest.at(-1).ts > held[0].ts) return null;
  const keys = new Set(newest.map((e) => e.key));
  return [...newest, ...held.filter((e) => !keys.has(e.key))].sort((a, b) => b.ts - a.ts);
}

export function groupCounts(entries = []) {
  const counts = { all: entries.length, work: 0, handoff: 0, signal: 0, decision: 0, error: 0, system: 0 };
  for (const e of entries) {
    if (e.group in counts) counts[e.group] += 1;
  }
  return counts;
}

export function filterEntriesByGroup(entries = [], group = 'all') {
  if (group === 'all') return entries;
  return entries.filter((e) => e.group === group);
}
