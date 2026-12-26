'use client';

// Closes a task that a person cannot do, with the reason. The task page and the walkthrough share it.
import { ActionDialog } from '../../../../../components/ui';
import type { RunSpaceAction } from './use-space-action';

export function SendBackDialog({ task, run, onClose }: { task: { trail: string; by: string }; run: RunSpaceAction; onClose: () => void }) {
  return (
    <ActionDialog
      title="Send this task back"
      detail={<p className="text-sm text-[var(--text-muted)]">This closes the task. {task.by === 'you' ? 'Your reason stays on the log of the job.' : `Your reason goes to ${task.by}, who must find another way.`}</p>}
      fieldLabel="What stopped you?"
      submitLabel="Send back"
      required
      maxLength={1000}
      onSubmit={async (reason) => {
        const res = await run('task_cant_do', { trail: task.trail, reason });
        return res.ok ? null : res.error;
      }}
      onClose={onClose}
    />
  );
}
