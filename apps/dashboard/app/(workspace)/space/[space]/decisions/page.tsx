import { requireSpace } from '../../../../../lib/server/auth';
import { getDecisions } from '../../../../../lib/server/decisions';
import { PageHeader, RetryButton, StatePanel } from '../../../../../components/ui';
import { DecisionsView } from '../components/decisions-view';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export default async function DecisionsPage({ params }: { params: Promise<{ space: string }> }) {
  const { space } = await params;
  await requireSpace(space, 'read');
  const data = await getDecisions(space);

  return (
    <div className="space-y-6 font-sans">
      <PageHeader
        title="Decisions"
        subtitle="An agent that asks stops and waits here. Your answer goes to the log. Approval permits the action, it does not show that the action is done."
      />
      {data ? (
        <DecisionsView space={space} {...data} />
      ) : (
        <StatePanel variant="error" title="Decisions could not be read right now." detail="Nothing is shown because an empty list would be wrong." action={<RetryButton />} />
      )}
    </div>
  );
}
