import 'server-only';
import { buildView } from '../../../../src/http/view.mjs';
import { requireSpace } from './auth';
import { buildHealth } from '../health-model.mjs';

type Tone = 'neutral' | 'success' | 'warning' | 'danger';

export interface HealthRequest {
  key: string;
  trail: string | null;
  type: string;
  from: string;
  to: string;
  agentHref: string | null;
  summary: string;
  where: string | null;
  href: string | null;
  createdAt: number | null;
  deadline: number | null;
  overdue: boolean;
  old: boolean;
  indexed: boolean;
}

export interface HealthDay {
  date: string;
  result: { kind: 'paused' | 'pass' | 'low' | 'fail' | 'unknown'; label: string; tone: Tone };
  entries: number | null;
  optOuts: number | null;
  window: [number, number] | null;
  trail: string;
  signals: Array<{ key: string; label: string; short: string; value: number | null; note: string; active: boolean }>;
  volume: Array<{ label: string; value: number | string | null; pass: boolean | null }>;
}

export interface HealthData {
  requests: HealthRequest[];
  total: number;
  handoffs: number;
  others: number;
  overdue: number;
  complete: boolean;
  dataErrors: Array<{ type: string; count: number }>;
  check: {
    days: HealthDay[];
    pass: boolean;
    passing: number;
    /** Full days since the newest check. More than 0 means that the check stopped. */
    missed: number;
    earliest: { streak: number; date: string } | null;
    deliverable: { job: string | null; stage: string };
  } | null;
  receipts: Array<{ agent: string; date: string | null; slots: Array<{ slot: string; state: string; attempts: number }> }> | null;
}

/** Data is null when the space could not be read. */
export async function getHealth(space: string): Promise<{ data: HealthData | null; now: number }> {
  // Not inside the try: a redirect must reach Next.js.
  const viewer = await requireSpace(space, 'read');
  const now = Date.now();
  try {
    const view = await buildView(viewer.redis, viewer.namespace, 'audit', { limit: 200, person: viewer.person }, now);
    return { data: buildHealth(view, space, now) as HealthData, now };
  } catch {
    return { data: null, now };
  }
}
