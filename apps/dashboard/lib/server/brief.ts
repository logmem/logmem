// The reads of the Brief that must not hold the page: the log of the next item, seven days of activity and the
// clients in use. All go through the read-only runner of a viewer whose access was checked.
import 'server-only';
import type { requireSpace } from './auth';
import { readClients, readLine, readWeek } from './brief-reads.mjs';
import { readStore } from './discussion';

type Viewer = Awaited<ReturnType<typeof requireSpace>>;
export interface WeekActivity {
  /** [start of a quarter of an hour, group, entries] */
  slots: Array<[number, string, number]>;
  /** Set when the index starts inside the seven days, so older entries can be missing. */
  since: number | null;
  /** A day has more entries than one read takes. */
  cut: boolean;
}
export interface LineStep { key?: string; by?: string; title: string; note: string | null }
export interface HandoffLine { steps: LineStep[]; you: LineStep; asker: LineStep | null }

export const getHandoffLine = (viewer: Viewer, items: any[], now: number) =>
  readLine(readStore(viewer), items, { person: viewer.person, now }) as Promise<HandoffLine | null>;

export function getWeekActivity(viewer: Viewer, now: number, busy: boolean) {
  const { workspaceId, namespace } = viewer;
  const createdAt = (viewer.space as { createdAt?: number } | null)?.createdAt;
  return readWeek(viewer.redis, { workspaceId, namespace, createdAt }, now, busy) as Promise<WeekActivity | null>;
}

export const getClients = (viewer: Viewer, agents: Array<{ id: string }>) => readClients(readStore(viewer), agents);
