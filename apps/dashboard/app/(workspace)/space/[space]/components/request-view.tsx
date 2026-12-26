'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { ActionDialog, AgentLogo, CopyId, InboxUndoToast, PageHeader } from '../../../../../components/ui';
import { relativeTime } from '../../../../../lib/inbox-model.mjs';
import type { Comments } from '../../../../../lib/server/discussion';
import type { RequestDetail } from '../../../../../lib/server/requests';
import { ACTION_BUTTON, MAIN_BUTTON } from './action-button';
import { CommentsSection } from './comments-section';
import { NudgeRequestDialog } from './nudge-request-dialog';
import { useSpaceAction } from './use-space-action';

const FOCUS =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]';
const fullTime = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/New_York' });

export function RequestView({ space, request, comments, person, canWrite, canManage, now }: { space: string; request: RequestDetail; comments: Comments; person: string; canWrite: boolean; canManage: boolean; now: number }) {
  const run = useSpaceAction(space);
  const [dialog, setDialog] = useState<'nudge' | 'resolve' | null>(null);
  const [notice, setNotice] = useState('');
  // The same reply keeps its id, so a second try after a lost answer saves once.
  const sent = useRef<{ text: string; id: string } | null>(null);
  const canNudge = request.open && canWrite && request.toAgent;
  const canResolve = request.open && canManage && request.toAgent;

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 6000);
    return () => clearTimeout(timer);
  }, [notice]);

  const time = (at: number) => <time title={fullTime.format(at)}>{relativeTime(at, now)}</time>;
  const facts: Array<[string, React.ReactNode]> = [
    ['From', request.from],
    ['To', request.to],
    ['About', request.job ? <Link prefetch={false} href={`/space/${space}/work/${encodeURIComponent(request.job)}`} className={`text-[var(--link)] hover:underline ${FOCUS}`}>{request.job}</Link> : request.where],
    ['Opened', request.createdAt > 0 && time(request.createdAt)],
    ['Answer due', request.open && request.deadline > 0 && fullTime.format(request.deadline)],
  ];

  return (
    <div className="lm-narrow space-y-6 font-sans">
      <PageHeader
        back={{ href: `/space/${space}/inbox`, label: 'Back to Inbox' }}
        title={request.summary}
        actions={
          <>
            <span className="lm-due" data-tone={request.tone}>{request.label}</span>
            <CopyId id={request.id} label={`Copy ${request.id}`} />
          </>
        }
      >
        <dl className="flex flex-wrap gap-x-5 gap-y-1.5 text-[13px] text-[var(--text-muted)]">
          {facts.filter(([, value]) => value).map(([name, value]) => (
            <div key={name} className="flex gap-1.5">
              <dt>{name}</dt>
              <dd className="font-medium text-[var(--text)] break-all">{value}</dd>
            </div>
          ))}
        </dl>
      </PageHeader>

      <section aria-labelledby="request-state" className="lm-soft lm-brief-panel space-y-3">
        <h2 id="request-state" className="font-heading text-[var(--text)]">{request.open ? `Waiting for ${request.to}` : request.label}</h2>
        <p className="lm-route"><AgentLogo id={request.from} /><span>{request.from}</span><i aria-hidden="true" /><span className="sr-only">to</span><AgentLogo id={request.toRef} /><span>{request.to}</span></p>
        {!request.open && (request.settledBy || request.settledAt > 0) && (
          <p className="text-sm text-[var(--text-muted)]">
            {request.settledBy && `By ${`human:${request.settledBy}` === person ? 'you' : request.settledBy}`}
            {request.settledAt > 0 && <> · {time(request.settledAt)}</>}
          </p>
        )}
        {!request.open && request.note && <p className="whitespace-pre-wrap text-sm text-[var(--text)] break-words">{request.note}</p>}
        {(canNudge || canResolve) && (
          <div className="flex flex-wrap items-center gap-2">
            {canResolve && <button type="button" onClick={() => setDialog('resolve')} className={MAIN_BUTTON}>Resolve with a reply</button>}
            {canNudge && <button type="button" onClick={() => setDialog('nudge')} className={ACTION_BUTTON}>Nudge {request.to}</button>}
          </div>
        )}
      </section>

      <CommentsSection space={space} comments={comments} person={person} now={now} onNotice={setNotice} />

      {dialog === 'nudge' && <NudgeRequestDialog item={{ id: request.id, to: request.toRef, summary: request.summary }} run={run} onSaved={setNotice} onClose={() => setDialog(null)} />}
      {dialog === 'resolve' && (
        <ActionDialog
          title="Resolve this request"
          detail={<p className="text-sm text-[var(--text-muted)] break-words">This closes the request in place of {request.to}. Your reply goes to {request.to} and to the log. It does not finish the job.</p>}
          fieldLabel="Your reply"
          submitLabel="Resolve"
          required
          maxLength={1000}
          onSubmit={async (reply) => {
            if (sent.current?.text !== reply) sent.current = { text: reply, id: crypto.randomUUID() };
            const res = await run('resolve_request', { id: request.id, reply, expected_owner: request.toRef, request_id: sent.current.id });
            if (!res.ok) return res.error;
            setNotice('Request resolved. Its history stays here.');
            return null;
          }}
          onClose={() => setDialog(null)}
        />
      )}
      <InboxUndoToast open={Boolean(notice)} message={notice} status="restored" onUndo={() => {}} onDismiss={() => setNotice('')} />
    </div>
  );
}
