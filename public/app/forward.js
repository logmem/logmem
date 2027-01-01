// Starts the page at /app. On logmem.si it sends the person to the same page of the new dashboard.
// Everywhere else, and with ?old=1 or ?operator=1, it starts the old dashboard. A self-hosted install has only that one.
// The part after # never reaches a server, so this runs in the browser.
export const NEW = 'https://app.logmem.si';

/** True when the old dashboard opens. */
export function stays({ hostname, search }) {
  const q = new URLSearchParams(search);
  return hostname !== 'logmem.si' || q.get('old') === '1' || q.get('operator') === '1';
}

const enc = encodeURIComponent;
const dec = (s) => { try { return decodeURIComponent(s); } catch { return s; } };
const withId = (page) => ({ id }) => page + (id ? '/' + enc(id) : '');
const settings = (tabs) => ({ a }) => '/settings' + (tabs.includes(a) ? '?tab=' + a : '');
const DISCUSSION = { job: '/work/', task: '/tasks/', decision: '/decisions/', plan: '/plans/', coord: '/requests/' };
const PAGES = new Map(Object.entries({
  needs: () => '/inbox', queue: () => '/inbox', decisions: () => '/decisions',
  blockers: () => '/work', work: () => '/work', jobs: () => '/work', 'new-task': () => '/work',
  job: withId('/work'), write: ({ a }) => '/work' + (a ? '/' + enc(a) + '/walkthrough' : ''),
  walk: ({ b }) => (b ? '/tasks/' + enc(b) + '/walk' : '/inbox'),
  discussion: ({ a, rest }) => (Object.hasOwn(DISCUSSION, a) && rest ? DISCUSSION[a] + enc(rest) + (a === 'coord' ? '' : '#comments') : '/inbox'),
  plans: () => '/plans', lanes: () => '/plans', plan: withId('/plans'),
  agents: () => '/agents', agent: withId('/agents'),
  activity: () => '/activity', log: () => '/activity', recall: ({ id }) => '/recall' + (id ? '?q=' + enc(id) : ''),
  channels: withId('/knowledge'), knowledge: () => '/knowledge',
  chat: () => '/chat', health: () => '/health', audit: () => '/health', slots: () => '/schedule', access: () => '/access',
  settings: settings(['export', 'import']), account: settings(['billing', 'export', 'import']),
}));

/** The path in the new dashboard. `ctx` has the spaces of the person and the one they used last. */
export function target(search, hash, ctx = {}) {
  const q = new URLSearchParams(search);
  if (q.get('invite')) return '/select-space?invite=' + enc(q.get('invite'));
  if (q.get('claim')) return '/claim/' + enc(q.get('claim'));
  if (['dev', 'pro', 'team', 'scale'].includes(q.get('upgrade'))) return '/upgrade/' + q.get('upgrade') + (q.get('interval') === 'annual' ? '/annual' : '/monthly');
  const [page, ...parts] = hash.replace(/^#\/?/, '').split('/').map(dec);
  if (page === 'admin-billing') return '/admin/billing';
  const [a = '', b = ''] = parts;
  const named = page === 'walk' ? (ctx.spaces || []).find((s) => s.namespace === a)?.id : null;
  const space = named || ctx.spaceId;
  if (!space) return '/select-space';
  if (q.get('billing')) return '/space/' + enc(space) + '/settings?tab=billing';
  const to = PAGES.get(page);
  return '/space/' + enc(space) + (to ? to({ a, b, id: parts.join('/'), rest: parts.slice(1).join('/') }) : '/today');
}

/** The spaces from the server. Signed out or no answer: the space this browser used last, if any. */
async function context() {
  try {
    const res = await fetch('/api/session', { credentials: 'same-origin', signal: AbortSignal.timeout(4000) });
    if (res.ok) {
      const { user, spaces = [], selected } = await res.json();
      const saved = JSON.parse(localStorage.getItem('lm-context-' + user.id) || 'null');
      return { spaces, spaceId: spaces.some((s) => s.id === saved?.spaceId) ? saved.spaceId : selected?.spaceId };
    }
  } catch { /* the saved space is the next best */ }
  try {
    const key = Object.keys(localStorage).find((k) => k.startsWith('lm-context-'));
    return { spaceId: key && JSON.parse(localStorage.getItem(key))?.spaceId };
  } catch { return {}; }
}

if (typeof window !== 'undefined') {
  if (stays(location)) await import('./main.js');
  else {
    const path = target(location.search, location.hash, await context());
    // Without a referrer, Clerk does not start an extra sign-in trip for a visitor from another host.
    const meta = document.createElement('meta');
    meta.name = 'referrer';
    meta.content = 'no-referrer';
    document.head.append(meta);
    location.replace(NEW + path);
  }
}
