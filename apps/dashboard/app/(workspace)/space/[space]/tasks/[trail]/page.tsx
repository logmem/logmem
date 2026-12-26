import { getTaskDetail } from '../../../../../../lib/server/job-detail';
import { TaskMissing } from '../../components/task-missing';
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

  return <TaskMissing space={space} unavailable={data.unavailable} />;
}
