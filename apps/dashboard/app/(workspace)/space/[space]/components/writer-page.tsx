import Link from 'next/link';
import { PageHeader, RetryButton, StatePanel } from '../../../../../components/ui';
import type { getJobWriter } from '../../../../../lib/server/walkthrough';
import { WalkthroughWriter } from './walkthrough-writer';

const WHY = {
  missing: ['Nothing to write here.', 'The link may be wrong, or another person wrote this walkthrough.'],
  role: ['Your role cannot write in this space.', 'Ask a workspace owner for edit access.'],
  closed: ['This can no longer change.', 'The job is finished, or a person has started the walkthrough. Write a new one on an open job.'],
} as const;

/** The writer, or why it cannot open. */
export function WriterPage({ space, back, data }: { space: string; back: string; data: Awaited<ReturnType<typeof getJobWriter>> }) {
  if (data.writer) return <WalkthroughWriter space={space} writer={data.writer} />;
  return (
    <div className="space-y-6 font-sans">
      <PageHeader title="Walkthrough" />
      {data.reason === 'failed' ? (
        <StatePanel variant="error" title="The walkthrough could not be read right now." detail="Nothing is shown, so you cannot overwrite it by mistake." action={<RetryButton />} />
      ) : (
        <StatePanel variant="empty" title={WHY[data.reason][0]} detail={WHY[data.reason][1]} />
      )}
      <Link href={back} className="inline-flex min-h-[44px] items-center text-sm font-medium text-[var(--link)] hover:underline">← Back</Link>
    </div>
  );
}
