import 'server-only';
import { getBlocker } from '../../../../src/core/blockers.mjs';
import { memberAssignees } from '../../../../src/http/assignees.mjs';
import { customerRedis } from '../../../../src/http/jail.mjs';
import { readWorkspace } from '../../../../src/http/workspaces.mjs';
import { shortName } from '../inbox-model.mjs';
import { buildJobDetail, buildTask, recordId } from '../job-detail-model.mjs';
import { toDraft } from '../walkthrough-model.mjs';
import { requireSpace } from './auth';
import { isOperator, readStore } from './discussion';

export interface WalkDraft {
  summary: string;
  to: string;
  doneWhen: string;
  reply: string;
  steps: Array<{ title: string; go: string; detail: string; cmd: string; see: string }>;
}
export interface Writer {
  job: { id: string; title: string } | null;
  /** The stored walkthrough, when this is an edit. */
  edit: { trail: string; rev: number; draft: WalkDraft } | null;
  person: string;
  /** The people to choose from. Null for a fleet admin, who types the person. */
  people: Array<{ id: string; label: string }> | null;
}
type Result = { writer: Writer } | { writer: null; reason: 'missing' | 'role' | 'closed' | 'failed' };

type Viewer = Awaited<ReturnType<typeof requireSpace>>;

/** A manager sees the members, as on the Team page. Another editor writes for themself. */
async function people(viewer: Viewer, current?: string) {
  if (isOperator(viewer)) return null;
  const rows: Array<{ id: string; label: string }> = [{ id: viewer.person, label: 'You' }];
  if (viewer.permissions.canManageMembers) {
    const { w } = await readWorkspace(customerRedis(process.env), viewer.workspaceId);
    rows.push(...memberAssignees(w, viewer.spaceId).filter((p) => p.id !== viewer.person));
  }
  if (current && !rows.some((p) => p.id === current)) rows.push({ id: current, label: shortName(current) });
  return rows;
}

/** The writer for a new walkthrough on one job. */
export async function getJobWriter(space: string, rawJob: string): Promise<Result> {
  const viewer = await requireSpace(space, 'read');
  if (!viewer.permissions.canWrite) return { writer: null, reason: 'role' };
  const id = recordId(rawJob);
  if (!id) return { writer: null, reason: 'missing' };
  try {
    const store = readStore(viewer);
    const [who, now, list] = await Promise.all([store.getWho('job', id), store.getNow('job', id), people(viewer)]);
    if (!who) return { writer: null, reason: 'missing' };
    const job = buildJobDetail({ id, who, now })!;
    if (!job.canWalk) return { writer: null, reason: 'closed' };
    return { writer: { job: { id, title: job.title }, edit: null, person: viewer.person, people: list } };
  } catch {
    return { writer: null, reason: 'failed' };
  }
}

/** The writer for a walkthrough that this person wrote and nobody has started. */
export async function getTaskWriter(space: string, rawTrail: string): Promise<Result> {
  const viewer = await requireSpace(space, 'read');
  if (!viewer.permissions.canWrite) return { writer: null, reason: 'role' };
  const trail = recordId(rawTrail);
  if (!trail) return { writer: null, reason: 'missing' };
  try {
    const rec: any = await getBlocker(readStore(viewer), trail);
    const task = rec?.by === viewer.person ? buildTask(rec, viewer.person) : null;
    if (!task) return { writer: null, reason: 'missing' };
    if (!task.canEdit) return { writer: null, reason: 'closed' };
    return { writer: { job: null, edit: { trail, rev: task.rev, draft: toDraft(rec) as WalkDraft }, person: viewer.person, people: await people(viewer, task.toRef) } };
  } catch {
    return { writer: null, reason: 'failed' };
  }
}
