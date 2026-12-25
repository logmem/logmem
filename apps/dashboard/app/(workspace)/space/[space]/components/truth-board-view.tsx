'use client';

import { useState } from 'react';
import { AgeBucketChips, CopyId, StatePanel } from '../../../../../components/ui';
import { relativeTime } from '../../../../../lib/inbox-model.mjs';
import { correctionText } from '../../../../../lib/knowledge-model.mjs';
import type { BoardFact, TruthBoard } from '../../../../../lib/server/knowledge';
import { ACTION_BUTTON } from './action-button';
import { useCopy } from './use-copy';

const FOCUS =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]';
const STATUS: Record<BoardFact['status'], { label: string; tip: string; tone: string }> = {
  verified: { label: 'Verified', tip: 'Checked at the source in this refresh.', tone: 'bg-[var(--success-subtle)] text-[var(--success)]' },
  reported: { label: 'Reported', tip: 'Carried from another agent. Not checked again.', tone: 'bg-[var(--brand-subtle)] text-[var(--brand)]' },
  unknown: { label: 'Unknown', tip: 'The input is missing or the check failed.', tone: 'bg-[var(--danger-subtle)] text-[var(--danger)]' },
  stale: { label: 'Stale', tip: 'Past its time limit. Not checked again.', tone: 'bg-[var(--warning-subtle)] text-[var(--warning)]' },
};
type Filter = 'all' | BoardFact['status'];

export function TruthBoardView({ board, now }: { board: TruthBoard | null; now: number }) {
  const [filter, setFilter] = useState<Filter>('all');
  const { copy, toast } = useCopy();

  if (!board) return <StatePanel variant="empty" title="No Fleet truth board yet." detail="The board appears after its scheduled agent runs once. Until then, notes in this channel are not checked facts." />;
  if (!board.readable) return <StatePanel variant="empty" title="This board uses a format this page cannot read." detail={`Format: ${board.schema}. The raw entries are below.`} />;

  const sections = board.sections.filter((s) => s.facts.length > 0);
  const missing = board.sections.filter((s) => s.facts.length === 0).map((s) => s.label);
  const facts = sections.flatMap((s) => s.facts);
  const options = [
    { id: 'all' as Filter, label: 'All', count: facts.length, alwaysEnabled: true },
    ...(Object.keys(STATUS) as BoardFact['status'][]).map((id) => ({ id: id as Filter, label: STATUS[id].label, count: facts.filter((f) => f.status === id).length })),
  ];

  return (
    <div className="space-y-4">
      {toast}
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <p className="min-w-0 text-[var(--text)] break-words">
          <strong className="font-semibold">{board.refreshedAt ? `${board.slot ?? 'Refreshed'} · ${relativeTime(board.refreshedAt, now)}` : 'Refresh time not recorded'}</strong>
          <span className="text-[var(--text-muted)]"> · {board.runner ? `written by ${board.runner}` : 'writer not recorded'}</span>
        </p>
        {board.trail && <CopyId id={board.trail} label={`Copy trail ${board.trail}`} />}
      </div>
      {board.stale && (
        <p className="rounded-[var(--radius-md)] border border-[var(--warning)] bg-[var(--warning-subtle)] px-4 py-3 text-sm text-[var(--text)]">
          <strong className="font-semibold">This board is out of date.</strong> Treat every row as stale. The tags show what its writer recorded.
        </p>
      )}
      {board.summary && <p className="text-xs text-[var(--text-muted)] break-words">{board.summary}</p>}

      <AgeBucketChips options={options} value={filter} onChange={setFilter} ariaLabel="Filter facts by tag" />
      <nav aria-label="Board sections" className="flex flex-wrap gap-x-4 gap-y-1">
        {sections.map((s) => (
          <a key={s.id} href={`#truth-${s.id}`} className={`inline-flex min-h-[32px] items-center text-xs font-medium text-[var(--link)] hover:underline ${FOCUS}`}>
            {s.label} ({s.facts.length})
          </a>
        ))}
      </nav>

      {sections.map((s) => {
        const shown = s.facts.filter((f) => filter === 'all' || f.status === filter);
        return (
          <section key={s.id} aria-labelledby={`truth-${s.id}`} className="space-y-2">
            <h2 id={`truth-${s.id}`} className="scroll-mt-16 font-heading text-base font-semibold text-[var(--text)]">{s.label}</h2>
            {shown.length === 0 ? (
              <p className="text-sm text-[var(--text-muted)]">No facts with this tag.</p>
            ) : (
              <ul className="divide-y divide-[var(--border)] rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)]">
                {shown.map((f, i) => (
                  <li key={`${f.claim}:${i}`} className="flex flex-wrap items-start justify-between gap-3 px-4 py-3">
                    <div className="min-w-0 flex-1 basis-56 space-y-1">
                      <p className="text-sm text-[var(--text)] break-words">
                        <span title={STATUS[f.status].tip} className={`mr-2 inline-block rounded-full px-2 py-0.5 text-[11px] font-medium ${STATUS[f.status].tone}`}>
                          {f.label ? `Unknown tag: ${f.label}` : STATUS[f.status].label}
                        </span>
                        {f.claim}
                      </p>
                      <p className="text-xs text-[var(--text-muted)] break-all">
                        {f.seenAt ? `Seen ${relativeTime(f.seenAt, now)}` : 'Time not recorded'}
                        {' · '}
                        {!f.source ? 'Source not recorded' : f.sourceHref ? <a href={f.sourceHref} target="_blank" rel="noopener noreferrer" className={`text-[var(--link)] hover:underline ${FOCUS}`}>{f.source}</a> : `Source: ${f.source}`}
                        {f.verifiedBy ? ` · Verified by ${f.verifiedBy}` : f.status === 'verified' && ' · Checker not recorded'}
                      </p>
                    </div>
                    <button type="button" aria-label={`Copy correction text: ${f.claim}`} onClick={() => copy(correctionText(f, board.trail), 'Correction text copied. Paste it in a note.')} className={ACTION_BUTTON}>
                      Copy correction
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
      {missing.length > 0 && <p className="text-xs text-[var(--text-muted)]">Not reported in this refresh: {missing.join(', ')}.</p>}
    </div>
  );
}
