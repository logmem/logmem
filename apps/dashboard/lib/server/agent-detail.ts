import 'server-only';
import { buildView } from '../../../../src/http/view.mjs';
import { requireSpace } from './auth';
import { agentLogPage, buildAgentDetail, validAgentId } from '../agent-detail-model.mjs';
import type { AgentStatusTask } from '../../components/ui/agent-status';
import type { TraceSpan } from '../../components/ui/agent-trace';

export interface AgentDetailSpan extends TraceSpan {
  summary?: string;
  trail?: string | null;
  ts?: number;
  entryKind?: string;
}

export interface AgentDetailModel {
  id: string;
  name: string;
  role: string | null;
  skills: string[];
  state: string;
  statusLabel: string;
  doing: string | null;
  next: string | null;
  blocked: boolean;
  job: string | null;
  plan: string | null;
  surface: string | null;
  recap: {
    summary: string;
    mode: string | null;
    endedAt: number | null;
    next: string[];
  } | null;
  follows: string[];
  ownedJobs: { id: string; title: string; stage: string; plan: string | null }[];
  handoffs: { id: string; by: string; byRef: string | null; summary: string; ts: number; where: string | null }[];
  shifts: { id: string; surface: string; startedAt: number; endedAt: number | null; auto: boolean; model: string | null }[];
  log: { key: string; trail: string | null; kind: string; summary: string; ts: number; where: string | null; via: string | null }[];
  /** Where the next older page of the log starts. Null at the end of the log. */
  nextCursor: string | null;
  statusTasks: AgentStatusTask[];
  trace: {
    runId: string;
    model: string | null;
    duration: number;
    spans: AgentDetailSpan[];
  };
}

export interface AgentDetailResult {
  agent: AgentDetailModel | null;
  invalid: boolean;
  unavailable: boolean;
  now: number;
}

/** One agent. `before` is the cursor of an older page of its log. The rest of the page stays the same. */
export async function getAgentDetailData(space: string, rawAgentId: string, before?: string): Promise<AgentDetailResult> {
  const viewer = await requireSpace(space, 'read');
  const now = Date.now();
  const decoded = decodeURIComponent(rawAgentId || '').replace(/^agent:/, '');
  if (!validAgentId(decoded)) {
    return { agent: null, invalid: true, unavailable: false, now };
  }
  try {
    const [agentView, jobsView, older]: any[] = await Promise.all([
      buildView(viewer.redis, viewer.namespace, 'agent', { id: decoded }, now),
      buildView(viewer.redis, viewer.namespace, 'jobs', {}, now),
      before ? buildView(viewer.redis, viewer.namespace, 'agent', { id: decoded, cursor: before }, now) : null,
    ]);
    const agent = buildAgentDetail(agentView, jobsView?.jobs, now) as AgentDetailModel | null;
    if (agent && older) Object.assign(agent, agentLogPage(older.log, older.next_cursor));
    return { agent, invalid: false, unavailable: false, now };
  } catch {
    return { agent: null, invalid: false, unavailable: true, now };
  }
}
