// Server-side authorization for the dashboard.
// Identity is the Clerk session cookie, checked in-process by the same
// customerSession the root /api/session route uses (it also asks Clerk whether
// the session was revoked). Sign-in is the Clerk <SignIn /> page at /sign-in.
// A signed-in person who is not a member of the space is sent to the
// access-denied page. Membership failures are not missing pages.
// A suspended account is refused here, before any page, server read or API route behind this file.
// A Clerk or storage failure is thrown so the error boundary can show it.
import 'server-only';
import { cache } from 'react';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { isSuspendedSafe } from '../../../../src/http/admin-roles.mjs';
import { customerSession } from '../../../../src/http/clerk.mjs';
import { customerRedis } from '../../../../src/http/jail.mjs';
import { WorkspaceError } from '../../../../src/http/workspaces.mjs';
import { listViewerWorkspaces as readViewerWorkspaces, resolveDashboardViewer, workspaceReader } from './viewer';
import { retryOnce } from '../live-model.mjs';
import {
  ACCESS_DENIED_PATH,
  hasSessionCookie,
  isMembershipDenial,
  isSignInRequired,
  PATH_HEADER,
  renewHref,
  safeReturnTo,
  SELECT_SPACE_PATH,
  signInHref,
  spacePath,
  SUSPENDED_PATH,
  validSpaceId,
} from './routes.mjs';

type Session = { status: string; userId?: string; email?: string; sessionId?: string };

async function nodeRequest() {
  const h = await headers();
  return {
    headers: {
      cookie: h.get('cookie') ?? '',
      host: h.get('host') ?? 'logmem.si',
      origin: h.get('origin') ?? '',
      'x-forwarded-proto': h.get('x-forwarded-proto') ?? 'https',
    },
  };
}

export { safeReturnTo, spacePath, validSpaceId };

async function redirectForAccessError(error: unknown, returnTo: string): Promise<never> {
  if (isSignInRequired(error)) redirect(signInHref((await headers()).get(PATH_HEADER), returnTo));
  if (isMembershipDenial(error)) redirect(ACCESS_DENIED_PATH);
  throw error;
}

// The layout, the page and its data all ask who this is. React cache answers them from one Clerk
// check per request. It never outlives the request, so a revoked session is refused on the next one.
const verifySession = cache(async () => {
  const req = await nodeRequest();
  const origin = `${req.headers['x-forwarded-proto']}://${req.headers.host}`;
  try {
    // One more try: a short failure must not replace an open screen with the error page.
    const session = (await retryOnce(() => customerSession(req, {
      env: process.env,
      url: new URL('/api/session', origin).toString(),
    }))) as Session;
    return { req, session };
  } catch {
    // Service failure is not a sign-out. Surface it to the error boundary.
    throw new Error('session_unavailable');
  }
});

// The list and the access check of one request use the same workspace records. React cache drops both with the request.
const viewerListing = cache((userId: string) => {
  const readRecord = workspaceReader();
  return { readRecord, workspaces: readViewerWorkspaces(userId, { readRecord }) };
});

// One read per request, like the session. A record that cannot be read throws SuspensionStoreError:
// nobody comes in, and nobody is called suspended.
const isSuspended = cache((userId: string): Promise<boolean> =>
  retryOnce(() => isSuspendedSafe(userId, (...cmd: string[]) => customerRedis(process.env)(...cmd))));

/** A page goes to the suspended page. An API route throws, and guarded() answers with 403. */
async function refuseSuspended(userId: string) {
  if (!(await isSuspended(userId))) return;
  if ((await headers()).get(PATH_HEADER)?.startsWith('/api/')) throw new WorkspaceError('account_suspended', 403);
  redirect(SUSPENDED_PATH);
}

/** Verified session, or a redirect to renew it or sign in. Expired auth is never shown as "denied". */
async function requireSignedIn(returnTo: string) {
  const { req, session } = await verifySession();
  if (session.status !== 'signed-in' || !session.userId) {
    // Clerk tokens last 60 s, so a sleeping tab returns with a stale one. Renew it on the same
    // screen first. /renew goes to sign-in when that fails.
    const path = (await headers()).get(PATH_HEADER);
    if (hasSessionCookie(req.headers.cookie)) redirect(renewHref(path ?? returnTo));
    redirect(signInHref(path, returnTo));
  }
  return { req, session: session as Required<Pick<Session, 'userId'>> & Session };
}

/** A signed-in person whose account is not suspended. */
export async function requireSession(returnTo: string) {
  const signedIn = await requireSignedIn(returnTo);
  await refuseSuspended(signedIn.session.userId);
  return signedIn;
}

/** For the suspended page only. A person whose account is open again goes back to their spaces. */
export async function requireSuspended() {
  const { session } = await requireSignedIn(SELECT_SPACE_PATH);
  if (!(await isSuspended(session.userId))) redirect(SELECT_SPACE_PATH);
  return session;
}

/** Workspaces and spaces this person may see. */
export async function listMySpaces(returnTo = SELECT_SPACE_PATH) {
  const { session } = await requireSession(returnTo);
  return viewerListing(session.userId).workspaces;
}

/**
 * Authorizes one space for one action. Cached per request, so the layout and the
 * page share one Clerk check.
 * Signed out -> sign-in. Not a member, unknown space, or a role that cannot
 * take the action -> access denied. Storage and configuration failures throw.
 */
export type SpaceAction =
  | 'read'
  | 'write'
  | 'approve'
  | 'manage-members'
  | 'manage-connections'
  | 'connect-agent'
  | 'create-space'
  | 'export-space'
  | 'import-space'
  | 'share-snapshot'
  | 'transfer-space';

export const requireSpace = cache(async (space: string, action: SpaceAction = 'read') => {
  const returnTo = spacePath(space, 'today');
  const { req, session } = await requireSignedIn(returnTo);
  // Both reads start together, so the suspension check adds no wait. Nothing is used before it passes.
  const { readRecord, workspaces: listing } = viewerListing(session.userId);
  listing.catch(() => {});
  await refuseSuspended(session.userId);
  if (!validSpaceId(space)) redirect(ACCESS_DENIED_PATH);

  let workspaces;
  try {
    workspaces = await listing;
  } catch (error) {
    return redirectForAccessError(error, returnTo);
  }
  const workspace = workspaces.find((w) => w.spaces.some((s) => s.id === space));
  if (!workspace) redirect(ACCESS_DENIED_PATH);

  try {
    return await resolveDashboardViewer(
      { workspaceId: workspace.id, spaceId: space, action, req },
      { session: async () => session, readRecord },
    );
  } catch (error) {
    return redirectForAccessError(error, returnTo);
  }
});
