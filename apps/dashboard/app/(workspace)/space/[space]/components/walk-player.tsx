'use client';

// A walkthrough, one step on the screen at a time. The task and the preview in the writer share it.
import { useEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import { CopyId } from '../../../../../components/ui';
import type { TaskDetail } from '../../../../../lib/server/job-detail';
import { firstOpen } from '../../../../../lib/walkthrough-model.mjs';

const FOCUS =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]';
const MAIN = `min-h-[44px] rounded-[var(--radius-md)] bg-[var(--action)] px-4 text-sm font-semibold text-[var(--on-action)] hover:bg-[var(--action-hover)] disabled:opacity-50 ${FOCUS}`;
const SECOND = `min-h-[44px] rounded-[var(--radius-md)] border border-[var(--border)] px-4 text-sm font-medium text-[var(--text)] hover:border-[var(--border-strong)] disabled:opacity-50 ${FOCUS}`;
const LABEL = 'block text-xs font-medium text-[var(--text-muted)]';

export interface WalkPlayerProps {
  title: string;
  steps: TaskDetail['steps'];
  doneWhen: string | null;
  /** The text the reply starts with. */
  reply: string;
  /** Who gets the reply. */
  replyTo: string;
  canAct: boolean;
  /** Each resolves with an error to show, or null when the change is saved. */
  onTick: (step: number, checked: boolean) => Promise<string | null>;
  onFinish: (reply: string) => Promise<string | null>;
  onCantFinish?: () => void;
}

export function WalkPlayer({ title, steps, doneWhen, reply: startReply, replyTo, canAct, onTick, onFinish, onCantFinish }: WalkPlayerProps) {
  const total = steps.length;
  // Without ticks there is no reply to send, so the last step is the last screen.
  const last = canAct ? total : Math.max(0, total - 1);
  const [asked, setAsked] = useState(() => (canAct ? firstOpen(steps) : 0));
  const at = Math.min(asked, last);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [reply, setReply] = useState(startReply);
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  const left = steps.flatMap((s, i) => (s.done ? [] : [i + 1]));
  const step = at < total ? steps[at] : null;

  // A new screen starts at its heading, for the eye and for a screen reader.
  useEffect(() => {
    if (moved.current) heading.current?.focus();
  }, [at]);
  const go = (to: number) => {
    moved.current = true;
    setError('');
    setAsked(to);
  };

  const save = async (change: () => Promise<string | null>) => {
    if (busy) return false;
    setBusy(true);
    setError('');
    const problem = await change();
    setBusy(false);
    if (problem) setError(problem);
    return !problem;
  };
  const next = async () => {
    if (!canAct || step?.done || (await save(() => onTick(at, true)))) go(at + 1);
  };

  return (
    <div className="grid gap-6 font-sans md:grid-cols-[220px_minmax(0,1fr)]">
      <nav aria-label="Steps" className="hidden md:block">
        <ol className="space-y-1">
          {steps.map((s, i) => (
            <li key={i}>
              <button type="button" aria-current={i === at ? 'step' : undefined} disabled={busy} onClick={() => go(i)} className={`flex min-h-[36px] w-full items-start gap-2 rounded-[var(--radius-sm)] px-2 py-1.5 text-left text-sm ${i === at ? 'bg-[var(--brand-subtle)] font-semibold text-[var(--text)]' : 'text-[var(--text-muted)] hover:bg-[var(--surface-sunken)]'} ${FOCUS}`}>
                <span aria-hidden="true" className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-xs ${s.done ? 'border-[var(--success)] text-[var(--success)]' : 'border-[var(--border-strong)]'}`}>
                  {s.done ? <Check className="h-3 w-3" /> : i + 1}
                </span>
                <span className="min-w-0 break-words">{s.title}{s.done && <span className="sr-only"> (done)</span>}</span>
              </button>
            </li>
          ))}
        </ol>
      </nav>

      <section className="min-w-0 space-y-4 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-5 md:p-6">
        <div className="space-y-1">
          <p className="text-xs text-[var(--text-muted)] break-words">{title}</p>
          <p aria-live="polite" className="text-xs font-medium text-[var(--text-muted)]">
            {step ? `Step ${at + 1} of ${total}${step.done ? ' · done' : ''}` : left.length ? `${total - left.length} of ${total} steps done` : `All ${total} steps done`}
          </p>
          <h2 ref={heading} tabIndex={-1} className="font-heading text-xl font-bold text-[var(--text)] break-words focus:outline-none">{step ? step.title : 'Send your reply'}</h2>
        </div>

        {step ? (
          <div className="space-y-4 text-sm text-[var(--text)]">
            {step.go && (
              <div className="space-y-1">
                <span className={LABEL}>Where to go</span>
                {step.href ? <a href={step.href} target="_blank" rel="noopener noreferrer" className={`text-[var(--link)] underline break-all ${FOCUS}`}>{step.go}</a> : <p className="break-words">{step.go}</p>}
              </div>
            )}
            {step.detail && <p className="whitespace-pre-wrap break-words">{step.detail}</p>}
            {step.cmd && (
              <div className="space-y-1">
                <span className={LABEL}>Command</span>
                <div className="flex items-start gap-2 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-sunken)] px-2.5 py-2">
                  <pre className="min-w-0 flex-1 whitespace-pre-wrap font-mono text-xs break-words">{step.cmd}</pre>
                  <CopyId id={step.cmd} label={`Copy the command for step ${at + 1}`} />
                </div>
              </div>
            )}
            {step.see && (
              <div className="space-y-1 rounded-[var(--radius-md)] bg-[var(--success-subtle)] px-3 py-2">
                <span className={LABEL}>What you should see</span>
                <p className="break-words">{step.see}</p>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3 text-sm text-[var(--text)]">
            {doneWhen && <p className="break-words"><strong className="font-semibold">Done when:</strong> {doneWhen}</p>}
            <label htmlFor="walk-reply" className={LABEL}>Your reply{replyTo === 'you' ? '' : ` to ${replyTo}`} (optional)</label>
            <textarea id="walk-reply" rows={4} maxLength={1000} value={reply} disabled={busy} onChange={(e) => setReply(e.target.value)} className={`w-full rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm ${FOCUS}`} />
            {left.length > 0 && <p className="text-[var(--text-muted)]">Not done yet: step {left.join(', ')}. Tick every step before you send the reply.</p>}
          </div>
        )}
        {error && <p role="alert" className="text-sm text-[var(--danger)]">{error}</p>}

        <div className="flex flex-wrap items-center gap-2">
          {at > 0 && <button type="button" disabled={busy} onClick={() => go(at - 1)} className={SECOND}>Back</button>}
          {step && at < last && (
            <button type="button" disabled={busy} onClick={next} className={MAIN}>
              {busy ? 'Saving…' : canAct && !step.done ? (at + 1 < total ? 'Done, next step' : 'Done, last step') : at + 1 < total ? 'Next step' : 'Go to the reply'}
            </button>
          )}
          {step?.done && canAct && <button type="button" disabled={busy} onClick={() => save(() => onTick(at, false))} className={SECOND}>Mark not done</button>}
          {!step && <button type="button" disabled={busy || left.length > 0} onClick={() => save(() => onFinish(reply.trim()))} className={MAIN}>{busy ? 'Sending…' : 'Send reply'}</button>}
          {canAct && onCantFinish && <button type="button" disabled={busy} onClick={onCantFinish} className={SECOND}>I can’t finish this</button>}
        </div>
      </section>
    </div>
  );
}
