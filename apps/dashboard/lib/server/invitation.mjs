// The open invitation of a signed-in person. Every check is in src/http/workspace-invites.mjs,
// the same functions the vanilla dashboard calls.
import { acceptInvitation, inspectInvitation } from '../../../../src/http/workspace-invites.mjs';
import { isSuspendedSafe } from '../../../../src/http/admin-roles.mjs';
import { WorkspaceError } from '../../../../src/http/workspaces.mjs';

async function checkAccount(session, redis) {
  if (await isSuspendedSafe(session.userId, redis)) throw new WorkspaceError('account_suspended', 403);
}

/** What the invitation gives, or null when it does not open for this account. A storage failure throws. */
export async function readInvitation(session, token, { redis, now }) {
  await checkAccount(session, redis);
  try {
    return await inspectInvitation({ verifiedEmail: session.email, token }, { redis, now });
  } catch (error) {
    // Expired, revoked, used, another email, or the person who invited lost the right to do so.
    if (error instanceof WorkspaceError && error.status < 500) return null;
    throw error;
  }
}

export async function joinWithInvitation(session, token, { redis, now }) {
  await checkAccount(session, redis);
  return acceptInvitation({ userId: session.userId, verifiedEmail: session.email, token }, { redis, now });
}
