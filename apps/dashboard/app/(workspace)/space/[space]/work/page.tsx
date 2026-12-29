import { requireSpace } from '../../../../../lib/server/auth';
import { getWorkData } from '../../../../../lib/server/work';
import { PageHeader, StatePanel, RetryButton } from '../../../../../components/ui';
import { WorkBar } from '../components/work-bar';
import { WorkView } from '../components/work-view';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export default async function WorkPage({ params }: { params: Promise<{ space: string }> }) {
  const { space } = await params;
  const viewer = await requireSpace(space, 'read');
  const { jobs, unavailable, quietUnknown, now } = await getWorkData(space);

  if (!unavailable) return <WorkView space={space} jobs={jobs} quietUnknown={quietUnknown} person={viewer.person} canWrite={viewer.permissions.canWrite} now={now} />;
  return (
    <div className="space-y-3.5 font-sans">
      <PageHeader title="Work" subtitle="Each job has one owner, one stage and its own log." />
      <WorkBar space={space} current="work" />
      <StatePanel
        variant="error"
        title="Jobs could not be read right now."
        detail="Nothing is shown because an empty list would be wrong."
        action={<RetryButton />}
      />
    </div>
  );
}
