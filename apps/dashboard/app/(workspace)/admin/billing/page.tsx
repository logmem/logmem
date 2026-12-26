import { redirect } from 'next/navigation';
import { PageHeader } from '../../../../components/ui';
import { getAdminBillingData } from '../../../../lib/server/billing';
import { ACCESS_DENIED_PATH } from '../../../../lib/server/routes.mjs';
import { AdminBillingView } from './admin-billing-view';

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
      </div>
    </main>
  );
}
