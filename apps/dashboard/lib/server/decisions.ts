import 'server-only';
import { buildView } from '../../../../src/http/view.mjs';
import { findAsk } from '../../../../src/core/tools.mjs';
import { requireSpace } from './auth';
import { readComments, readStore, type Comments } from './discussion';
import { decisionJobHref, splitDecisions } from '../decisions-model.mjs';
import { recordId } from '../job-detail-model.mjs';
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

export interface DecisionDetail {
  title: string;
  /** Set while it waits for an answer. */
  waiting: InboxDecision | null;
  /** Set when the answer is in the recent log. */
  answered: AnsweredDecision | null;
  action: string | null;
  jobHref: string | null;
  comments: Comments;
  person: string;
  canApprove: boolean;
  now: number;
}

/** One decision with its comments. */
export async function getDecision(space: string, rawTrail: string): Promise<{ decision: DecisionDetail | null; unavailable: boolean }> {
  const viewer = await requireSpace(space, 'read');
  const trail = recordId(rawTrail);
  if (!trail) return { decision: null, unavailable: false };
  const now = Date.now();
  try {
    const [view, comments] = await Promise.all([
      buildView(viewer.redis, viewer.namespace, 'decisions', { person: viewer.person }, now),
      readComments(viewer, { type: 'decision', id: trail }),
    ]);
    const lists = splitDecisions(view, space) as Pick<DecisionsData, 'open' | 'later' | 'answered'>;
    const waiting = [...lists.open, ...lists.later].find((d) => d.trail === trail) ?? null;
    const answered = lists.answered.find((d) => d.trail === trail) ?? null;
    // The view covers the recent log. An older question is still in the store.
    const old: any = waiting || answered ? null : await findAsk(readStore(viewer), trail);
    const title = waiting?.summary ?? answered?.summary ?? old?.ask.summary;
    if (!title) return { decision: null, unavailable: false };
    const jobHref = waiting ? decisionJobHref(space, waiting.where) : answered ? answered.href : decisionJobHref(space, old.where);
    const action = typeof old?.ask.payload?.action === 'string' ? old.ask.payload.action : null;
    return { decision: { title, waiting, answered, action, jobHref, comments, person: viewer.person, canApprove: viewer.permissions.canApprove, now }, unavailable: false };
  } catch {
    return { decision: null, unavailable: true };
  }
}
