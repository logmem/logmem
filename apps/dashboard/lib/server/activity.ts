import 'server-only';
import { buildView } from '../../../../src/http/view.mjs';
import { requireSpace } from './auth';
import { normalizeEntries } from '../activity-model.mjs';

export interface ActivityEntry {
  key: string;
  ts: number;
  kind: string;
  group: string;
  /** The author as stored, for the logo. `actor` is the name to show. */
  by: string | null;
  actor: string;
  summary: string;
  where: string | null;
  trail: string | null;
  origin: string | null;
  via: string | null;
  unverified: boolean;
}

export interface ActivityData {
  entries: ActivityEntry[];
  /** Where the next older page starts. Null when there is no older page to read. */
  nextCursor: string | null;
  coverageNote: string | null;
  unavailable: boolean;
  now: number;
}

/** One page of the log. `before` is the cursor of an older page. */
export async function getActivityData(space: string, before?: string): Promise<ActivityData> {
  const viewer = await requireSpace(space, 'read');
  const now = Date.now();
  try {
    const view: any = await buildView(viewer.redis, viewer.namespace, 'log', { limit: 200, ...(before ? { cursor: before } : {}) }, now);
    return {
      entries: normalizeEntries(view?.entries),
      nextCursor: view?.next_cursor ? String(view.next_cursor) : null,
      coverageNote: view?.coverage?.note ? String(view.coverage.note) : null,
      unavailable: false,
      now,
    };
  } catch {
    return { entries: [], nextCursor: null, coverageNote: null, unavailable: true, now };
  }
}
