// space-access.mjs — which connected apps a person may see in one space.
//
// Both dashboards use this one rule. An owner or admin sees every app of the space.
// Everyone else sees only the apps they connected themselves.

import { FLEET_OWNER, isGrantAlive, listManagedApps } from "../../api/oauth/_lib/storage.mjs";
import { customerRedis } from "./jail.mjs";
import { accessPolicy, readWorkspace, WorkspaceError } from "./workspaces.mjs";

export const seesAllApps = (viewer) => Boolean(viewer.isFleetAdmin || viewer.permissions.manage);

export function visibleApps(apps, viewer) {
  // Fleet sign-ins have no workspace. A deploy admin already sees them through /api/agent-keys.
  if (viewer.isFleetAdmin) return apps.filter((a) => a.space === viewer.namespace);
  return apps.filter((a) => a.workspaceId === viewer.workspaceId && a.spaceId === viewer.spaceId && (seesAllApps(viewer) || a.issuedBy === viewer.userId));
}

/** False when the person who connected the app can no longer connect here. Its calls are then refused. */
function mayStillConnect(workspace, app) {
  try {
    accessPolicy(workspace, app.issuedBy, app.spaceId, "connect-agent");
    return true;
  } catch (e) {
    if (e instanceof WorkspaceError) return false;
    throw e;
  }
}

/**
 * The apps this person may see here, each with a state: "connected", "ended" (no token works
 * any more) or "no-access" (the person who connected it lost access). Throws when a record
 * cannot be read, so a caller never shows a guess.
 */
export async function listSpaceApps(viewer, { redis } = {}) {
  const apps = visibleApps(await listManagedApps(viewer.isFleetAdmin ? FLEET_OWNER : viewer.workspace.tenantId), viewer);
  if (!apps.length) return [];
  const workspace = viewer.isFleetAdmin ? null : (await readWorkspace(redis || customerRedis(), viewer.workspaceId)).w;
  return Promise.all(apps.map(async (app) => {
    if (app.disconnected || !(await isGrantAlive(app.fid))) return { ...app, state: "ended" };
    return { ...app, state: !workspace || mayStillConnect(workspace, app) ? "connected" : "no-access" };
  }));
}
