import { getTaskDetail } from '../../../../../../../lib/server/job-detail';
import { TaskMissing } from '../../../components/task-missing';
import { TaskWalkView } from '../../../components/task-walk-view';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export default async function WalkPage({ params }: { params: Promise<{ space: string; trail: string }> }) {
  const { space, trail } = await params;
  const data = await getTaskDetail(space, trail);
  if (data.task) return <TaskWalkView space={space} task={data.task} canWrite={data.canWrite} />;
  return <TaskMissing space={space} unavailable={data.unavailable} />;
}
