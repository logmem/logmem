import Link from 'next/link';
import { requireSpace } from '../../../../../../lib/server/auth';
import { getAgentDetailData } from '../../../../../../lib/server/agent-detail';
import { PageHeader, StatePanel, RetryButton } from '../../../../../../components/ui';
import { AgentDetailView } from '../../components/agent-detail-view';

export const dynamic = 'force-dynamic';

export default async function AgentDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ space: string; agent: string }>;
  searchParams: Promise<{ before?: string | string[] }>;
}) {
  const { space, agent: rawAgent } = await params;
  const viewer = await requireSpace(space, 'read');
  const { before } = await searchParams;
  // A wrong cursor opens the newest entries.
  const cursor = typeof before === 'string' && /^\d{1,16}$/.test(before) ? before : undefined;
  const { agent, invalid, unavailable, now } = await getAgentDetailData(space, rawAgent, cursor);

  if (invalid) {
    return (
      <div className="space-y-6 font-sans">
        <PageHeader title="Agent" />
        <StatePanel
          variant="empty"
          title="That agent identifier is not valid."
          detail="Return to the Agents directory to pick a registered agent in this space."
        />
        <Link
          href={`/space/${encodeURIComponent(space)}/agents`}
          className="inline-block text-sm font-medium text-[var(--link)] hover:underline"
        >
          ← Back to Agents
        </Link>
      </div>
    );
  }

  if (unavailable || !agent) {
    return (
      <div className="space-y-6 font-sans">
        <PageHeader title="Agent" />
        <StatePanel
          variant="error"
          title="Agent details could not be read right now."
          detail="Nothing is shown because an empty profile would be wrong."
          action={<RetryButton />}
        />
      </div>
    );
  }

  return <AgentDetailView space={space} agent={agent} older={cursor !== undefined} person={viewer.person} now={now} />;
}
