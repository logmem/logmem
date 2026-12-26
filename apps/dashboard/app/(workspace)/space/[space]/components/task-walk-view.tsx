'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import type { TaskDetail } from '../../../../../lib/server/job-detail';
import { SendBackDialog } from './send-back-dialog';
import { useSpaceAction } from './use-space-action';
import { WalkPlayer } from './walk-player';

export function TaskWalkView({ space, task, canWrite }: { space: string; task: TaskDetail; canWrite: boolean }) {
  const router = useRouter();
  const run = useSpaceAction(space);
  const [cantFinish, setCantFinish] = useState(false);
  // The ticks just saved. They show until a refresh brings the new task.
  const [sent, setSent] = useState<{ task: TaskDetail; ticks: Record<number, boolean> }>({ task, ticks: {} });
  const ticks = sent.task === task ? sent.ticks : {};
  const canAct = task.canFinish && canWrite;

  return (
    <div data-full className="lm-walk font-sans">
      <Link href={`/space/${space}/tasks/${encodeURIComponent(task.trail)}`} className="lm-glass lm-walk-back">
        <ArrowLeft aria-hidden="true" className="size-4" />
        Back to the task
      </Link>
      {task.closed ? (
        <section role="status" className="lm-soft lm-walk-card m-auto w-full max-w-[720px] space-y-2 text-base text-[var(--text)]">
          <p className="text-[13px] font-medium text-[var(--text-muted)]">{task.closed.cantDo ? 'Sent back' : 'Finished'}</p>
          <h1 className="lm-card-title">{task.summary}</h1>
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
          {!canAct && <p className="lm-glass mx-auto">{task.canFinish ? 'Your role cannot change tasks in this space.' : `Only ${task.to === 'a teammate' ? 'the person it is for' : task.to} can tick these steps.`}</p>}
        </>
      )}
      {cantFinish && <SendBackDialog task={task} run={run} onClose={() => setCantFinish(false)} />}
    </div>
  );
}
