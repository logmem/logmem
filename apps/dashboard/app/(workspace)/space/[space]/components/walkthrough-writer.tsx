'use client';

// Writes a walkthrough: a task for one person, with at most 7 steps. The preview saves nothing.
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { PageHeader } from '../../../../../components/ui';
import { shortName } from '../../../../../lib/inbox-model.mjs';
import type { TaskDetail } from '../../../../../lib/server/job-detail';
import type { WalkDraft, Writer } from '../../../../../lib/server/walkthrough';
import { blankStep, draftProblem, LIMITS, MAX_STEPS, previewSteps, toWalkthrough } from '../../../../../lib/walkthrough-model.mjs';
import { ACTION_BUTTON } from './action-button';
import { useSpaceAction } from './use-space-action';
import { WalkPlayer } from './walk-player';

const FOCUS =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]';
const INPUT = `min-h-[44px] w-full rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm text-[var(--text)] placeholder:text-[var(--text-subtle)] ${FOCUS}`;
const MAIN = `min-h-[44px] rounded-[var(--radius-md)] bg-[var(--action)] px-4 text-sm font-semibold text-[var(--on-action)] hover:bg-[var(--action-hover)] disabled:opacity-50 ${FOCUS}`;
const SECOND = `inline-flex min-h-[44px] items-center rounded-[var(--radius-md)] border border-[var(--border)] px-4 text-sm font-medium text-[var(--text)] hover:border-[var(--border-strong)] disabled:opacity-50 ${FOCUS}`;

function Field({ id, label, help, value, max, onChange, rows, placeholder, required }: { id: string; label: string; help?: string; value: string; max: number; onChange: (v: string) => void; rows?: number; placeholder?: string; required?: boolean }) {
  const props = { id, value, maxLength: max, placeholder, required, 'aria-describedby': help ? `${id}-help` : undefined, onChange: (e: { target: { value: string } }) => onChange(e.target.value), className: INPUT };
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-xs font-medium text-[var(--text-muted)]">{label}</label>
      {rows ? <textarea rows={rows} {...props} /> : <input type="text" autoComplete="off" {...props} />}
      {help && <p id={`${id}-help`} className="text-xs text-[var(--text-muted)]">{help}</p>}
    </div>
  );
}

