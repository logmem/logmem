'use client';

// The comments of one job, task, decision, plan or request, with the form to add one.
import { useRef, useState } from 'react';
import { AgentLogo, InboxUndoToast, LiveList, StatePanel } from '../../../../../components/ui';
import { relativeTime, whoLabel } from '../../../../../lib/inbox-model.mjs';
import type { Comments } from '../../../../../lib/server/discussion';
import { ACTION_BUTTON } from './action-button';
import { useSpaceAction, type RunSpaceAction } from './use-space-action';

const FOCUS =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]';
const fullTime = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/New_York' });
const NOT_DONE = { job: 'close the job', task: 'finish the task', decision: 'answer the decision', plan: 'change the plan', coord: 'answer the request' };

export function CommentsSection({
  space,
  comments,
  person,
  now,
  missingText = 'No comments yet.',
  onNotice,
}: {
  space: string;
  comments: Comments;
  person: string;
  now: number;
  /** Shown when this record cannot hold comments. */
  missingText?: string;
  /** A page with its own message passes this, so two messages never cover each other. */
  onNotice?: (message: string) => void;
}) {
  const run = useSpaceAction(space);
  const [notice, setNotice] = useState('');
  const { target, items, more, canComment, problem } = comments;

  return (
    <section id="comments" aria-labelledby="comments-h" className="lm-soft lm-brief-panel scroll-mt-16 space-y-3">
      <h2 id="comments-h" className="font-heading text-[var(--text)]">Comments</h2>
      {canComment && <CommentForm target={target} run={run} onSaved={() => (onNotice ?? setNotice)('Comment added. Agents see it on the log.')} />}
      {problem === 'failed' ? (
        <StatePanel variant="error" title="Comments could not be read right now." />
      ) : items.length === 0 ? (
        <p className="text-sm text-[var(--text-muted)]">{problem === 'missing' ? missingText : 'No comments yet.'}</p>
      ) : (
        <LiveList ids={items.map((c) => String(c.trail ?? c.ts))} at={now} capped className="lm-log pt-2">
          {items.map((c) => (
            <li key={c.trail ?? c.ts}>
              <AgentLogo id={`human:${c.by}`} size="lg" />
              <div className="min-w-0 flex-1 pt-0.5">
                <p className="text-[13px] text-[var(--text-muted)] break-all">
                  <b className="font-semibold text-[var(--text)]">{whoLabel(`human:${c.by}`, person)}</b> · <time title={fullTime.format(c.ts)}>{relativeTime(c.ts, now)}</time>
                </p>
                <p className="mt-1 whitespace-pre-wrap text-[15px] text-[var(--text)] break-words">{c.summary}</p>
              </div>
            </li>
          ))}
        </LiveList>
      )}
      {more && <p className="text-xs text-[var(--text-muted)]">These are the newest {items.length} comments. Older ones are in the log.</p>}
      <InboxUndoToast open={Boolean(notice)} message={notice} status="restored" onUndo={() => {}} onDismiss={() => setNotice('')} />
    </section>
  );
}

function CommentForm({ target, run, onSaved }: { target: Comments['target']; run: RunSpaceAction; onSaved: () => void }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // The same text keeps its id, so a second try after a lost answer cannot post it twice.
  const request = useRef<{ text: string; id: string } | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = text.trim();
    if (busy || !clean) return;
    if (request.current?.text !== clean) request.current = { text: clean, id: crypto.randomUUID() };
    setBusy(true);
    setError('');
    const res = await run('comment', { type: target.type, id: target.id, text: clean, request_id: request.current.id });
    setBusy(false);
    if (!res.ok) return setError(res.error);
    request.current = null;
    setText('');
    onSaved();
  };

  return (
    <form onSubmit={submit} className="space-y-2">
      <label htmlFor="comment-text" className="sr-only">Comment</label>
      <textarea
        id="comment-text"
        rows={2}
        maxLength={2000}
        value={text}
        disabled={busy}
        onChange={(e) => setText(e.target.value)}
        placeholder={`Add context to this ${target.type === 'coord' ? 'request' : target.type}`}
        className={`w-full rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-sm text-[var(--text)] placeholder:text-[var(--text-subtle)] ${FOCUS}`}
      />
      {error && <p role="alert" className="text-sm text-[var(--danger)]">{error}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={busy || !text.trim()} className={ACTION_BUTTON}>
          {busy ? 'Saving…' : 'Add comment'}
        </button>
        <p className="text-xs text-[var(--text-muted)]">Everyone in this space can read it on the log. It does not {NOT_DONE[target.type]}.</p>
      </div>
    </form>
  );
}
