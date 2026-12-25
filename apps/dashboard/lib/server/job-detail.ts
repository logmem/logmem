import 'server-only';
import { buildView } from '../../../../src/http/view.mjs';
import { discussion } from '../../../../src/http/interactions.mjs';
import { webStore } from '../../../../src/http/web-store.mjs';
import { getBlocker } from '../../../../src/core/blockers.mjs';
import { requireSpace } from './auth';
import { buildComments, buildJobDetail, buildTask, recordId } from '../job-detail-model.mjs';

export interface JobEntry {
  ts: number;
  kind: string;
  by: string;
  summary: string;
  trail: string | null;
  origin: string | null;
  unverified: boolean;
}
export type JobComment = JobEntry & { action: string };

export interface JobDetail {
  id: string;
  title: string;
  desc: string | null;
  evidence: string | null;
  stage: string;
  owner: string | null;
  ownerIsPerson: boolean;
  plan: string | null;
  track: string | null;
  due: string | null;
  next: string | null;
  blockedNote: string | null;
  blockedType: string | null;
  blockedRef: string | null;
  decisions: Array<{ trail: string; summary: string; by: string; ts: number }>;
  tasks: Array<{ trail: string; summary: string; to: string; by: string; steps: number; stepsDone: number }>;
  log: JobEntry[];
  nextCursor: string | null;
}

export interface TaskDetail {
  trail: string;
  summary: string;
  by: string;
  to: string;
  mine: boolean;
  canFinish: boolean;
  job: string | null;
  rev: number;
  time: string | null;
  place: string | null;
  due: string | null;
  doneWhen: string | null;
  reply: string;
  steps: Array<{ title: string; go: string | null; href: string | null; detail: string | null; cmd: string | null; see: string | null; done: boolean }>;
  closed: { cantDo: boolean; note: string | null } | null;
}

/** A fleet admin may open and finish any task in a fleet space. */
const isOperator = (viewer: object) => (viewer as { isFleetAdmin?: boolean }).isFleetAdmin === true;

/** One job with its log and comments. `before` is the cursor of an older log page. */
export async function getJobDetail(space: string, rawId: string, before?: string) {
  const viewer = await requireSpace(space, 'read');
  const now = Date.now();
  const base = { person: viewer.person, canWrite: viewer.permissions.canWrite, canComment: false, moreComments: false, operator: isOperator(viewer), now };
  const id = recordId(rawId);
  if (!id) return { ...base, job: null, comments: [], commentsFailed: false, older: null, unavailable: false };
  const cursor = before && /^\d{1,16}$/.test(before) ? before : null;
  // The store only reads here: the viewer was resolved for 'read'.
  const store = webStore(viewer.redis, viewer.namespace, { ...process.env, LOGMEM_MIRROR_ACMI: '' });
  try {
    const [view, older, comments]: any[] = await Promise.all([
      buildView(viewer.redis, viewer.namespace, 'job', { id }, now),
      cursor ? buildView(viewer.redis, viewer.namespace, 'job', { id, cursor }, now) : null,
      // The log is still useful when the comments cannot be read, so say so on the page.
      discussion(store, { type: 'job', id }, { by: viewer.person, limit: 100 }).catch(() => null),
    ]);
    const job = buildJobDetail(view) as JobDetail | null;
    return {
      ...base,
      job,
      comments: buildComments(comments) as JobComment[],
      moreComments: comments?.nextCursor != null,
      canComment: Boolean(comments) && viewer.permissions.canWrite,
      commentsFailed: Boolean(view?.who) && !comments,
      older: older ? { log: buildJobDetail({ ...older, who: {} })!.log as JobEntry[], nextCursor: older.next_cursor as string | null } : null,
      unavailable: false,
    };
  } catch {
    return { ...base, job: null, comments: [], commentsFailed: false, older: null, unavailable: true };
  }
}

/** One task for the person it is for, or for the person who asked. */
export async function getTaskDetail(space: string, rawTrail: string) {
  const viewer = await requireSpace(space, 'read');
  const base = { canWrite: viewer.permissions.canWrite };
  const trail = recordId(rawTrail);
  if (!trail) return { ...base, task: null, unavailable: false };
  try {
    const store = webStore(viewer.redis, viewer.namespace, { ...process.env, LOGMEM_MIRROR_ACMI: '' });
    return { ...base, task: buildTask(await getBlocker(store, trail), viewer.person, isOperator(viewer)) as TaskDetail | null, unavailable: false };
  } catch {
    return { ...base, task: null, unavailable: true };
  }
}
