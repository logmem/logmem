// Pure rules for the setup guide on the Brief. The prompts and the client list are the public site's own
// (public/app), so the site, both dashboards and the skills say the same thing.
import { AGENT_CLIENTS } from '../../../public/app/agent-clients.js';
import { humanPrompt, musePrompt } from '../../../public/app/go-prompt.js';
import { CLIENTS as LISTED } from '../../../public/connect-prompt.js';
import { startPrompt } from '../../../public/app/start-prompt.js';
export { developerSeedPrompt, seedPrompt } from '../../../public/app/seed-prompt.js';

export const PHASES = ['agent', 'task', 'team'];
export const CLIENTS = Object.entries(AGENT_CLIENTS).map(([id, c]) => ({ id, name: id === 'vaulted-key' ? 'Another agent' : c.name }));

/** An entry that a real agent wrote itself. A handoff from a person and the sample work are also in an agent's log. */
export const ownEntry = (id, entry) => entry?.by === `agent:${id}` && entry.via !== 'business-demo';

/** Agents with a log whose newest entry is not their own. An older entry can still be. */
export const unproven = (view) => (view.agents || []).filter((a) => a.last && !ownEntry(a.id, a.last)).map((a) => String(a.id));

/**
 * What the space itself proves. An agent counts after it writes an entry, and sample work never counts.
 * `also` names agents with an older entry of their own.
 */
export function setupFacts(view, collaborator, also = []) {
  const wrote = (view.agents || []).filter((a) => ownEntry(a.id, a.last) || also.includes(String(a.id))).map((a) => String(a.id));
  const task = (view.plans || []).some((p) => Number(p.jobs) > (Number(p.sample_jobs) || 0));
  return {
    agents: wrote,
    task,
    collaborator,
    /** Nothing is here yet, so the guide takes the place of the empty lists. */
    fresh: !(view.agents || []).length && !(view.plans || []).length && !(view.needs_items || []).length && !(view.recent || []).length && !view.import_receipt,
  };
}

/** What to show. Null when nothing is left, or when a failed read would make the steps wrong. */
export function setupFor(view, collaborator, also = []) {
  if (view.coverage?.errors?.length) return null;
  const facts = setupFacts(view, collaborator, also);
  // An unknown answer about the team is never shown as "nobody else is here".
  if (facts.agents.length && facts.task && collaborator !== false) return null;
  return facts;
}

/** The steps that are done, with the person's own choice to work alone. */
export function setupProgress(facts, solo) {
  const done = { agent: facts.agents.length > 0, task: facts.task, team: facts.collaborator === true || solo };
  const next = PHASES.find((p) => !done[p]) ?? null;
  return { done, count: PHASES.filter((p) => done[p]).length, next };
}

/** What a browser kept for one person and one space. Any other shape is ignored. */
export function readPrefs(raw) {
  let v = {};
  try {
    v = JSON.parse(raw || '{}') || {};
  } catch {
    // Broken text counts as nothing saved.
  }
  const job = v.job && /^task-[a-z0-9-]{8,64}$/.test(v.job.id) && typeof v.job.title === 'string' ? { id: v.job.id, title: v.job.title } : null;
  return {
    open: typeof v.open === 'boolean' ? v.open : null,
    solo: v.solo === true,
    client: clientId(v.client),
    title: typeof v.title === 'string' ? v.title.slice(0, 120) : '',
    job,
  };
}

export const clientId = (value) => (CLIENTS.some((c) => c.id === value) ? value : '');

/** A link from the public setup pages: ?setup=guided&client=<id>. */
export function guidedLink(search) {
  const q = new URLSearchParams(search);
  return q.get('setup') === 'guided' ? { client: clientId(q.get('client')) } : null;
}

/** The task to save. The same title keeps its id, so a second try after a lost answer adds one task. */
export function taskAttempt(title, last, mint) {
  const clean = title.trim();
  return last?.title === clean ? last : { id: `task-${mint()}`, title: clean };
}

/** How one client connects. */
export function clientSetup(id) {
  const c = AGENT_CLIENTS[id];
  /** The connect page has steps for this client by name. */
  const listed = LISTED.includes(c.name);
  return {
    name: id === 'vaulted-key' ? 'your agent' : c.name,
    /** The name it writes under. An agent of another kind can have any name. */
    agent: id === 'vaulted-key' ? null : id,
    /** key: the agent needs a key from Agent access. web: only its own setup page can connect it. */
    how: c.path === 'key' ? 'key' : id === 'chatgpt' ? 'web' : 'prompt',
    prompt: id === 'muse' ? musePrompt() : id === 'vaulted-key' || id === 'chatgpt' ? null : humanPrompt(c.name),
    start: id === 'vaulted-key' ? null : startPrompt(id),
    listed,
    steps: id === 'chatgpt' ? 'https://logmem.si/plugin#chatgpt-setup' : `https://logmem.si/connect${listed ? `#${encodeURIComponent(c.name)}` : ''}`,
  };
}
