import 'server-only';
import { buildView } from '../../../../src/http/view.mjs';
import { requireSpace } from './auth';
import { readComments } from './discussion';
import { buildPlanDetail, buildPlanRows, planName } from '../plans-model.mjs';

export interface PlanRow {
  id: string;
  title: string;
  general: boolean;
  status: string;
  why: string | null;
  total: number;
  done: number;
  percent: number;
  blocked: number;
  overdue: number;
  next: { title: string; date: string | null } | null;
}

export interface PlanJob {
  id: string;
  title: string;
  stage: string;
  owner: string | null;
  /** The owner as stored, for the logo and the name. */
  ownerRef: string | null;
  due: string | null;
  overdue: boolean;
  waits: string | null;
}

export interface PlanDetail extends Omit<PlanRow, 'next'> {
  desc: string | null;
  milestones: Array<{ id: string; title: string; date: string | null; days: number | null; criteria: string | null; status: string; done: number; jobs: PlanJob[] }>;
  loose: PlanJob[];
}

export async function getPlans(space: string) {
  const viewer = await requireSpace(space, 'read');
  const canWrite = viewer.permissions.canWrite;
  const now = Date.now();
  const read = (what: string): Promise<any> => buildView(viewer.redis, viewer.namespace, what, {}, now);
  try {
    const [lanes, jobs] = await Promise.all([read('lanes'), read('jobs')]);
    return { plans: buildPlanRows(lanes.lanes, jobs.jobs, now) as PlanRow[], canWrite, now, unavailable: false };
  } catch {
    return { plans: [] as PlanRow[], canWrite, now, unavailable: true };
  }
}

export async function getPlanDetail(space: string, rawName: string) {
  const viewer = await requireSpace(space, 'read');
  const now = Date.now();
  const base = { canWrite: viewer.permissions.canWrite, person: viewer.person, now };
  const name = planName(rawName);
  if (!name) return { ...base, plan: null, comments: null, unavailable: false };
  try {
    const [view, comments]: [any, Awaited<ReturnType<typeof readComments>>] = await Promise.all([
      buildView(viewer.redis, viewer.namespace, 'plan', { id: name }, now),
      readComments(viewer, { type: 'plan', id: name }),
    ]);
    // A plan with no jobs is not in that view. Its record is in the plans list.
    const plan = buildPlanDetail(view, name, now) ?? (await emptyPlan(viewer, name, now));
    return { ...base, plan: plan as PlanDetail | null, comments, unavailable: false };
  } catch {
    return { ...base, plan: null, comments: null, unavailable: true };
  }
}

async function emptyPlan(viewer: Awaited<ReturnType<typeof requireSpace>>, name: string, now: number) {
  const view: any = await buildView(viewer.redis, viewer.namespace, 'lanes', {}, now);
  const rec = view.lanes.find((l: any) => l.id === name);
  return rec ? buildPlanDetail({ plan: name, title: rec.title, desc: rec.desc, lane: rec.lane }, name, now) : null;
}
