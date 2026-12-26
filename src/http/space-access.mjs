// space-access.mjs — which connected apps a person may see in one space.
//
// Both dashboards use this one rule. An owner or admin sees every app of the space.
// Everyone else sees only the apps they connected themselves.

import { FLEET_OWNER, listManagedApps } from "../../api/oauth/_lib/storage.mjs";

export const seesAllApps = (viewer) => Boolean(viewer.isFleetAdmin || viewer.permissions.manage);

export function visibleApps(apps, viewer) {
  // Fleet sign-ins have no workspace. A deploy admin already sees them through /api/agent-keys.
  if (viewer.isFleetAdmin) return apps.filter((a) => a.space === viewer.namespace);
  return apps.filter((a) => a.workspaceId === viewer.workspaceId && a.spaceId === viewer.spaceId && (seesAllApps(viewer) || a.issuedBy === viewer.userId));
}

/** The apps this person may see here. Throws when the sign-in storage cannot be read. */
export async function listSpaceApps(viewer) {
  return visibleApps(await listManagedApps(viewer.isFleetAdmin ? FLEET_OWNER : viewer.workspace.tenantId), viewer);
}
