import 'server-only';
import { buildView } from '../../../../src/http/view.mjs';
import { requireSpace } from './auth';
import { splitDecisions } from '../decisions-model.mjs';
import type { InboxDecision } from './inbox';

export interface AnsweredDecision {
  trail: string;
  summary: string;
  askedBy: string;
  answeredBy: string | null;
  at: number;
  verdict: { label: string; tone: string };
  note: string | null;
  action: string | null;
  where: string | null;
  href: string | null;
}

export interface DecisionsData {
  open: InboxDecision[];
  later: InboxDecision[];
  answered: AnsweredDecision[];
  /** Who is looking and what their role allows. The action route checks both again. */
  person: string;
  canApprove: boolean;
  now: number;
}

/** Null when the log could not be read. */
export async function getDecisions(space: string): Promise<DecisionsData | null> {
  // Not inside the try: a redirect must reach Next.js.
  const viewer = await requireSpace(space, 'read');
  const now = Date.now();
  try {
    const view = await buildView(viewer.redis, viewer.namespace, 'decisions', { person: viewer.person }, now);
    return { ...(splitDecisions(view, space) as Pick<DecisionsData, 'open' | 'later' | 'answered'>), person: viewer.person, canApprove: viewer.permissions.canApprove, now };
  } catch {
    return null;
  }
}
