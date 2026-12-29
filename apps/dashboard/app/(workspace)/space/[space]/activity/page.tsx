import { requireSpace } from '../../../../../lib/server/auth';
import { authorParam } from '../../../../../lib/activity-model.mjs';
import { getActivityData } from '../../../../../lib/server/activity';
import { PageHeader, StatePanel, RetryButton } from '../../../../../components/ui';
import { RecallForm } from '../components/recall-form';
import { ActivityView } from '../components/activity-view';

export const dynamic = 'force-dynamic';

export default async function ActivityPage({ params, searchParams }: { params: Promise<{ space: string }>; searchParams: Promise<{ by?: string | string[] }> }) {
  const { space } = await params;
  await requireSpace(space, 'read');
  const by = authorParam((await searchParams).by);
  const { entries, nextCursor, coverageNote, agents, unavailable, now } = await getActivityData(space, undefined, by);

  return (
    <div className="space-y-3.5 font-sans">
      <PageHeader
        title="Activity"
        subtitle="Every step your agents saved, newest first. LogMem never rewrites what an agent wrote."
        actions={unavailable ? undefined : <span className="lm-live-now lm-glass min-h-[36px] px-3.5">Live</span>}
      />

      {unavailable ? (
        <>
          <RecallForm space={space} />
          <StatePanel
            variant="error"
            title="Activity log could not be read right now."
            detail="Nothing is shown because an empty log would be wrong."
            action={<RetryButton />}
          />
        </>
      ) : (
        <ActivityView space={space} by={by} agents={agents} entries={entries} nextCursor={nextCursor} coverageNote={coverageNote} now={now} />
      )}
    </div>
  );
}
