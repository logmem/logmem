// A first workspace for a signed-in person. The rules are in src/http/workspace-start.mjs,
// which the vanilla dashboard also uses. This file adds the account checks and the space runner.
import { isSuspendedSafe } from '../../../../src/http/admin-roles.mjs';
import { isInvited } from '../../../../src/http/invites.mjs';
import { hasUnopenedSpace, openPersonalSpace, seedSample, startWorkspace } from '../../../../src/http/workspace-start.mjs';
import { WorkspaceError } from '../../../../src/http/workspaces.mjs';
import { resolveDashboardViewer } from './viewer.mjs';

/** What this person may do on the start screen. Read only. */
export async function startOptions(session, { redis, env = process.env }) {
  const [canCreate, hasPersonalSpace] = await Promise.all([
    isInvited(session.email, { redis, env }),
    hasUnopenedSpace(session.userId, { redis }),
  ]);
  return { canCreate, hasPersonalSpace };
}

/** Answers with the space to open. `sample` is there when sample work was asked for: call it to write it. */
export async function runStartAction(session, body, { redis, env = process.env }) {
  if (env.LOGMEM_CUSTOMER_DASHBOARD !== '1') throw new WorkspaceError('customer_dashboard_disabled', 503);
  if (await isSuspendedSafe(session.userId, redis)) throw new WorkspaceError('account_suspended', 403);
  if (body.action === 'open-personal-space') {
    const { space } = await openPersonalSpace(session.userId, { redis });
    return { spaceId: space.id };
  }
  if (body.action !== 'create-workspace') throw new WorkspaceError('invalid_action');
  const { space } = await startWorkspace(session, body, { redis, env });
  if (!space.sampleTemplate) return { spaceId: space.id };
  // About 1,000 storage calls in a row, so the person does not wait for it.
  const sample = async () => {
    const viewer = await resolveDashboardViewer(
      { workspaceId: space.workspaceId, spaceId: space.id, action: 'write' },
      { redis, env, session: async () => session },
    );
    return (await seedSample(space, viewer.redis)).sampleStatus;
  };
  return { spaceId: space.id, sample };
}
