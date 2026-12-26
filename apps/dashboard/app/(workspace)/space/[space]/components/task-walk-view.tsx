'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import type { TaskDetail } from '../../../../../lib/server/job-detail';
import { SendBackDialog } from './send-back-dialog';
import { useSpaceAction } from './use-space-action';
import { WalkPlayer } from './walk-player';

const FOCUS =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]';

export function TaskWalkView({ space, task, canWrite }: { space: string; task: TaskDetail; canWrite: boolean }) {
  const router = useRouter();
  const run = useSpaceAction(space);
  const [cantFinish, setCantFinish] = useState(false);
  // The ticks just saved. They show until a refresh brings the new task.
  const [sent, setSent] = useState<{ task: TaskDetail; ticks: Record<number, boolean> }>({ task, ticks: {} });
  const ticks = sent.task === task ? sent.ticks : {};
  const canAct = task.canFinish && canWrite;

  return (
    <div className="mx-auto max-w-4xl space-y-6 font-sans">
      <Link href={`/space/${space}/tasks/${encodeURIComponent(task.trail)}`} className={`inline-flex min-h-[32px] items-center gap-1.5 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--link)] ${FOCUS}`}>
        <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />
        Back to the task
      </Link>
      {task.closed ? (
        <section role="status" className="space-y-2 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-5 text-sm text-[var(--text)] md:p-6">
          <p className="text-xs font-medium text-[var(--text-muted)]">{task.closed.cantDo ? 'Sent back' : 'Finished'}</p>
          <h1 className="font-heading text-xl font-bold break-words">{task.summary}</h1>
          {task.closed.note && <p className="whitespace-pre-wrap text-[var(--text-muted)] break-words">{task.closed.note}</p>}
        </section>
      ) : (
        <>
          <h1 className="sr-only">{task.summary}</h1>
          <WalkPlayer
            title={task.summary}
            steps={task.steps.map((s, i) => ({ ...s, done: ticks[i] ?? s.done }))}
            doneWhen={task.doneWhen}
            reply={task.reply}
            replyTo={task.by}
            canAct={canAct}
            onTick={async (step, checked) => {
              // rev names the instructions on screen. If they changed, the server refuses the tick.
              // A saved tick needs no refresh. One that cannot read the task would close this page.
              const res = await run('task_step', { trail: task.trail, step, checked, rev: task.rev }, { refresh: false });
              if (!res.ok) {
                if (res.status === 409 || res.unknown) router.refresh();
                return res.error;
              }
              setSent((s) => ({ task, ticks: { ...(s.task === task ? s.ticks : {}), [step]: checked } }));
              return null;
            }}
            onFinish={async (reply) => {
              const res = await run('task_done', { trail: task.trail, ...(reply ? { note: reply } : {}) });
              return res.ok ? null : res.error;
            }}
            onCantFinish={() => setCantFinish(true)}
          />
          {!canAct && <p className="text-sm text-[var(--text-muted)]">{task.canFinish ? 'Your role cannot change tasks in this space.' : `Only ${task.to === 'a teammate' ? 'the person it is for' : task.to} can tick these steps.`}</p>}
        </>
      )}
      {cantFinish && <SendBackDialog task={task} run={run} onClose={() => setCantFinish(false)} />}
    </div>
  );
}
