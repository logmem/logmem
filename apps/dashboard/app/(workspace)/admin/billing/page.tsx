import { redirect } from 'next/navigation';
import { PageHeader } from '../../../../components/ui';
import { getAdminBillingData } from '../../../../lib/server/billing';
import { ACCESS_DENIED_PATH } from '../../../../lib/server/routes.mjs';
import { AdminBillingView } from './admin-billing-view';
import {
  UsageDashboard,
  UsageDashboardHeader,
  UsageDashboardTitle,
  UsageItem,
  UsageList,
} from '@/components/ui/usage-dashboard';
import { UsageMeter } from '@/components/ui/usage-meter';
import { Meter } from '@/components/ui/meter';
import { SerfDashboard } from '@/components/ui/serf-dashboard';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export default async function AdminBillingPage() {
  let initial;
  try {
    initial = await getAdminBillingData();
  } catch (err: any) {
    if (err?.status === 403 || err?.code === 'forbidden') {
      redirect(ACCESS_DENIED_PATH);
    }
    throw err;
  }

  return (
    <main className="min-h-screen bg-[var(--bg)] font-sans text-[var(--text)]">
      <div className="mx-auto w-full max-w-[var(--content-max)] space-y-3.5 p-4 pb-20 md:px-9">
        <PageHeader
          title="Subscription & Billing Admin"
          subtitle="Inspect all Clerk workspaces, override plan tiers or custom quotas, and review billing audit events."
          back={{ href: '/select-space', label: 'Back to spaces' }}
          actions={<span className="lm-due" data-tone="info">Deploy {initial.actor.role}</span>}
        />

        <AdminBillingView initial={initial} />

        <section aria-labelledby="admin-sample-h" className="space-y-3.5 pt-6">
          <div>
            <h2 id="admin-sample-h" className="font-heading text-[var(--text)]">Sample charts</h2>
            <p className="mt-1 text-sm text-[var(--text-muted)]">
              These charts show sample numbers. Only the count of active workspaces is real.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
            <UsageDashboard>
              <UsageDashboardHeader>
                <UsageDashboardTitle>Platform Quotas &amp; Metering</UsageDashboardTitle>
                <span className="font-mono text-xs text-[var(--text-muted)]">Sample</span>
              </UsageDashboardHeader>
              <UsageList>
                <UsageItem
                  label="Active Workspaces"
                  value={initial.workspaces.length}
                  max={100}
                  caption={`${initial.workspaces.length} / 100`}
                />
                <UsageItem
                  label="Writes this cycle"
                  value={14820}
                  max={100000}
                  caption="14.8k / 100k"
                />
                <UsageItem
                  label="MCP HTTP tool calls"
                  value={42190}
                  max={250000}
                  caption="42.2k / 250k"
                />
              </UsageList>
            </UsageDashboard>

            <UsageMeter
              label="Workspace storage by stream"
              limit={100}
              unit="GB"
              segments={[
                { id: 'events', label: 'Event streams', value: 38 },
                { id: 'jobs', label: 'Job snapshots', value: 22 },
                { id: 'backups', label: 'Redis backups', value: 14 },
              ]}
            />
          </div>

          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
            <Meter label="Tasks synced this month" used={4820} budget={5000} unit="tasks" />
            <Meter label="Bridge spend today" used={7.4} budget={9} format={(v) => `$${v.toFixed(2)}`} />
          </div>

          <SerfDashboard />
        </section>
      </div>
    </main>
  );
}
