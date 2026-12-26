import 'server-only';
import { buildView } from '../../../../src/http/view.mjs';
import { requireSpace } from './auth';
import { RECALL_LIMIT, buildRecall } from '../recall-model.mjs';

export interface RecallRow {
  key: string;
  ts: number;
  kind: string;
  summary: string;
  trail: string | null;
  places: Array<{ label: string; href: string | null }>;
  unchecked: boolean;
}

/** Data is null when the logs could not be read. `missed` counts logs or entries that could not be read. */
export async function getRecall(space: string, query: string): Promise<{ data: { rows: RecallRow[]; missed: number; capped: boolean } | null; now: number }> {
  // Not inside the try: a redirect must reach Next.js.
  const viewer = await requireSpace(space, 'read');
  const now = Date.now();
  if (!query) return { data: { rows: [], missed: 0, capped: false }, now };
  try {
    const view: any = await buildView(viewer.redis, viewer.namespace, 'recall', { q: query, limit: RECALL_LIMIT }, now);
    return { data: { ...(buildRecall(view, space) as { rows: RecallRow[]; missed: number }), capped: view.results.length >= RECALL_LIMIT }, now };
  } catch {
    return { data: null, now };
  }
}
