import Link from 'next/link';
import { requireSpace } from '../../../../../../lib/server/auth';
import { getDecision } from '../../../../../../lib/server/decisions';
import { PageHeader, RetryButton, StatePanel } from '../../../../../../components/ui';
import { DecisionDetailView } from '../../components/decision-detail-view';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export default async function DecisionPage({ params }: { params: Promise<{ space: string; trail: string }> }) {
  const { space, trail } = await params;
  await requireSpace(space, 'read');
  const { decision, unavailable } = await getDecision(space, trail);

  if (decision) return <DecisionDetailView space={space} {...decision} />;

  return (
    <div className="space-y-6 font-sans">
      <PageHeader title="Decision" subtitle={`space:${space}`} />
      {unavailable ? (
        <StatePanel variant="error" title="This decision could not be read right now." detail="Nothing is shown because an empty decision would be wrong." action={<RetryButton />} />
      ) : (
        <StatePanel variant="empty" title="This space has no such decision." detail="The link may be wrong." />
      )}
      <Link href={`/space/${space}/decisions`} className="inline-flex min-h-[44px] items-center text-sm font-medium text-[var(--link)] hover:underline">
        ← Back to Decisions
      </Link>
    </div>
  );
}
