'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ActivityTimeline, AgentLogo, CopyId, InboxUndoToast, KindChip, PageHeader, ROW_BUTTON } from '../../../../../components/ui';
import { relativeTime, whoLabel } from '../../../../../lib/inbox-model.mjs';
import type { Comments } from '../../../../../lib/server/discussion';
import type { JobDetail } from '../../../../../lib/server/job-detail';
import { CommentsSection } from './comments-section';
import { MAIN_BUTTON } from './action-button';
import { ACTION_BUTTON, BlockedJobButton, BlockedJobDialog, type BlockedDialog } from './job-actions';
import { ReassignDialog, type ReassignTarget } from './reassign-dialog';
import { StageChip } from './stage-chip';
import { useSpaceAction } from './use-space-action';

const FOCUS =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]';
const CARD = 'lm-soft lm-brief-panel';
const fullTime = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/New_York' });

interface Props {
  space: string;
  job: JobDetail;
  comments: Comments;
  older: { log: JobDetail['log']; nextCursor: string | null } | null;
  person: string;
  canWrite: boolean;
  canManage: boolean;
  operator: boolean;
  now: number;
}

export function JobDetailView({ space, job, comments, older, person, canWrite, canManage, operator, now }: Props) {
  const run = useSpaceAction(space);
  const [blocked, setBlocked] = useState<BlockedDialog | null>(null);
  const [moving, setMoving] = useState<ReassignTarget | null>(null);
  const [notice, setNotice] = useState('');
  const log = older ?? { log: job.log, nextCursor: job.nextCursor };
  const href = `/space/${space}/work/${encodeURIComponent(job.id)}`;
  const name = (ref: string) => (ref === person ? 'you' : whoLabel(ref, person)?.replace(/^A /, 'a '));
  const facts: Array<[string, React.ReactNode]> = [
    ['Owner', job.ownerRef ? <span className="inline-flex items-center gap-1.5"><AgentLogo id={job.ownerRef} size="sm" />{whoLabel(job.ownerRef, person)}</span> : 'Unassigned'],
    ['Plan', job.plan && <Link href={`/space/${space}/plans/${encodeURIComponent(job.plan)}`} className={`text-[var(--link)] hover:underline ${FOCUS}`}>{job.plan}</Link>],
    ['Track', job.track],
    ['Due', job.due],
  ];

  return (
    <div className="lm-narrow space-y-3.5 font-sans">
      <PageHeader
        back={{ href: `/space/${space}/work`, label: 'Back to Work' }}
        title={job.title}
        subtitle={job.desc ?? undefined}
        actions={
          <>
            <StageChip stage={job.stage} />
            <CopyId id={`job:${job.id}`} label={`Copy job:${job.id}`} />
          </>
        }
      >
        <dl className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[13px] text-[var(--text-muted)]">
          {facts.filter(([, value]) => value).map(([name, value]) => (
            <div key={name} className="flex items-center gap-1.5">
              <dt>{name}</dt>
              <dd className="font-medium text-[var(--text)] break-all">{value}</dd>
            </div>
          ))}
        </dl>
        <div className="flex flex-wrap gap-2 empty:hidden">
          {canManage && job.stage !== 'done' && (
            <button type="button" onClick={() => setMoving({ type: 'job', id: job.id, title: job.title, owner: job.ownerRef })} className={ACTION_BUTTON}>Reassign</button>
          )}
          {canWrite && job.canWalk && <Link href={`${href}/walkthrough`} className={ACTION_BUTTON}>Write a walkthrough</Link>}
        </div>
        {job.evidence && <p className="text-[13px] text-[var(--text-muted)] break-words">Evidence: {job.evidence}</p>}
      </PageHeader>

      {job.stage === 'blocked' && (
        <section aria-labelledby="job-blocked" className={`${CARD} flex flex-wrap items-center justify-between gap-x-6 gap-y-4`}>
          <div className="min-w-0 flex-1 basis-64">
            <h2 id="job-blocked" className="font-heading text-[var(--danger)]">Blocked</h2>
            <p className="mt-1 text-[15px] text-[var(--text)] break-words">{job.blockedNote || 'No reason given.'}</p>
          </div>
          {canWrite && <BlockedJobButton job={job} onOpen={setBlocked} className={MAIN_BUTTON} />}
        </section>
      )}

      {job.decisions.length > 0 && (
        <section aria-labelledby="job-decisions" className={CARD}>
          <h2 id="job-decisions" className="font-heading text-[var(--text)]">Decisions waiting</h2>
          <ul className="lm-list mt-3">
            {job.decisions.map((d) => (
              <li key={d.trail} className="lm-item items-center">
                <div className="lm-item-main">
                  <p className="lm-item-title">{d.summary}</p>
                  <p className="lm-item-meta">from {d.by} · {relativeTime(d.ts, now)}</p>
                </div>
                <Link href={`/space/${space}/inbox`} className={ROW_BUTTON}>Answer in Inbox</Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {job.tasks.length > 0 && (
        <section aria-labelledby="job-tasks" className={CARD}>
          <h2 id="job-tasks" className="font-heading text-[var(--text)]">Tasks for people</h2>
          <ul className="lm-list mt-3">
            {job.tasks.map((t) => (
              <li key={t.trail} className="lm-item items-center">
                <div className="lm-item-main">
                  <p className="lm-item-title">{t.summary}</p>
                  <p className="lm-item-meta">
                    for {name(t.to)} · from {name(t.by)}
                    {t.steps > 0 && ` · ${t.stepsDone} of ${t.steps} steps`}
                  </p>
                </div>
                <div className="lm-item-actions">
                  {(operator || t.to === person || t.by === person) && (
                    <Link href={`/space/${space}/tasks/${encodeURIComponent(t.trail)}`} className={ROW_BUTTON}>Open task</Link>
                  )}
                  {canManage && (
                    <button type="button" aria-label={`Reassign: ${t.summary}`} onClick={() => setMoving({ type: 'task', id: t.trail, title: t.summary, owner: t.to })} className={ROW_BUTTON}>Reassign</button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {job.next && (
        <section aria-labelledby="job-next" className={CARD}>
          <h2 id="job-next" className="font-heading text-[var(--text)]">Next</h2>
          <p className="mt-1 text-[15px] text-[var(--text)] break-words">{job.next}</p>
        </section>
      )}

      <CommentsSection space={space} comments={comments} person={person} now={now} />

      <section aria-labelledby="job-log" className="space-y-3 pt-3">
        <h2 id="job-log" className="scroll-mt-16 font-heading text-[var(--text)]">{older ? 'Older entries' : 'Log'}</h2>
        {log.log.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">No entries here.</p>
        ) : (
          <ActivityTimeline
            label={`Log of ${job.title}`}
            now={now}
            timeZone="America/New_York"
            headingLevel={3}
            events={log.log.map((e, i) => ({
              id: `${e.trail}:${e.ts}:${i}`,
              at: e.ts || now,
              by: e.byRef,
              actor: whoLabel(e.byRef, person) ?? 'unknown',
              title: e.summary,
              meta: (
                <>
                  <KindChip kind={e.kind} />
                  {e.unverified ? <strong title="LogMem could not verify that a person made this decision." className="font-semibold text-[var(--warning)]">Unverified</strong> : null}
                </>
              ),
              detail: (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  {e.ts ? <span>{fullTime.format(e.ts)} ET</span> : null}
                  {e.trail ? <span className="inline-flex items-center gap-1.5">Trail <CopyId id={e.trail} label="Copy trail" /></span> : null}
                  {e.origin ? <span className="inline-flex items-center gap-1.5">Follows <CopyId id={e.origin} label="Copy origin" /></span> : null}
                </div>
              ),
            }))}
          />
        )}
        <div className="flex flex-wrap gap-2">
          {older && <Link href={`${href}#job-log`} className={ACTION_BUTTON}>Newest entries</Link>}
          {log.nextCursor && <Link href={`${href}?before=${log.nextCursor}#job-log`} className={ACTION_BUTTON}>Older entries</Link>}
        </div>
      </section>

      {blocked && <BlockedJobDialog dialog={blocked} run={run} onSaved={setNotice} onClose={() => setBlocked(null)} />}
      {moving && <ReassignDialog space={space} target={moving} run={run} onSaved={setNotice} onClose={() => setMoving(null)} />}
      <InboxUndoToast open={Boolean(notice)} message={notice} status="restored" onUndo={() => {}} onDismiss={() => setNotice('')} />
    </div>
  );
}
