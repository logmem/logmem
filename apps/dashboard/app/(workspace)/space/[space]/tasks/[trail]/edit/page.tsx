import { getTaskWriter } from '../../../../../../../lib/server/walkthrough';
import { WriterPage } from '../../../components/writer-page';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export default async function EditWalkthroughPage({ params }: { params: Promise<{ space: string; trail: string }> }) {
  const { space, trail } = await params;
  return <WriterPage space={space} back={`/space/${space}/tasks/${trail}`} data={await getTaskWriter(space, trail)} />;
}
