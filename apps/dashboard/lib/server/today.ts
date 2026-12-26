// apps/dashboard/lib/server/today.ts
// Today data: the home view, read in process through the viewer's read-only
// jailed runner (same path as lib/server/inbox.ts and the root customer app).
// Identity and membership come from requireSpace. No HTTP hop, no new credential.
import 'server-only';
import { customerRedis } from '../../../../src/http/jail.mjs';
import { buildView } from '../../../../src/http/view.mjs';
import { accessPolicy, readWorkspace } from '../../../../src/http/workspaces.mjs';
import { setupFor } from '../setup-model.mjs';
import { requireSpace } from './auth';
import { isOperator } from './discussion';

// Row shapes built by lib/today-model.mjs.
export interface NeedRow {
  key: string; type: string; label: string; summary: string; job: string | null; plan: string | null;
  by: string | null; due: string | null; createdAt: number | null; progress: string | null;
}
export interface BlockedRow {
  key: string; title: string; owner: string | null; plan: string | null; reason: string; since: number | null;
}
export interface RecentRow {
  key: string; summary: string; by: string | null; where: string | null; kind: string | null; ts: number;
}

export interface SetupFacts {
  /** The agents that wrote an entry here. */
  agents: string[];
  task: boolean;
  /** Another member can open this space. Null when the members could not be read. */
  collaborator: boolean | null;
  fresh: boolean;
}

export interface TodayData {
  view: any | null;
  /** Null when setup is done, or is not for this person. */
  setup: SetupFacts | null;
  unavailable: boolean;
  now: number;
}

type Viewer = Awaited<ReturnType<typeof requireSpace>>;

/** Whether another member can open this space. Only the yes or no leaves the server. */
async function hasCollaborator(viewer: Viewer): Promise<boolean | null> {
  try {
    const { w } = await readWorkspace(customerRedis(process.env), viewer.workspaceId);
    return Object.keys(w.members).some((id) => {
      if (id === viewer.userId) return false;
      try {
        accessPolicy(w, id, viewer.spaceId, 'read');
        return true;
      } catch {
        return false;
      }
    });
  } catch {
    return null;
  }
}

export async function getTodayData(space: string): Promise<TodayData> {
  // Not inside the try: a redirect here must reach Next.js.
  const viewer = await requireSpace(space, 'read');
  const now = Date.now();
  // A viewer can do none of the steps, and a fleet space has no members.
  const guided = viewer.permissions.canWrite && !isOperator(viewer);
  try {
    const [view, collaborator] = await Promise.all([
      buildView(viewer.redis, viewer.namespace, 'home', { person: viewer.person }, now),
      guided ? hasCollaborator(viewer) : null,
    ]);
    return { view, setup: guided ? (setupFor(view, collaborator) as SetupFacts | null) : null, unavailable: false, now };
  } catch {
    // Say the data is unavailable. Never show an empty Today as if it were true.
    return { view: null, setup: null, unavailable: true, now };
  }
}
