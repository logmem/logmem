// Path and denial rules for the Next dashboard.
// Workspace screens are /space/[space]/[page]. /app is the existing customer
// app on the main site and is not a route in this app.

export const SPACE_PAGES = Object.freeze([
  'today',
  'inbox',
  'chat',
  'schedule',
  'work',
  'agents',
  'activity',
  'access',
]);

export const SELECT_SPACE_PATH = '/select-space';
export const ACCESS_DENIED_PATH = '/space/denied';

const SPACE_ID = /^[a-z0-9][a-z0-9._-]{0,63}$/;

export function validSpaceId(space) {
  return typeof space === 'string' && SPACE_ID.test(space) && !space.includes('..');
}

export function spacePath(space, page = 'today') {
  if (!validSpaceId(space) || !SPACE_PAGES.includes(page)) return SELECT_SPACE_PATH;
  return `/space/${space}/${page}`;
}

/** Only same-site dashboard paths may be a sign-in return target. */
export function safeReturnTo(path) {
  if (path === SELECT_SPACE_PATH) return path;
  if (typeof path !== 'string' || path.includes('..') || path.includes('\\') || path.includes('//')) {
    return SELECT_SPACE_PATH;
  }
  const match = /^\/space\/([^/]+)\/([^/]+)$/.exec(path);
  if (!match) return SELECT_SPACE_PATH;
  return spacePath(match[1], match[2]);
}

export const RENEW_PATH = '/renew';
/** proxy.ts puts the requested path here, so a renewed sign-in returns to the same screen. */
export const PATH_HEADER = 'x-logmem-path';

const AGENT_SEGMENT = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;

/** Like safeReturnTo, and it also keeps the settings and agent pages. */
export function safeRenewTarget(path) {
  if (typeof path !== 'string') return SELECT_SPACE_PATH;
  const match = /^\/space\/([^/]+)\/(settings|agents\/([^/]+))$/.exec(path);
  if (!match) return safeReturnTo(path);
  const [, space, page, agent] = match;
  if (!validSpaceId(space) || (agent && (!AGENT_SEGMENT.test(agent) || agent.includes('..')))) return SELECT_SPACE_PATH;
  return `/space/${space}/${page}`;
}

export function renewHref(path) {
  return `${RENEW_PATH}?returnTo=${encodeURIComponent(safeRenewTarget(path))}`;
}

/**
 * True when this browser had a Clerk session. Its 60 s token may only be stale, so it is worth
 * one renewal. This grants nothing: the server still verifies the new token.
 */
export function hasSessionCookie(cookie) {
  return String(cookie || '').split(';').some((part) => {
    const at = part.indexOf('=');
    const name = part.slice(0, at).trim();
    const value = part.slice(at + 1).trim();
    if (/^__session(_[\w-]+)?$/.test(name)) return value !== '';
    return /^__client_uat(_[\w-]+)?$/.test(name) && Number(value) > 0;
  });
}

/**
 * Workspace membership and role checks use these codes.
 * not_found is how the workspace layer reports "not a member" and "no such space".
 * forbidden is a role that cannot take the action. Neither is a missing dashboard page.
 */
export function isMembershipDenial(error) {
  if (!error || typeof error !== 'object') return false;
  return error.code === 'not_found' || error.code === 'forbidden';
}

export function isSignInRequired(error) {
  if (!error || typeof error !== 'object') return false;
  return error.code === 'sign_in_required';
}
