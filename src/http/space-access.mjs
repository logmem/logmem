// space-access.mjs — the agent keys and connected apps of one space: who sees them, and who ends them.
//
// Both dashboards use this one rule. An owner or admin sees every app of the space.
// Everyone else sees only the apps they connected themselves.

import { FLEET_OWNER, isGrantAlive, listManagedApps, revokeManagedApp } from "../../api/oauth/_lib/storage.mjs";
import { customerRedis } from "./jail.mjs";
import { accessPolicy, readWorkspace, WorkspaceError } from "./workspaces.mjs";
import { listWorkspaceAgentKeys } from "./workspace-agent-keys.mjs";

export const seesAllApps = (viewer) => Boolean(viewer.isFleetAdmin || viewer.permissions.manage);

export function visibleApps(apps, viewer) {
  // Fleet sign-ins have no workspace. A deploy admin already sees them through /api/agent-keys.
  if (viewer.isFleetAdmin) return apps.filter((a) => a.space === viewer.namespace);
  return apps.filter((a) => a.workspaceId === viewer.workspaceId && a.spaceId === viewer.spaceId && (seesAllApps(viewer) || a.issuedBy === viewer.userId));
}

/** False when the person who made this key or connection lost the right it needs. Its calls are then refused. */
function stillAllowed(workspace, record, action) {
  try {
    accessPolicy(workspace, record.issuedBy, record.spaceId, action);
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
    return { ...app, state: !workspace || stillAllowed(workspace, app, "connect-agent") ? "connected" : "no-access" };
  }));
}

/** The agent keys of this space, for an owner or admin. A key works only while its maker manages connections. */
export async function listSpaceKeys(viewer, { redis }) {
  const keys = await listWorkspaceAgentKeys({ userId: viewer.userId, workspaceId: viewer.workspaceId, spaceId: viewer.spaceId }, { redis });
  if (!keys.length) return [];
  const { w } = await readWorkspace(redis, viewer.workspaceId);
  return keys.map((key) => ({ ...key, state: stillAllowed(w, key, "manage-connections") ? "active" : "no-access" }));
}

/** Disconnect an app that this person may see. Every token of that connection stops. */
export async function disconnectSpaceApp(viewer, fid) {
  const { tenantId } = viewer.workspace;
  if (!visibleApps(await listManagedApps(tenantId), viewer).some((a) => a.fid === fid)) throw new WorkspaceError("not_found", 404);
  await viewer.revalidate();
  return { disconnected: Boolean(await revokeManagedApp(tenantId, fid)) };
}