export function WalkthroughWriter({ space, writer }: { space: string; writer: Writer }) {
  const { job, edit, person, people } = writer;
  const router = useRouter();
  const run = useSpaceAction(space);
  const nextKey = useRef(0);
  const keyed = (step: WalkDraft['steps'][number]) => ({ ...step, key: nextKey.current++ });
  const [draft, setDraft] = useState(() => {
    const start: WalkDraft = edit?.draft ?? { summary: '', to: person, doneWhen: '', reply: '', steps: [blankStep()] };
    return { ...start, steps: start.steps.map(keyed) };
  });
  const [ticks, setTicks] = useState<Record<number, boolean> | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  // The same text keeps its id, so a second try after a lost answer saves once.
  const request = useRef<{ key: string; id: string } | null>(null);
  const back = edit ? `/space/${space}/tasks/${encodeURIComponent(edit.trail)}` : `/space/${space}/work/${encodeURIComponent(job!.id)}`;

  const set = (change: Partial<WalkDraft>) => {
    setError('');
    setDraft((d) => ({ ...d, ...change }) as typeof d);
  };
  const setStep = (i: number, change: Partial<WalkDraft['steps'][number]>) => {
    setError('');
    setDraft((d) => ({ ...d, steps: d.steps.map((s, k) => (k === i ? { ...s, ...change } : s)) }));
  };
  const move = (i: number, by: number) => setDraft((d) => {
    const steps = [...d.steps];
    steps.splice(i + by, 0, ...steps.splice(i, 1));
    return { ...d, steps };
  });
  /** Says what is missing and goes to that field. */
  const ready = () => {
    const problem = draftProblem(draft);
    setError(problem?.message ?? '');
    if (problem) document.getElementById(problem.field)?.focus();
    return !problem;
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || !ready()) return;
    setSaving(true);
    const fields = { to: draft.to.trim(), summary: draft.summary.trim(), walkthrough: toWalkthrough(draft) };
    const key = JSON.stringify(fields);
    if (request.current?.key !== key) request.current = { key, id: crypto.randomUUID() };
    const res = await run('write_walkthrough', { ...fields, ...(edit ? { trail: edit.trail, rev: edit.rev } : { job: job!.id, request_id: request.current.id }) }, { refresh: false });
    if (!res.ok) {
      setSaving(false);
      setError(res.error);
      return;
    }
    router.push(`/space/${space}/tasks/${encodeURIComponent(res.data.task.trail)}`);
    router.refresh();
  };

  if (ticks) {
    return (
      <div className="mx-auto max-w-4xl space-y-6 font-sans">
        <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-sunken)] px-4 py-3 text-sm text-[var(--text)]">
          <p><strong className="font-semibold">Preview.</strong> {sent ? 'Nothing was sent.' : 'This is what the person will see. Nothing is saved.'}</p>
          <button type="button" onClick={() => { setTicks(null); setSent(false); }} className={ACTION_BUTTON}>Back to the writer</button>
        </div>
        <WalkPlayer
          title={draft.summary}
          steps={(previewSteps(draft) as TaskDetail['steps']).map((s, i) => ({ ...s, done: ticks[i] === true }))}
          doneWhen={draft.doneWhen.trim() || null}
          reply={draft.reply}
          replyTo={shortName(person).startsWith('user_') ? 'you' : shortName(person)}
          canAct
          onTick={async (step, checked) => { setTicks((t) => ({ ...t, [step]: checked })); return null; }}
          onFinish={async () => { setSent(true); return null; }}
        />
      </div>
    );
  }

  return (
    <div className="max-w-3xl space-y-6 font-sans">
      <div className="space-y-2">
        <Link href={back} className={`inline-flex min-h-[32px] items-center gap-1.5 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--link)] ${FOCUS}`}>
          <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />
          {edit ? 'Back to the task' : 'Back to the job'}
        </Link>
        <PageHeader title={edit ? 'Edit walkthrough' : 'Write a walkthrough'} subtitle={job ? `For the job “${job.title}”. The job waits until the person finishes.` : 'You can edit it until the first step is ticked.'} />
      </div>

      <form noValidate onSubmit={save} className="space-y-6">
        <div className="grid gap-4 md:grid-cols-2">
          <Field id="walk-title" label="Title" required value={draft.summary} max={LIMITS.title} placeholder="Add the npm token to the vault" onChange={(summary) => set({ summary })} />
          {people ? (
            <div className="space-y-1">
              <label htmlFor="walk-to" className="block text-xs font-medium text-[var(--text-muted)]">Who is it for?</label>
              <select id="walk-to" value={draft.to} onChange={(e) => set({ to: e.target.value })} className={INPUT}>
                {people.map((p) => <option key={p.id} value={p.id}>{p.label.replace(/^human:/, '')}</option>)}
              </select>
            </div>
          ) : (
            <Field id="walk-to" label="Who is it for?" required value={draft.to} max={75} help="A person, as human:<id>." onChange={(to) => set({ to })} />
          )}
        </div>

        {draft.steps.map((s, i) => (
          <fieldset key={s.key} className="space-y-4 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-4">
            <legend className="px-1 text-sm font-semibold text-[var(--text)]">Step {i + 1} of {draft.steps.length}</legend>
            <Field id={`walk-step-${i}`} label="What to do" required value={s.title} max={LIMITS.title} onChange={(title) => setStep(i, { title })} />
            <Field id={`walk-go-${i}`} label="Where to go (optional)" help="A web address becomes a link. Plain words work too." value={s.go} max={LIMITS.go} onChange={(go) => setStep(i, { go })} />
            <Field id={`walk-detail-${i}`} label="More detail (optional)" rows={2} value={s.detail} max={LIMITS.detail} onChange={(detail) => setStep(i, { detail })} />
            <Field id={`walk-cmd-${i}`} label="Command to copy (optional)" value={s.cmd} max={LIMITS.cmd} onChange={(cmd) => setStep(i, { cmd })} />
            <Field id={`walk-see-${i}`} label="What they should see (optional)" value={s.see} max={LIMITS.see} onChange={(see) => setStep(i, { see })} />
            {draft.steps.length > 1 && (
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={i === 0} aria-label={`Move step ${i + 1} up`} onClick={() => move(i, -1)} className={ACTION_BUTTON}>Move up</button>
                <button type="button" disabled={i === draft.steps.length - 1} aria-label={`Move step ${i + 1} down`} onClick={() => move(i, 1)} className={ACTION_BUTTON}>Move down</button>
                <button type="button" aria-label={`Remove step ${i + 1}`} onClick={() => setDraft((d) => ({ ...d, steps: d.steps.filter((_, k) => k !== i) }))} className={ACTION_BUTTON}>Remove</button>
              </div>
            )}
          </fieldset>
        ))}
        <button type="button" disabled={draft.steps.length >= MAX_STEPS} onClick={() => setDraft((d) => ({ ...d, steps: [...d.steps, keyed(blankStep())] }))} className={SECOND}>Add a step ({draft.steps.length} of {MAX_STEPS})</button>

        <div className="grid gap-4 md:grid-cols-2">
          <Field id="walk-done-when" label="Done when (optional)" value={draft.doneWhen} max={LIMITS.doneWhen} onChange={(doneWhen) => set({ doneWhen })} />
          <Field id="walk-draft-reply" label="Reply they send back (optional)" rows={2} help="They can change this text on the last screen." value={draft.reply} max={LIMITS.reply} onChange={(reply) => set({ reply })} />
        </div>

        <p className="text-xs text-[var(--text-muted)]">Do not paste a password, key or token. Say where it is stored.</p>
        {error && <p role="alert" className="text-sm text-[var(--danger)]">{error}</p>}
        <div className="flex flex-wrap gap-2">
          <button type="submit" disabled={saving} className={MAIN}>{saving ? 'Saving…' : edit ? 'Save changes' : 'Save walkthrough'}</button>
          <button type="button" disabled={saving} onClick={() => { if (ready()) setTicks({}); }} className={SECOND}>Preview</button>
          <Link href={back} className={SECOND}>Cancel</Link>
        </div>
      </form>
    </div>
  );
}
