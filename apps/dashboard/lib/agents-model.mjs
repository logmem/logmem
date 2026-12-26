// Pure view model for the Next.js Agents route (/space/[space]/agents).
import { countWord, shortName } from './inbox-model.mjs';

export function normalizeAgents(rawAgents = []) {
  if (!Array.isArray(rawAgents)) return [];
  return rawAgents
    .filter((a) => a && typeof a === 'object' && a.id)
    .map((a) => {
      const state = typeof a.seen?.state === 'string' ? a.seen.state : 'unknown';
      const label = typeof a.seen?.label === 'string' && a.seen.label ? a.seen.label : state;
      const doing =
        (typeof a.now?.doing === 'string' && a.now.doing.trim()) ||
        (typeof a.now?.current_task === 'string' && a.now.current_task.trim()) ||
        (a.now?.job ? `On ${a.now.job}` : null);
      const lastTs = Number(a.last?.ts || a.shift?.ts || 0);
      return {
        id: String(a.id),
        name: shortName(String(a.who?.name || a.id)),
        role: typeof a.who?.role === 'string' ? a.who.role : null,
        state,
        statusLabel: label,
        doing,
        blocked: Boolean(a.now?.blocked),
        job: a.now?.job ? String(a.now.job) : null,
        surface: a.shift?.surface ? String(a.shift.surface) : a.last?.via ? String(a.last.via) : null,
        recapSummary: a.recap?.summary ? String(a.recap.summary) : null,
        recapMode: a.recap?.mode ? String(a.recap.mode) : null,
        lastTs: Number.isFinite(lastTs) && lastTs > 0 ? lastTs : null,
      };
    })
    .sort((a, b) => (b.lastTs || 0) - (a.lastTs || 0));
}

/** The three groups of the tiles and the filter bar. */
export const presenceOf = (a) => (a.state === 'active' ? 'active' : a.state === 'idle' || a.state === 'recent' ? 'idle' : 'quiet');

/** What one agent shows as its state: blocked first, then what it does. */
export function agentStatus(a) {
  if (a.blocked) return { state: 'blocked', label: 'Blocked' };
  const state = presenceOf(a);
  if (state === 'active') return { state, label: a.doing ? 'Working' : 'Waiting' };
  return { state, label: state === 'idle' ? 'Idle' : 'Quiet' };
}

export const AGENT_FILTERS = [
  ['all', 'All', () => true],
  ['active', 'Active', (a) => presenceOf(a) === 'active'],
  ['idle', 'Idle', (a) => presenceOf(a) === 'idle'],
  ['quiet', 'Quiet', (a) => presenceOf(a) === 'quiet'],
  ['blocked', 'Blocked', (a) => a.blocked],
  ['no-now', 'No current work', (a) => !a.doing],
];

/** The agents that match the text and the chosen filter. */
export function filterAgents(agents = [], { filter = 'all', query = '' } = {}) {
  const q = query.trim().toLowerCase();
  const match = AGENT_FILTERS.find(([id]) => id === filter)?.[2] ?? (() => true);
  return agents.filter((a) => match(a) && (!q || [a.id, a.name, a.role, a.doing, a.recapSummary, a.surface].filter(Boolean).join(' ').toLowerCase().includes(q)));
}

/** The sentence under the title of Agents. */
export function agentsSentence({ total, active }) {
  if (!total) return 'Agents appear here when they write to this space.';
  const some = active ? countWord(active) : 'None';
  return `${some} of ${countWord(total).toLowerCase()} ${total === 1 ? 'agent' : 'agents'} wrote recently. This does not show whether an agent can be reached.`;
}

export function agentCounts(agents = []) {
  let active = 0;
  let idle = 0;
  let quiet = 0;
  for (const a of agents) {
    const p = presenceOf(a);
    if (p === 'active') active += 1;
    else if (p === 'idle') idle += 1;
    else quiet += 1;
  }
  return { total: agents.length, active, idle, quiet };
}
