// The agents and people that a manager can give a job or a task to. The list fills when the form opens.
import { requireSpace } from '../../../../../lib/server/auth';
import { guarded } from '../../../../../lib/server/guarded';
import { readStore } from '../../../../../lib/server/discussion';
import { agentAssignees, memberAssignees } from '../../../../../../../src/http/assignees.mjs';
import { customerRedis } from '../../../../../../../src/http/jail.mjs';
import { readWorkspace } from '../../../../../../../src/http/workspaces.mjs';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const headers = { 'cache-control': 'no-store' };

export const GET = guarded(async (req: Request, { params }: { params: Promise<{ space: string }> }) => {
  const { space } = await params;
  // Not caught: a sign-in or access-denied redirect must reach the browser.
  const viewer = await requireSpace(space, 'read');
  // The names and ids of members are for the people who manage them.
  if (!viewer.permissions.canManageMembers) return Response.json({ error: 'forbidden' }, { status: 403, headers });
  try {
    const { w } = await readWorkspace(customerRedis(process.env), viewer.workspaceId);
    const people = memberAssignees(w, viewer.spaceId).map((p) => (p.id === viewer.person ? { ...p, label: 'You' } : p));
    // A task is work for a person. Only a job can go to an agent.
    const agents = new URL(req.url).searchParams.get('type') === 'job' ? await agentAssignees(readStore(viewer)) : [];
    return Response.json({ agents, people }, { headers });
  } catch {
    return Response.json({ error: 'unavailable' }, { status: 503, headers });
  }
});
