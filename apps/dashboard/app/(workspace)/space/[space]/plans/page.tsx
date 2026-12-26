import { requireSpace } from '../../../../../lib/server/auth';
import { getPlans } from '../../../../../lib/server/plans';
import { PageHeader, RetryButton, StatePanel } from '../../../../../components/ui';
import { SeedCard } from '../components/seed-card';
import { PlansView } from '../components/plans-view';
import { WorkTabs } from '../components/work-tabs';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export default async function PlansPage({ params }: { params: Promise<{ space: string }> }) {
  const { space } = await params;
  const viewer = await requireSpace(space, 'read');
  const { plans, canWrite, unavailable } = await getPlans(space);

  return (
    <div className="space-y-6 font-sans">
      <PageHeader title="Plans" subtitle="Every job belongs to one plan. Only one plan can be Top priority." />
      <WorkTabs space={space} current="plans" />
      {unavailable ? (
        <StatePanel variant="error" title="Plans could not be read right now." detail="Nothing is shown because an empty list would be wrong." action={<RetryButton />} />
      ) : plans.length === 0 ? (
        <>
          <StatePanel variant="empty" title="No plans yet." detail="Agents put a job in a plan with logmem_assign and details.plan. Each plan then appears here with its milestones." />
          {canWrite && <SeedCard project={viewer.space.name} />}
        </>
      ) : (
        <PlansView space={space} plans={plans} canWrite={canWrite} />
      )}
    </div>
  );
}
