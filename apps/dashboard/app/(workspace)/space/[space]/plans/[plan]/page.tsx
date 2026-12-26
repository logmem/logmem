import Link from 'next/link';
import { requireSpace } from '../../../../../../lib/server/auth';
import { getPlanDetail } from '../../../../../../lib/server/plans';
import { PageHeader, RetryButton, StatePanel } from '../../../../../../components/ui';
import { PlanDetailView } from '../../components/plan-detail-view';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export default async function PlanPage({ params }: { params: Promise<{ space: string; plan: string }> }) {
  const { space, plan: rawName } = await params;
  await requireSpace(space, 'read');
  const { plan, comments, canWrite, person, now, unavailable } = await getPlanDetail(space, rawName);

  if (plan && comments) return <PlanDetailView space={space} plan={plan} comments={comments} canWrite={canWrite} person={person} now={now} />;

  return (
    <div className="space-y-6 font-sans">
      <PageHeader title="Plan" subtitle={`space:${space}`} />
      {unavailable ? (
        <StatePanel variant="error" title="This plan could not be read right now." detail="Nothing is shown because an empty plan would be wrong." action={<RetryButton />} />
      ) : (
        <StatePanel variant="empty" title="This space has no such plan." detail="It may have been renamed, or the link is wrong." />
      )}
      <Link href={`/space/${space}/plans`} className="inline-flex min-h-[44px] items-center text-sm font-medium text-[var(--link)] hover:underline">
        ← Back to Plans
      </Link>
    </div>
  );
}
