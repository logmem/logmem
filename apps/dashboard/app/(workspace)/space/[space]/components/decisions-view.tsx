'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { DecisionApprovalTray, InboxUndoToast, StatePanel } from '../../../../../components/ui';
import { answeredText, decisionCommentsHref, filterAnswered, toTrayItem } from '../../../../../lib/decisions-model.mjs';
import { relativeTime } from '../../../../../lib/inbox-model.mjs';
import type { AnsweredDecision, DecisionsData } from '../../../../../lib/server/decisions';
import { ACTION_BUTTON } from './action-button';
import { useCopy } from './use-copy';
import { useDecisionAnswer } from './use-decision-answer';

const FOCUS =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]';
const FIRST = 20;
const TONE: Record<string, string> = {
  success: 'bg-[var(--success-subtle)] text-[var(--success)]',
  danger: 'bg-[var(--danger-subtle)] text-[var(--danger)]',
  neutral: 'bg-[var(--surface-sunken)] text-[var(--text-muted)]',
};

export function DecisionsView({ space, open, later, answered, person, canApprove, now }: DecisionsData & { space: string }) {
  const [notice, setNotice] = useState('');
  const answer = useDecisionAnswer(space, setNotice);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 6000);
    return () => clearTimeout(timer);
  }, [notice]);

  const tray = (id: string, title: string, caption: string, list: DecisionsData['open']) => (
    <DecisionApprovalTray
      headingId={id}
      title={title}
      caption={caption}
      items={list.map((d) => toTrayItem(d, { space, person, canApprove, now }))}
      totalCount={list.length}
      commentHref={`/space/${space}/activity`}
      onAction={answer}
    />
  );

  return (
    <div className="space-y-6">
      <section aria-labelledby={open.length ? 'decisions-open' : undefined} aria-label={open.length ? undefined : 'Open'}>
        {open.length ? tray('decisions-open', 'Open', 'irreversible first, then oldest', open) : <StatePanel variant="empty" title="No open decisions." detail="New questions from agents appear here." />}
      </section>

      {later.length > 0 && <section aria-labelledby="decisions-later">{tray('decisions-later', 'Postponed', 'still open, with their original age', later)}</section>}

      <AnsweredSection space={space} answered={answered} now={now} />

      <InboxUndoToast open={Boolean(notice)} message={notice} status="restored" onUndo={() => {}} onDismiss={() => setNotice('')} />
    </div>
  );
}

function AnsweredSection({ space, answered, now }: { space: string; answered: AnsweredDecision[]; now: number }) {
  const [showAll, setShowAll] = useState(false);
  const [query, setQuery] = useState('');
  const [agent, setAgent] = useState('');
  const { copy, toast } = useCopy();
  const agents = [...new Set(answered.map((d) => d.askedBy))].sort();
  const shown: AnsweredDecision[] = filterAnswered(answered, { query, agent });
  const field = `min-h-[44px] rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--text)] placeholder:text-[var(--text-subtle)] ${FOCUS}`;

  return (
    <section aria-labelledby="decisions-answered" className="space-y-2">
      {toast}
      <h2 id="decisions-answered" className="scroll-mt-16 font-heading text-base font-semibold text-[var(--text)]">
        Answered <span className="font-mono text-xs font-normal tabular-nums text-[var(--text-muted)]">{answered.length}</span>
      </h2>
      {answered.length === 0 ? (
        <p className="text-sm text-[var(--text-muted)]">No answered decisions in the recent log.</p>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <input type="search" aria-label="Search answered decisions" placeholder="Search answered decisions" value={query} onChange={(e) => setQuery(e.target.value)} className={`${field} w-full sm:w-64`} />
            <select aria-label="Asked by" value={agent} onChange={(e) => setAgent(e.target.value)} className={field}>
              <option value="">All agents</option>
              {/* The chosen agent stays in the list, also when a refresh drops its last answer. */}
              {[...new Set([...agents, ...(agent ? [agent] : [])])].map((a) => (
                <option key={a}>{a}</option>
              ))}
            </select>
            <button type="button" disabled={shown.length === 0} onClick={() => copy(answeredText(shown, space), `${shown.length} ${shown.length === 1 ? 'decision' : 'decisions'} copied.`)} className={ACTION_BUTTON}>
              Copy list
            </button>
          </div>
          {shown.length === 0 ? (
            <StatePanel variant="empty" title="No answered decisions match." detail="Clear the search or pick All agents." />
          ) : (
            <ul className="divide-y divide-[var(--border)] rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)]">
              {shown.slice(0, showAll ? undefined : FIRST).map((d) => (
                <AnsweredRow key={d.trail} d={d} now={now} commentsHref={decisionCommentsHref(space, d.trail)} />
              ))}
            </ul>
          )}
          {shown.length > FIRST && (
            <button type="button" aria-expanded={showAll} onClick={() => setShowAll((v) => !v)} className={`min-h-[44px] text-sm font-medium text-[var(--link)] hover:underline ${FOCUS}`}>
              {showAll ? `Show the newest ${FIRST}` : `Show all ${shown.length}`}
            </button>
          )}
          <p className="text-xs text-[var(--text-muted)]">This list covers recent log entries. An older answer stays on its job log.</p>
        </>
      )}
    </section>
  );
}

export function AnsweredRow({ d, now, commentsHref }: { d: AnsweredDecision; now: number; commentsHref?: string }) {
  return (
    <li className="space-y-1 px-4 py-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className="min-w-0 flex-1 basis-56 text-sm font-medium text-[var(--text)] break-words">{d.summary}</h3>
        <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${TONE[d.verdict.tone]}`}>{d.verdict.label}</span>
      </div>
      <p className="text-xs text-[var(--text-muted)] break-words">
        Asked by {d.askedBy}
        {d.answeredBy && ` · Answered by ${d.answeredBy}`}
        {d.at > 0 && ` · ${relativeTime(d.at, now)}`}
        {d.where && (
          <>
            {' · '}
            {d.href ? <Link prefetch={false} href={d.href} className={`text-[var(--link)] hover:underline ${FOCUS}`}>{d.where}</Link> : d.where}
          </>
        )}
        {commentsHref && (
          <>
            {' · '}
            <Link prefetch={false} href={commentsHref} aria-label={`Comments: ${d.summary}`} className={`text-[var(--link)] hover:underline ${FOCUS}`}>Comments</Link>
          </>
        )}
      </p>
      {d.note && <p className="text-sm text-[var(--text)] break-words">“{d.note}”</p>}
      {d.action && (
        <details className="text-xs text-[var(--text-muted)]">
          <summary className={`inline-flex min-h-[32px] cursor-pointer items-center font-medium ${FOCUS}`}>Action in the question</summary>
          <pre className="mt-1 max-h-48 overflow-y-auto rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-sunken)] p-3 font-mono text-xs text-[var(--text)] whitespace-pre-wrap break-words">{d.action}</pre>
        </details>
      )}
    </li>
  );
}
