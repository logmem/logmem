import 'server-only';
import { buildView } from '../../../../src/http/view.mjs';
import { getBlocker } from '../../../../src/core/blockers.mjs';
import { requireSpace } from './auth';
import { isOperator, readComments, readStore, type Comments } from './discussion';
import { buildJobDetail, buildTask, recordId } from '../job-detail-model.mjs';

export interface JobEntry {
  /** Stays the same when newer entries push the entry down. */
  key: string;
  ts: number;
  kind: string;
  by: string;
  /** The author as stored, for the logo and the name. */
  byRef: string;
  summary: string;
  trail: string | null;
  origin: string | null;
  unverified: boolean;
}

export interface JobDetail {
  id: string;
  title: string;
  desc: string | null;
  evidence: string | null;
  stage: string;
  owner: string | null;
  ownerRef: string;
  ownerIsPerson: boolean;
  canWalk: boolean;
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
  toRef: string;
  mine: boolean;
  asked: boolean;
  canFinish: boolean;
  canEdit: boolean;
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

/** One job with its log and comments. `before` is the cursor of an older log page. */
export async function getJobDetail(space: string, rawId: string, before?: string) {
  const viewer = await requireSpace(space, 'read');
  const now = Date.now();
  const base = { person: viewer.person, canWrite: viewer.permissions.canWrite, canManage: viewer.permissions.canWrite && viewer.permissions.canManageMembers, operator: isOperator(viewer), now };
  const id = recordId(rawId);
  const none: Comments = { target: { type: 'job', id: id ?? '' }, items: [], more: false, canComment: false, problem: 'missing' };
  if (!id) return { ...base, job: null, comments: none, older: null, unavailable: false };
  const cursor = before && /^\d{1,16}$/.test(before) ? before : null;
  try {
    const [view, older, comments]: [any, any, Comments] = await Promise.all([
      buildView(viewer.redis, viewer.namespace, 'job', { id }, now),
      cursor ? buildView(viewer.redis, viewer.namespace, 'job', { id, cursor }, now) : null,
      // The log is still useful when the comments cannot be read, so say so on the page.
      readComments(viewer, { type: 'job', id }),
    ]);
    const job = buildJobDetail(view) as JobDetail | null;
    return {
      ...base,
      job,
      comments,
      older: older ? { log: buildJobDetail({ ...older, who: {} })!.log as JobEntry[], nextCursor: older.next_cursor as string | null } : null,
      unavailable: false,
    };
  } catch {
    return { ...base, job: null, comments: none, older: null, unavailable: true };
  }
}

/** One task for the person it is for, or for the person who asked. */
export async function getTaskDetail(space: string, rawTrail: string) {
  const viewer = await requireSpace(space, 'read');
  const base = { canWrite: viewer.permissions.canWrite, canManage: viewer.permissions.canWrite && viewer.permissions.canManageMembers, person: viewer.person, now: Date.now() };
  const trail = recordId(rawTrail);
  if (!trail) return { ...base, task: null, comments: null, unavailable: false };
  try {
    const [rec, comments] = await Promise.all([getBlocker(readStore(viewer), trail), readComments(viewer, { type: 'task', id: trail })]);
    const task = buildTask(rec, viewer.person, isOperator(viewer)) as TaskDetail | null;
    return { ...base, task, comments: task && comments, unavailable: false };
  } catch {
    return { ...base, task: null, comments: null, unavailable: true };
  }
}
