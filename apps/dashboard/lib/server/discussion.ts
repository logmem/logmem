import 'server-only';
import { discussion } from '../../../../src/http/interactions.mjs';
import { webStore } from '../../../../src/http/web-store.mjs';
import { buildComments } from '../job-detail-model.mjs';
import type { requireSpace } from './auth';

type Viewer = Awaited<ReturnType<typeof requireSpace>>;

/** A record that can hold comments. */
export interface CommentTarget {
  type: 'job' | 'task' | 'decision' | 'plan' | 'coord';
  id: string;
}

export interface RecordComment {
  ts: number;
  by: string;
  summary: string;
  trail: string | null;
}

export interface Comments {
  target: CommentTarget;
  items: RecordComment[];
  /** There are older comments than these. */
  more: boolean;
  canComment: boolean;
  /** missing: there is no record that can hold comments. failed: the read did not work. */
  problem: 'missing' | 'failed' | null;
}

/** A fleet admin may open and finish any task in a fleet space. */
export const isOperator = (viewer: object) => (viewer as { isFleetAdmin?: boolean }).isFleetAdmin === true;

/** The store of a viewer who was resolved for 'read', so it cannot write. */
export const readStore = (viewer: Viewer) => webStore(viewer.redis, viewer.namespace, { ...process.env, LOGMEM_MIRROR_ACMI: '' });

/** The newest 100 comments of one record. It never throws: a page is still useful without them. */
export async function readComments(viewer: Viewer, target: CommentTarget): Promise<Comments> {
  try {
    const found: any = await discussion(readStore(viewer), target, { by: viewer.person, manager: isOperator(viewer), limit: 100 });
    return { target, items: buildComments(found), more: found.nextCursor != null, canComment: viewer.permissions.canWrite, problem: null };
  } catch (error: any) {
    const missing = error?.name === 'InteractionError' && [400, 404].includes(error.status);
    // The form stays after a failed read, so a refresh cannot drop the text a person is typing.
    return { target, items: [], more: false, canComment: !missing && viewer.permissions.canWrite, problem: missing ? 'missing' : 'failed' };
  }
}
