'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { CopyId, PageHeader } from '../../../../../components/ui';
import type { Comments } from '../../../../../lib/server/discussion';
import type { TaskDetail } from '../../../../../lib/server/job-detail';
import { ACTION_BUTTON } from './job-actions';
import { CommentsSection } from './comments-section';
import { ReassignDialog, type ReassignTarget } from './reassign-dialog';
import { SendBackDialog } from './send-back-dialog';
import { useCopy } from './use-copy';
import { useSpaceAction } from './use-space-action';

const FOCUS =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]';
const CARD = 'rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)]';

export function TaskView({ space, task, comments, canWrite, canManage, person, now }: { space: string; task: TaskDetail; comments: Comments; canWrite: boolean; canManage: boolean; person: string; now: number }) {
  const run = useSpaceAction(space);
  const [saving, setSaving] = useState<number | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [reply, setReply] = useState(task.reply);
  const [cantDo, setCantDo] = useState(false);
  const [moving, setMoving] = useState<ReassignTarget | null>(null);
  const router = useRouter();
  const { copy, toast } = useCopy();
  const href = `/space/${space}/tasks/${encodeURIComponent(task.trail)}`;
  // After a move, a person who did not ask for the task cannot read it. So this page closes for them.
  const leaves = !task.asked;
  // The tick just saved. It shows until the refresh brings the new task.
  const [sent, setSent] = useState<{ task: TaskDetail; step: number; checked: boolean } | null>(null);
  const isDone = (i: number) => (sent?.task === task && sent.step === i ? sent.checked : task.steps[i].done);
  const left = task.steps.filter((_, i) => !isDone(i)).length;
  const canAct = task.canFinish && canWrite && !task.closed;

  const tick = async (step: number, checked: boolean) => {
    if (saving !== null) return;
    setSaving(step);
    setError('');
    // rev names the instructions on screen. If they changed, the server refuses the tick.
    const res = await run('task_step', { trail: task.trail, step, checked, rev: task.rev });
    setSaving(null);
    if (res.ok) setSent({ task, step, checked });
    else setError(res.error);
  };

  const finish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sending || left > 0) return;
    setSending(true);
    setError('');
    const res = await run('task_done', { trail: task.trail, ...(reply.trim() ? { note: reply.trim() } : {}) });
    setSending(false);
    if (!res.ok) setError(res.error);
  };

  return (
    <div className="max-w-3xl space-y-6 font-sans">
      <div className="space-y-2">
        <Link href={`/space/${space}/inbox`} className={`inline-flex min-h-[32px] items-center gap-1.5 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--link)] ${FOCUS}`}>
          <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />
          Back to Inbox
        </Link>
        <PageHeader
          title={task.summary}
          subtitle={[task.mine ? `From ${task.by}` : `For ${task.to}`, task.due && `due ${task.due}`, task.time, task.place].filter(Boolean).join(' · ')}
          actions={
            <>
              {task.steps.length > 0 && !task.closed && (
                <>
                  <Link href={`${href}/walk`} className={ACTION_BUTTON}>Step by step</Link>
                  <button type="button" onClick={() => copy(`${window.location.origin}${href}/walk`, 'Link copied. Only the person it is for and the person who asked can open it.')} className={ACTION_BUTTON}>Copy link</button>
                </>
              )}
              {task.canEdit && canWrite && <Link href={`${href}/edit`} className={ACTION_BUTTON}>Edit</Link>}
              {task.job && <Link href={`/space/${space}/work/${encodeURIComponent(task.job)}`} className={ACTION_BUTTON}>Open job</Link>}
              {canManage && !task.closed && (
                <button type="button" onClick={() => setMoving({ type: 'task', id: task.trail, title: task.summary, owner: task.toRef })} className={ACTION_BUTTON}>Reassign</button>
              )}
            </>
          }
        />
      </div>

      {task.closed && (
        <div role="status" className={`${CARD} space-y-1 px-4 py-3 text-sm text-[var(--text)]`}>
          <p className="font-semibold">{task.closed.cantDo ? 'Sent back.' : 'Done.'}</p>
          {task.closed.note && <p className="whitespace-pre-wrap text-[var(--text-muted)] break-words">{task.closed.note}</p>}
        </div>
      )}

      {task.steps.length > 0 && (
        <section aria-labelledby="task-steps" className="space-y-2">
          <h2 id="task-steps" className="font-heading text-base font-semibold text-[var(--text)]">
            Steps <span className="text-sm font-normal text-[var(--text-muted)]">{task.steps.length - left} of {task.steps.length} done</span>
          </h2>
          <ol className={`${CARD} divide-y divide-[var(--border)]`}>
            {task.steps.map((s, i) => (
              <li key={i} className="flex gap-3 px-4 py-3">
                <input
                  id={`step-${i}`}
                  type="checkbox"
                  checked={isDone(i)}
                  disabled={!canAct || saving !== null}
                  onChange={(e) => tick(i, e.target.checked)}
                  className={`mt-0.5 h-5 w-5 shrink-0 accent-[var(--brand)] ${FOCUS}`}
                />
                <div className="min-w-0 flex-1 space-y-1.5 text-sm text-[var(--text-muted)]">
                  <label htmlFor={`step-${i}`} className="block font-medium text-[var(--text)] break-words">
                    {i + 1}. {s.title}
                    {saving === i && <span className="ml-2 text-xs font-normal text-[var(--text-muted)]">Saving…</span>}
                  </label>
                  {s.go && (
                    <p className="break-words">
                      Go to:{' '}
                      {s.href ? (
                        <a href={s.href} target="_blank" rel="noopener noreferrer" className={`text-[var(--link)] underline break-all ${FOCUS}`}>{s.go}</a>
                      ) : (
                        s.go
                      )}
                    </p>
                  )}
                  {s.detail && <p className="whitespace-pre-wrap break-words">{s.detail}</p>}
                  {s.cmd && (
                    <div className="flex items-start gap-2 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-sunken)] px-2.5 py-2">
                      <pre className="min-w-0 flex-1 whitespace-pre-wrap font-mono text-xs text-[var(--text)] break-words">{s.cmd}</pre>
                      <CopyId id={s.cmd} label={`Copy the command for step ${i + 1}`} />
                    </div>
                  )}
                  {s.see && <p className="break-words">You should see: {s.see}</p>}
                </div>
              </li>
            ))}
          </ol>
        </section>
      )}

      {task.doneWhen && !task.closed && (
        <p className="text-sm text-[var(--text-muted)] break-words">
          <strong className="font-semibold text-[var(--text)]">Done when:</strong> {task.doneWhen}
        </p>
      )}
      {error && <p role="alert" className="text-sm text-[var(--danger)]">{error}</p>}

      {canAct && (
        <form onSubmit={finish} className="space-y-2">
          <label htmlFor="task-reply" className="block text-sm font-medium text-[var(--text)]">Your reply{task.by === 'you' ? '' : ` to ${task.by}`} (optional)</label>
          <textarea
            id="task-reply"
            rows={3}
            maxLength={1000}
            value={reply}
            disabled={sending}
            onChange={(e) => setReply(e.target.value)}
            className={`w-full rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm text-[var(--text)] ${FOCUS}`}
          />
          <div className="flex flex-wrap items-center gap-2">
            <button type="submit" disabled={sending || saving !== null || left > 0} className={`min-h-[44px] rounded-[var(--radius-md)] bg-[var(--action)] px-4 text-sm font-semibold text-[var(--on-action)] hover:bg-[var(--action-hover)] disabled:opacity-50 ${FOCUS}`}>
              {sending ? 'Saving…' : 'Mark done'}
            </button>
            <button type="button" disabled={sending} onClick={() => setCantDo(true)} className={`min-h-[44px] rounded-[var(--radius-md)] border border-[var(--border)] px-4 text-sm font-medium text-[var(--text)] hover:border-[var(--border-strong)] disabled:opacity-50 ${FOCUS}`}>
              I can’t do this
            </button>
            {left > 0 && <p className="text-xs text-[var(--text-muted)]">Tick every step first.</p>}
          </div>
        </form>
      )}
      {!task.closed && !canAct && (
        <p className="text-sm text-[var(--text-muted)]">{task.canFinish ? 'Your role cannot change tasks in this space.' : `Only ${task.to === 'a teammate' ? 'the person it is for' : task.to} can finish this task.`}</p>
      )}

      <CommentsSection space={space} comments={comments} person={person} now={now} />

      {moving && (
        <ReassignDialog
          space={space}
          target={moving}
          run={run}
          refresh={!leaves}
          onSaved={() => {
            if (!leaves) return;
            router.push(task.job ? `/space/${space}/work/${encodeURIComponent(task.job)}` : `/space/${space}/inbox`);
            router.refresh();
          }}
          onClose={() => setMoving(null)}
        />
      )}
      {cantDo && <SendBackDialog task={task} run={run} onClose={() => setCantDo(false)} />}
      {toast}
    </div>
  );
}
