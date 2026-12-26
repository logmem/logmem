import Link from 'next/link';
import { PageHeader, RetryButton, StatePanel } from '../../../../../components/ui';

/** Shown in place of a task that this person cannot open, or that could not be read. */
export function TaskMissing({ space, unavailable }: { space: string; unavailable: boolean }) {
  return (
    <div className="space-y-6 font-sans">
      <PageHeader title="Task" subtitle={`space:${space}`} />
      {unavailable ? (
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
