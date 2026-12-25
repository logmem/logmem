'use client';

import Link from 'next/link';
import { useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { CopyId, EntryRow, InboxUndoToast, KindChip, PageHeader, StatePanel } from '../../../../../components/ui';
import { relativeTime, shortName } from '../../../../../lib/inbox-model.mjs';
import type { JobComment, JobDetail } from '../../../../../lib/server/job-detail';
import { ACTION_BUTTON, BlockedJobButton, BlockedJobDialog, type BlockedDialog } from './job-actions';
import { useSpaceAction } from './use-space-action';

const FOCUS =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]';
const CARD = 'rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)]';
const STAGE_KIND: Record<string, string> = { active: 'progress', blocked: 'stuck', open: 'assigned', done: 'done' };
const fullTime = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/New_York' });

interface Props {
  space: string;
  job: JobDetail;
  comments: JobComment[];
  commentsFailed: boolean;
  older: { log: JobDetail['log']; nextCursor: string | null } | null;
  person: string;
  canWrite: boolean;
  canComment: boolean;
  moreComments: boolean;
  operator: boolean;
  now: number;
}

export function JobDetailView({ space, job, comments, commentsFailed, older, person, canWrite, canComment, moreComments, operator, now }: Props) {
  const run = useSpaceAction(space);
  const [blocked, setBlocked] = useState<BlockedDialog | null>(null);
  const [notice, setNotice] = useState('');
  const log = older ?? { log: job.log, nextCursor: job.nextCursor };
  const href = `/space/${space}/work/${encodeURIComponent(job.id)}`;
  const facts: Array<[string, React.ReactNode]> = [
    ['Owner', job.owner || 'Unassigned'],
    ['Plan', job.plan && <Link href={`/space/${space}/plans/${encodeURIComponent(job.plan)}`} className={`text-[var(--link)] hover:underline ${FOCUS}`}>{job.plan}</Link>],
    ['Track', job.track],
    ['Due', job.due],
  ];

  return (
    <div className="space-y-6 font-sans">
      <div className="space-y-2">
        <Link href={`/space/${space}/work`} className={`inline-flex min-h-[32px] items-center gap-1.5 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--link)] ${FOCUS}`}>
          <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />
          Back to Work
        </Link>
        <PageHeader
          title={job.title}
          subtitle={job.desc ?? undefined}
          actions={
            <>
              <KindChip kind={STAGE_KIND[job.stage] || job.stage} />
              <CopyId id={`job:${job.id}`} label={`Copy job:${job.id}`} />
            </>
          }
        />
        <dl className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-[var(--text-muted)]">
          {facts.filter(([, value]) => value).map(([name, value]) => (
            <div key={name} className="flex gap-1.5">
              <dt>{name}</dt>
              <dd className="font-medium text-[var(--text)] break-all">{value}</dd>
            </div>
          ))}
        </dl>
        {job.evidence && <p className="text-xs text-[var(--text-muted)] break-words">Evidence: {job.evidence}</p>}
      </div>

      {job.stage === 'blocked' && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--danger)]/30 bg-[var(--danger-subtle)] px-4 py-3">
          <p className="min-w-0 flex-1 text-sm text-[var(--text)] break-words">
            <strong className="font-semibold text-[var(--danger)]">Blocked.</strong> {job.blockedNote || 'No reason given.'}
          </p>
          {canWrite && <BlockedJobButton job={job} onOpen={setBlocked} />}
        </div>
      )}
      {job.next && (
        <p className={`${CARD} px-4 py-3 text-sm text-[var(--text)] break-words`}>
          <strong className="font-semibold">Next:</strong> {job.next}
        </p>
      )}

      {job.decisions.length > 0 && (
        <section aria-labelledby="job-decisions" className="space-y-2">
          <h2 id="job-decisions" className="font-heading text-base font-semibold text-[var(--text)]">Decisions waiting</h2>
          <ul className={`${CARD} divide-y divide-[var(--border)]`}>
            {job.decisions.map((d) => (
              <li key={d.trail} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-[var(--text)] break-words">{d.summary}</p>
                  <p className="text-xs text-[var(--text-muted)]">from {d.by} · {relativeTime(d.ts, now)}</p>
                </div>
                <Link href={`/space/${space}/inbox`} className={ACTION_BUTTON}>Answer in Inbox</Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {job.tasks.length > 0 && (
        <section aria-labelledby="job-tasks" className="space-y-2">
          <h2 id="job-tasks" className="font-heading text-base font-semibold text-[var(--text)]">Tasks for people</h2>
          <ul className={`${CARD} divide-y divide-[var(--border)]`}>
            {job.tasks.map((t) => (
              <li key={t.trail} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-[var(--text)] break-words">{t.summary}</p>
                  <p className="text-xs text-[var(--text-muted)] break-all">
                    for {t.to === person ? 'you' : shortName(t.to)} · from {t.by === person ? 'you' : shortName(t.by)}
                    {t.steps > 0 && ` · ${t.stepsDone} of ${t.steps} steps`}
                  </p>
                </div>
                {(operator || t.to === person || t.by === person) && (
                  <Link href={`/space/${space}/tasks/${encodeURIComponent(t.trail)}`} className={ACTION_BUTTON}>Open task</Link>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section id="comments" aria-labelledby="job-comments" className="scroll-mt-16 space-y-2">
        <h2 id="job-comments" className="font-heading text-base font-semibold text-[var(--text)]">Comments</h2>
        {canComment && <CommentForm job={job.id} run={run} onSaved={() => setNotice('Comment added. Agents see it on the job log.')} />}
        {commentsFailed ? (
          <StatePanel variant="error" title="Comments could not be read right now." />
        ) : comments.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">No comments yet.</p>
        ) : (
          <ul className={`${CARD} divide-y divide-[var(--border)]`}>
            {comments.map((c) => (
              <li key={c.trail ?? c.ts} className="space-y-1 px-4 py-3">
                <p className="text-xs text-[var(--text-muted)] break-all">
                  {`human:${c.by}` === person ? 'You' : c.by} · <time title={fullTime.format(c.ts)}>{relativeTime(c.ts, now)}</time>
                </p>
                <p className="whitespace-pre-wrap text-sm text-[var(--text)] break-words">{c.summary}</p>
              </li>
            ))}
          </ul>
        )}
        {moreComments && <p className="text-xs text-[var(--text-muted)]">These are the newest {comments.length} comments. Older ones are in the log below.</p>}
      </section>

      <section aria-labelledby="job-log" className="space-y-2">
        <h2 id="job-log" className="font-heading text-base font-semibold text-[var(--text)]">{older ? 'Older entries' : 'Log'}</h2>
        {log.log.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">No entries here.</p>
        ) : (
          <ul className={`${CARD} divide-y divide-[var(--border)] overflow-hidden`}>
            {log.log.map((e, i) => (
              <EntryRow key={`${e.trail}:${e.ts}:${i}`} timeLabel={relativeTime(e.ts, now)} timeTitle={fullTime.format(e.ts)} kind={e.kind} actor={e.by} summary={e.summary} trail={e.trail} origin={e.origin} unverified={e.unverified} />
            ))}
          </ul>
        )}
        <div className="flex flex-wrap gap-2">
          {older && <Link href={`${href}#job-log`} className={ACTION_BUTTON}>Newest entries</Link>}
          {log.nextCursor && <Link href={`${href}?before=${log.nextCursor}#job-log`} className={ACTION_BUTTON}>Older entries</Link>}
        </div>
      </section>

      {blocked && <BlockedJobDialog dialog={blocked} run={run} onSaved={setNotice} onClose={() => setBlocked(null)} />}
      <InboxUndoToast open={Boolean(notice)} message={notice} status="restored" onUndo={() => {}} onDismiss={() => setNotice('')} />
    </div>
  );
}

function CommentForm({ job, run, onSaved }: { job: string; run: ReturnType<typeof useSpaceAction>; onSaved: () => void }) {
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
    const res = await run('comment', { job, text: clean, request_id: request.current.id });
    setBusy(false);
    if (!res.ok) return setError(res.error);
    request.current = null;
    setText('');
    onSaved();
  };

  return (
    <form onSubmit={submit} className="space-y-2">
      <label htmlFor="job-comment" className="sr-only">Comment</label>
      <textarea
        id="job-comment"
        rows={2}
        maxLength={2000}
        value={text}
        disabled={busy}
        onChange={(e) => setText(e.target.value)}
        placeholder="Add context for the agents on this job"
        className={`w-full rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm text-[var(--text)] placeholder:text-[var(--text-subtle)] ${FOCUS}`}
      />
      {error && <p role="alert" className="text-sm text-[var(--danger)]">{error}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={busy || !text.trim()} className={`min-h-[44px] rounded-[var(--radius-md)] bg-[var(--brand)] px-4 text-sm font-semibold text-[var(--on-brand)] hover:opacity-90 disabled:opacity-50 ${FOCUS}`}>
          {busy ? 'Saving…' : 'Add comment'}
        </button>
        <p className="text-xs text-[var(--text-muted)]">A comment does not approve a decision or close the job.</p>
      </div>
    </form>
  );
}
