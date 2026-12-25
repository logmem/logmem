import { requireSpace } from '../../../../../lib/server/auth';
import { getAgentsData } from '../../../../../lib/server/agents';
import { agentCounts } from '../../../../../lib/agents-model.mjs';
import { PageHeader, StatTile, StatePanel, RetryButton } from '../../../../../components/ui';
import { AgentsTableView } from '../components/agents-table-view';
import { ImportBanner } from '../components/import-banner';
import UserTable from '@/components/ui/user-table';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export default async function AgentsPage({ params }: { params: Promise<{ space: string }> }) {
  const { space } = await params;
  await requireSpace(space, 'read');
  const { agents, importReceipt, unavailable, now } = await getAgentsData(space);

  if (unavailable) {
    return (
      <div className="space-y-6 font-sans">
        <PageHeader title="Agents" subtitle={`space:${space}`} />
        <StatePanel
          variant="error"
          title="Agents could not be read right now."
          detail="Nothing is shown because an empty roster would be wrong."
          action={<RetryButton />}
        />
      </div>
    );
  }

  const counts = agentCounts(agents);

  return (
    <div className="space-y-6 font-sans">
      <PageHeader
        title="Agents"
        subtitle={`Reporting status in space:${space} · reporting activity, not runtime reachability.`}
      />

      <ImportBanner space={space} receipt={importReceipt as any} />

      <section aria-label="Agent counts" className="lm-stat-grid">
        <StatTile label="Total" value={counts.total} note="in this space" />
        <StatTile label="Active" value={counts.active} note="wrote recently" />
        <StatTile label="Idle" value={counts.idle} note="recent shift" />
        <StatTile label="Quiet" value={counts.quiet} note="no recent write" />
      </section>

      <AgentsTableView space={space} agents={agents} now={now} />

      <UserTable
        caption={`Agents in space:${space}`}
        users={agents.map((a: any) => ({
          id: `${space}:${a.id}`,
          name: a.name || a.id,
          email: `agent:${a.id}@logmem.si`,
          role: a.role || 'Agent',
          status: a.status || 'active',
          lastSeen: a.lastSeenAt ? new Date(a.lastSeenAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : 'Recent',
        }))}
      />
    </div>
  );
}
