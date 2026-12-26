// assignees.mjs — who a space manager can give a job or a task to. Both dashboards use it.
import { checkAgentId } from "../core/keys.mjs";
import { accessPolicy } from "./workspaces.mjs";

/** Every registered agent with a valid id. An agent that cannot be read is left out. */
export async function agentAssignees(store) {
  const ids = await store.list("agent"), out = [];
  for (let i = 0; i < ids.length; i += 25) {
    const batch = await Promise.all(ids.slice(i, i + 25).map(async (id) => {
      try {
        checkAgentId(id);
        return (await store.getWho("agent", id)) ? { id: `agent:${id}`, label: id } : null;
      } catch {
        return null;
      }
    }));
    out.push(...batch.filter(Boolean));
  }
  return out;
}

/** The members of a workspace who can edit this space. The label is their email, as on the Team page. */
export function memberAssignees(workspace, spaceId) {
  return Object.keys(workspace.members).flatMap((id) => {
    try {
      accessPolicy(workspace, id, spaceId, "write");
      return [{ id: `human:${id}`, label: workspace.members[id].label || workspace.members[id].name || `human:${id}` }];
    } catch {
      return [];
    }
  });
}
