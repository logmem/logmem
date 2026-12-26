// apps/dashboard/lib/server/today.ts
// Today data: the home view, read in process through the viewer's read-only
// jailed runner (same path as lib/server/inbox.ts and the root customer app).
// Identity and membership come from requireSpace. No HTTP hop, no new credential.
import 'server-only';
import { customerRedis } from '../../../../src/http/jail.mjs';
import { coordinationQueue } from '../../../../src/http/interactions.mjs';
import { buildView } from '../../../../src/http/view.mjs';
import { accessPolicy, readWorkspace } from '../../../../src/http/workspaces.mjs';
import { ownEntry, setupFor, unproven } from '../setup-model.mjs';
import { requireSpace } from './auth';
import { isOperator, readStore } from './discussion';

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
  /** The first page of open requests. Null when it could not be read, which is not the same as none. */
  queue: any | null;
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

async function getSetup(viewer: Viewer, view: any, collaborator: boolean | null): Promise<SetupFacts | null> {
  const first = setupFor(view, collaborator) as SetupFacts | null;
  const rest: string[] = first ? unproven(view) : [];
  if (!rest.length) return first;
  try {
    const store = readStore(viewer);
    const own = await Promise.all(rest.map(async (id) => (await store.readLog('agent', id, { reverse: true, limit: 50 })).some((e: any) => ownEntry(id, e))));
    return setupFor(view, collaborator, rest.filter((_, i) => own[i])) as SetupFacts | null;
  } catch {
    // Without these logs a step could say "not done" about an agent that wrote.
    return null;
  }
}

/** The answer, or null when the read failed or takes too long. The rest of the Brief does not wait for it. */
const soon = <T,>(read: Promise<T>, ms = 3000): Promise<T | null> =>
  Promise.race([read.catch(() => null), new Promise<null>((done) => { setTimeout(done, ms, null).unref?.(); })]);

export async function getTodayData(space: string): Promise<TodayData> {
  // Not inside the try: a redirect here must reach Next.js.
  const viewer = await requireSpace(space, 'read');
  const now = Date.now();
  // A viewer can do none of the steps, and a fleet space has no members.
  const guided = viewer.permissions.canWrite && !isOperator(viewer);
  try {
    const [view, queue, collaborator] = await Promise.all([
      buildView(viewer.redis, viewer.namespace, 'home', { person: viewer.person }, now),
      soon(coordinationQueue(readStore(viewer))),
      guided ? hasCollaborator(viewer) : null,
    ]);
    return { view, queue, setup: guided ? await getSetup(viewer, view, collaborator) : null, unavailable: false, now };
  } catch {
    // Say the data is unavailable. Never show an empty Today as if it were true.
    return { view: null, queue: null, setup: null, unavailable: true, now };
  }
}
