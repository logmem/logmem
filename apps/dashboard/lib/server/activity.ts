import 'server-only';
import { buildView } from '../../../../src/http/view.mjs';
import { requireSpace } from './auth';
import { readStore } from './discussion';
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
  /** The agents of the space, for the filter. Empty when the list could not be read. */
  agents: string[];
  unavailable: boolean;
  now: number;
}

/** One page of the log. `before` is the cursor of an older page. `by` keeps the entries of one author. */
export async function getActivityData(space: string, before?: string, by?: string | null): Promise<ActivityData> {
  const viewer = await requireSpace(space, 'read');
  const now = Date.now();
  try {
    const [view, agents]: [any, string[]] = await Promise.all([
      buildView(viewer.redis, viewer.namespace, 'log', { limit: 200, ...(before ? { cursor: before } : {}), ...(by ? { by } : {}) }, now),
      // An older page keeps the list of the first one. Without the list, the authors on the page still fill the filter.
      before ? [] : readStore(viewer).list('agent').catch(() => []),
    ]);
    return {
      entries: normalizeEntries(view?.entries),
      nextCursor: view?.next_cursor ? String(view.next_cursor) : null,
      coverageNote: view?.coverage?.note ? String(view.coverage.note) : null,
      agents,
      unavailable: false,
      now,
    };
  } catch {
    return { entries: [], nextCursor: null, coverageNote: null, agents: [], unavailable: true, now };
  }
}
