import 'server-only';
import { getCoordItem } from '../../../../src/core/coord.mjs';
import { requireSpace } from './auth';
import { readComments, readStore, type Comments } from './discussion';
import { buildRequest } from '../request-model.mjs';

export interface RequestDetail {
  id: string;
  summary: string;
  from: string;
  to: string;
  toRef: string;
  toAgent: boolean;
  open: boolean;
  where: string | null;
  job: string | null;
  createdAt: number;
  deadline: number;
  settledBy: string | null;
  settledAt: number;
  label: string;
  tone: 'success' | 'warning' | 'danger' | 'neutral';
  note: string | null;
}

const REQUEST_ID = /^ci_[a-f0-9]{24}$/;

/** One request between agents, with its comments. */
export async function getRequest(space: string, id: string) {
  const viewer = await requireSpace(space, 'read');
  const { canWrite, canManageMembers } = viewer.permissions;
  const base = { person: viewer.person, canWrite, canManage: canWrite && canManageMembers, now: Date.now() };
  const none = { ...base, request: null, comments: null as Comments | null };
  if (!REQUEST_ID.test(id)) return { ...none, unavailable: false };
  try {
    const [rec, comments] = await Promise.all([getCoordItem(readStore(viewer), viewer.namespace, id), readComments(viewer, { type: 'coord', id })]);
    return { ...base, request: buildRequest(rec, viewer.namespace, base.now) as RequestDetail | null, comments, unavailable: false };
  } catch {
    return { ...none, unavailable: true };
  }
}
