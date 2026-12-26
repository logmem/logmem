'use client';

// The comments of one job, task, decision, plan or request, with the form to add one.
import { useRef, useState } from 'react';
import { InboxUndoToast, StatePanel } from '../../../../../components/ui';
import { relativeTime } from '../../../../../lib/inbox-model.mjs';
import type { Comments } from '../../../../../lib/server/discussion';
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
    <section id="comments" aria-labelledby="comments-h" className="scroll-mt-16 space-y-2">
      <h2 id="comments-h" className="font-heading text-base font-semibold text-[var(--text)]">Comments</h2>
      {canComment && <CommentForm target={target} run={run} onSaved={() => (onNotice ?? setNotice)('Comment added. Agents see it on the log.')} />}
      {problem === 'failed' ? (
        <StatePanel variant="error" title="Comments could not be read right now." />
      ) : items.length === 0 ? (
        <p className="text-sm text-[var(--text-muted)]">{problem === 'missing' ? missingText : 'No comments yet.'}</p>
      ) : (
        <ul className="divide-y divide-[var(--border)] rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)]">
          {items.map((c) => (
            <li key={c.trail ?? c.ts} className="space-y-1 px-4 py-3">
              <p className="text-xs text-[var(--text-muted)] break-all">
                {`human:${c.by}` === person ? 'You' : c.by} · <time title={fullTime.format(c.ts)}>{relativeTime(c.ts, now)}</time>
              </p>
              <p className="whitespace-pre-wrap text-sm text-[var(--text)] break-words">{c.summary}</p>
            </li>
          ))}
        </ul>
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
        className={`w-full rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm text-[var(--text)] placeholder:text-[var(--text-subtle)] ${FOCUS}`}
      />
      {error && <p role="alert" className="text-sm text-[var(--danger)]">{error}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={busy || !text.trim()} className={`min-h-[44px] rounded-[var(--radius-md)] bg-[var(--action)] px-4 text-sm font-semibold text-[var(--on-action)] hover:bg-[var(--action-hover)] disabled:opacity-50 ${FOCUS}`}>
          {busy ? 'Saving…' : 'Add comment'}
        </button>
        <p className="text-xs text-[var(--text-muted)]">Everyone in this space can read it on the log. It does not {NOT_DONE[target.type]}.</p>
      </div>
    </form>
  );
}
