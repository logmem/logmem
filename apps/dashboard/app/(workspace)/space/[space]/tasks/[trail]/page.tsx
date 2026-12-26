import Link from 'next/link';
import { getTaskDetail } from '../../../../../../lib/server/job-detail';
import { PageHeader, RetryButton, StatePanel } from '../../../../../../components/ui';
import { TaskView } from '../../components/task-view';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export default async function TaskPage({
  params,
}: {
  params: Promise<{ space: string; trail: string }>;
}) {
  const { space, trail } = await params;
  const data = await getTaskDetail(space, trail);

  if (data.task && data.comments) {
    return <TaskView space={space} task={data.task} comments={data.comments} canWrite={data.canWrite} canManage={data.canManage} person={data.person} now={data.now} />;
  }

  return (
    <div className="space-y-6 font-sans">
      <PageHeader title="Task" subtitle={`space:${space}`} />
      {data.unavailable ? (
        <StatePanel
          variant="error"
          title="This task could not be read right now."
          detail="Nothing is shown because an empty task would be wrong."
          action={<RetryButton />}
        />
      ) : (
        <StatePanel variant="empty" title="No task here for you." detail="A task opens only for the person it is for, and for the person who asked." />
      )}
      <Link href={`/space/${space}/inbox`} className="inline-flex min-h-[44px] items-center text-sm font-medium text-[var(--link)] hover:underline">
        ← Back to Inbox
      </Link>
    </div>
  );
}
