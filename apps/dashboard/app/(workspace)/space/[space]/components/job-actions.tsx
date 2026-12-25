'use client';

// The Unblock and Nudge button of one blocked job, with its dialog. Work and the job page share it.
import { ActionDialog } from '../../../../../components/ui';
import { blockedJobAction } from '../../../../../lib/actions-model.mjs';
import type { WorkJob } from '../../../../../lib/server/work';
import type { RunSpaceAction } from './use-space-action';

export const ACTION_BUTTON =
  'inline-flex min-h-[34px] items-center gap-1.5 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-semibold text-[var(--text)] hover:border-[var(--border-strong)] disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]';

export type ActionJob = Pick<WorkJob, 'id' | 'title' | 'stage' | 'owner' | 'ownerIsPerson' | 'blockedNote' | 'blockedType' | 'blockedRef'>;
export type BlockedDialog = { job: ActionJob; action: NonNullable<ReturnType<typeof blockedJobAction>> };

export function BlockedJobButton({ job, onOpen }: { job: ActionJob; onOpen: (dialog: BlockedDialog) => void }) {
  const action = blockedJobAction(job);
  if (!action) return null;
  return (
    <button type="button" aria-label={`${action.label}: ${job.title}`} onClick={() => onOpen({ job, action })} className={ACTION_BUTTON}>
      {action.label}
    </button>
  );
}

export function BlockedJobDialog({
  dialog: { job, action },
  run,
  onSaved,
  onClose,
}: {
  dialog: BlockedDialog;
  run: RunSpaceAction;
  onSaved: (message: string) => void;
  onClose: () => void;
}) {
  const unblock = action.op === 'unblock';
  return (
    <ActionDialog
      title={`${action.label}: ${job.title}`}
      detail={
        <p className="text-sm text-[var(--text-muted)] break-words">
          {job.blockedNote ? `Blocked: ${job.blockedNote}` : 'Blocked with no reason given.'}
        </p>
      }
      fieldLabel={unblock ? 'Why can the job move now?' : 'Note (optional)'}
      submitLabel={unblock ? 'Unblock' : 'Send nudge'}
      required={unblock}
      onSubmit={async (note) => {
        const res = await run(action.op, { job: job.id, ...(note ? { note } : {}), ...(action.agent ? { agent: action.agent } : {}) });
        if (!res.ok) return res.error;
        onSaved(unblock ? 'Unblocked. The owner sees it in the next Brief.' : `Nudged ${res.data.to}.`);
        return null;
      }}
      onClose={onClose}
    />
  );
}
