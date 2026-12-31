// Page addresses hold private text: claim tokens, space, agent and job names, and typed searches.
// Analytics gets the pattern of the page only, such as /space/[space]/agents/[agent].

/** Every page of the dashboard. A test compares this list with the app folder. */
export const PAGE_PATTERNS = [
  '/',
  '/admin/billing',
  '/claim/[token]',
  '/invite',
  '/renew',
  '/select-space',
  '/sign-in',
  '/space/denied',
  '/space/[space]/access',
  '/space/[space]/activity',
  '/space/[space]/agents',
  '/space/[space]/agents/[agent]',
  '/space/[space]/chat',
  '/space/[space]/decisions',
  '/space/[space]/decisions/[trail]',
  '/space/[space]/health',
  '/space/[space]/inbox',
  '/space/[space]/knowledge',
  '/space/[space]/knowledge/[channel]',
  '/space/[space]/plans',
  '/space/[space]/plans/[plan]',
  '/space/[space]/recall',
  '/space/[space]/requests/[id]',
  '/space/[space]/schedule',
  '/space/[space]/settings',
  '/space/[space]/tasks/[trail]',
  '/space/[space]/tasks/[trail]/edit',
  '/space/[space]/tasks/[trail]/walk',
  '/space/[space]/today',
  '/space/[space]/work',
  '/space/[space]/work/[job]',
  '/space/[space]/work/[job]/walkthrough',
  '/suspended',
  '/upgrade/[plan]/[interval]',
];

const parts = (path) => path.split('/').filter(Boolean);
const TABLE = PAGE_PATTERNS.map((pattern) => ({ pattern, segments: parts(pattern) }));

/** The pattern of a page address. An address that is not in the list gives /other, never its own text. */
export function pagePattern(pathname) {
  const segments = parts(String(pathname || '/'));
  if (segments[0] === 'sign-in') return '/sign-in';
  const hit = TABLE.find((row) => row.segments.length === segments.length
    && row.segments.every((s, i) => s.startsWith('[') || s === segments[i]));
  return hit ? hit.pattern : '/other';
}

/** The event with a clean address: no names, no query and no fragment. Null means: send nothing. */
export function cleanEvent(event) {
  try {
    const url = new URL(event.url);
    return { ...event, url: url.origin + pagePattern(url.pathname) };
  } catch {
    return null;
  }
}
