// Path and denial rules for the Next dashboard.
// Workspace screens are /space/[space]/[page]. /app is the existing customer
// app on the main site and is not a route in this app.

import { planName } from '../plans-model.mjs';

export const SPACE_PAGES = Object.freeze([
  'today',
  'inbox',
  'decisions',
  'chat',
  'schedule',
  'work',
  'plans',
  'agents',
  'activity',
  'recall',
  'knowledge',
  'health',
  'access',
]);

export const SELECT_SPACE_PATH = '/select-space';
export const ACCESS_DENIED_PATH = '/space/denied';
/** The only page a suspended account can open. It reads no workspace. */
export const SUSPENDED_PATH = '/suspended';

const SPACE_ID = /^[a-z0-9][a-z0-9._-]{0,63}$/;

export function validSpaceId(space) {
  return typeof space === 'string' && SPACE_ID.test(space) && !space.includes('..');
}

export function spacePath(space, page = 'today') {
  if (!validSpaceId(space) || !SPACE_PAGES.includes(page)) return SELECT_SPACE_PATH;
  return `/space/${space}/${page}`;
}

/** The page that accepts an invitation. Its address never holds the token. */
export const INVITE_PATH = '/invite';
/** Holds the invitation token through sign-in. Only the server can read it. */
export const INVITE_COOKIE = 'lm_invite';
const INVITE_TOKEN = /^lmi_[A-Za-z0-9_-]{43}$/;

/**
 * An emailed link is /select-space?invite=<token>. proxy.ts moves the token into a cookie before
 * anything else runs, so sign-in, its return page and later logs never see it.
 * Returns null for any other address. A token of the wrong form gives { token: null }.
 */
export function inviteHandoff(pathname, searchParams) {
  if ((pathname !== SELECT_SPACE_PATH && pathname !== INVITE_PATH) || !searchParams.has('invite')) return null;
  const token = searchParams.get('invite');
  return { token: INVITE_TOKEN.test(token) ? token : null };
}

/** Where an upgrade link leads. The path holds the plan, so it survives sign-in. */
const UPGRADE_PATH = /^\/upgrade\/(dev|pro|team|scale)\/(monthly|annual)$/;

/**
 * The plan and interval of an upgrade page, or null.
 * @returns {{ plan: string, interval: 'monthly' | 'annual' } | null}
 */
export function upgradeChoice(path) {
  const match = UPGRADE_PATH.exec(String(path));
  return match ? { plan: match[1], interval: /** @type {'monthly' | 'annual'} */ (match[2]) } : null;
}

/**
 * The pricing page links to /app?upgrade=pro&interval=annual. Returns the upgrade page for that link, or null.
 * The plans and the default interval are those of public/app/upgrade-model.js.
 */
export function upgradeHandoff(pathname, searchParams) {
  if (!['/', '/app', SELECT_SPACE_PATH].includes(pathname)) return null;
  const plan = String(searchParams.get('upgrade') || '').toLowerCase();
  const interval = String(searchParams.get('interval') || '').toLowerCase();
  const path = `/upgrade/${plan}/${interval === 'annual' ? 'annual' : 'monthly'}`;
  return upgradeChoice(path) ? path : null;
}

/** Only same-site dashboard paths may be a sign-in return target. */
export function safeReturnTo(path) {
  if (path === SELECT_SPACE_PATH || path === INVITE_PATH || upgradeChoice(path)) return path;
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

// An id may hold : @ or +, which a link writes as %3A, %40 or %2B.
const RECORD_SEGMENT = /^[A-Za-z0-9_](?:[A-Za-z0-9._:@+-]|%3A|%40|%2B){0,199}$/i;

/** The billing part of a settings address, built again from known values only. */
function billingQuery(params) {
  if (params.get('tab') !== 'billing') return '';
  const choice = upgradeChoice(`/upgrade/${params.get('plan')}/${params.get('interval')}`);
  if (choice) return `?tab=billing&plan=${choice.plan}&interval=${choice.interval}`;
  const bought = upgradeChoice(`/upgrade/${params.get('checkout')}/monthly`);
  return bought ? `?tab=billing&checkout=${bought.plan}` : '?tab=billing';
}

/** Like safeReturnTo, and it also keeps the settings page and the agent, job, plan, task, decision, request, channel and walkthrough pages. */
export function safeRenewTarget(path) {
  if (typeof path !== 'string') return SELECT_SPACE_PATH;
  const settings = /^(\/space\/[^/?]+\/settings)\?(.*)$/.exec(path);
  if (settings) {
    const page = safeRenewTarget(settings[1]);
    return page === settings[1] ? page + billingQuery(new URLSearchParams(settings[2])) : page;
  }
  const match = /^\/space\/([^/]+)\/(settings|work\/([^/]+)\/walkthrough|tasks\/([^/]+)\/(?:edit|walk)|(?:agents|work|plans|tasks|decisions|requests|knowledge)\/([^/]+))$/.exec(path);
  if (!match) return safeReturnTo(path);
  const [, space, page, ofJob, ofTask, own] = match;
  const record = ofJob ?? ofTask ?? own;
  if (page.startsWith('plans/')) {
    // An old plan name may hold spaces or accents, so it is decoded, checked and encoded again.
    const name = planName(record);
    if (!validSpaceId(space) || !name || /[/\\\p{Cc}]|\.\./u.test(name)) return SELECT_SPACE_PATH;
    return `/space/${space}/plans/${encodeURIComponent(name)}`;
  }
  if (!validSpaceId(space) || (record && (!RECORD_SEGMENT.test(record) || record.includes('..')))) return SELECT_SPACE_PATH;
  return `/space/${space}/${page}`;
}

export function renewHref(path) {
  return `${RENEW_PATH}?returnTo=${encodeURIComponent(safeRenewTarget(path))}`;
}

/** Sign-in, then back to the page the person asked for. The fallback is for a path that is no dashboard page. */
export function signInHref(path, fallback = SELECT_SPACE_PATH) {
  const asked = safeRenewTarget(path);
  return `/sign-in?returnTo=${encodeURIComponent(asked === SELECT_SPACE_PATH ? safeRenewTarget(fallback) : asked)}`;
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

/** The JSON answer of an API route when the front door refuses an account, or null for any other error. */
export function accountRefusal(error) {
  if (!error || typeof error !== 'object') return null;
  if (error.name === 'SuspensionStoreError') return { status: 503, error: 'backend_unavailable' };
  return error.code === 'account_suspended' ? { status: 403, error: 'account_suspended' } : null;
}
