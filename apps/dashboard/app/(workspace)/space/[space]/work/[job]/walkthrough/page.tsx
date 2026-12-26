import { getJobWriter } from '../../../../../../../lib/server/walkthrough';
import { WriterPage } from '../../../components/writer-page';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export default async function NewWalkthroughPage({ params }: { params: Promise<{ space: string; job: string }> }) {
  const { space, job } = await params;
  return <WriterPage space={space} back={`/space/${space}/work/${job}`} data={await getJobWriter(space, job)} />;
}
