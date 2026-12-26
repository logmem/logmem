'use client';

import { useState } from 'react';
import { AgeBucketChips, CopyId, ROW_BUTTON, StatePanel } from '../../../../../components/ui';
import { relativeTime } from '../../../../../lib/inbox-model.mjs';
import { correctionText } from '../../../../../lib/knowledge-model.mjs';
import type { BoardFact, TruthBoard } from '../../../../../lib/server/knowledge';
import { useCopy } from './use-copy';

const FOCUS =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]';
const STATUS: Record<BoardFact['status'], { label: string; tip: string; tone: string }> = {
  verified: { label: 'Verified', tip: 'Checked at the source in this refresh.', tone: 'success' },
  reported: { label: 'Reported', tip: 'Carried from another agent. Not checked again.', tone: 'info' },
  unknown: { label: 'Unknown', tip: 'The input is missing or the check failed.', tone: 'danger' },
  stale: { label: 'Stale', tip: 'Past its time limit. Not checked again.', tone: 'warning' },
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
    <div className="space-y-3.5">
      {toast}
      <div className="lm-bar">
        <p className="min-w-0 flex-1 basis-60 text-sm text-[var(--text)] [overflow-wrap:anywhere]">
          <strong className="font-semibold">{board.refreshedAt ? `${board.slot ?? 'Refreshed'} · ${relativeTime(board.refreshedAt, now)}` : 'Refresh time not recorded'}</strong>
          <span className="text-[var(--text-muted)]"> · {board.runner ? `written by ${board.runner}` : 'writer not recorded'}</span>
        </p>
        {board.trail && <CopyId id={board.trail} label={`Copy trail ${board.trail}`} />}
        <div className="basis-full"><AgeBucketChips options={options} value={filter} onChange={setFilter} ariaLabel="Filter facts by tag" /></div>
        <nav aria-label="Board sections" className="flex basis-full flex-wrap gap-x-4 px-2">
          {sections.map((s) => (
            <a key={s.id} href={`#truth-${s.id}`} className={`inline-flex min-h-[44px] items-center text-[13px] font-medium text-[var(--link)] hover:underline md:min-h-[32px] ${FOCUS}`}>
              {s.label} ({s.facts.length})
            </a>
          ))}
        </nav>
      </div>
      {board.stale && (
        <p className="rounded-[var(--radius-lg)] bg-[var(--warning-subtle)] px-5 py-4 text-sm text-[var(--text)]">
          <strong className="font-semibold">This board is out of date.</strong> Treat every row as stale. The tags show what its writer recorded.
        </p>
      )}
      {board.summary && <p className="px-2 text-[13px] text-[var(--text-muted)] [overflow-wrap:anywhere]">{board.summary}</p>}

      {sections.map((s) => {
        const shown = s.facts.filter((f) => filter === 'all' || f.status === filter);
        return (
          <section key={s.id} aria-labelledby={`truth-${s.id}`} className="lm-soft lm-brief-panel">
            <h2 id={`truth-${s.id}`} className="scroll-mt-16 font-heading text-[var(--text)]">{s.label}</h2>
            {shown.length === 0 ? (
              <p className="mt-3 text-sm text-[var(--text-muted)]">No facts with this tag.</p>
            ) : (
              <ul className="lm-list mt-3">
                {shown.map((f, i) => (
                  <li key={`${f.claim}:${i}`} className="lm-item">
                    <div className="lm-item-main">
                      <p className="text-[15px] leading-normal text-[var(--text)] [overflow-wrap:anywhere]">
                        <span title={STATUS[f.status].tip} className="lm-due mr-2" data-tone={STATUS[f.status].tone}>
                          {f.label ? `Unknown tag: ${f.label}` : STATUS[f.status].label}
                        </span>
                        {f.claim}
                      </p>
                      <p className="lm-item-meta">
                        {f.seenAt ? `Seen ${relativeTime(f.seenAt, now)}` : 'Time not recorded'}
                        {' · '}
                        {!f.source ? 'Source not recorded' : f.sourceHref ? <a href={f.sourceHref} target="_blank" rel="noopener noreferrer" className={`text-[var(--link)] hover:underline ${FOCUS}`}>{f.source}</a> : `Source: ${f.source}`}
                        {f.verifiedBy ? ` · Verified by ${f.verifiedBy}` : f.status === 'verified' && ' · Checker not recorded'}
                      </p>
                    </div>
                    <button type="button" aria-label={`Copy correction text: ${f.claim}`} onClick={() => copy(correctionText(f, board.trail), 'Correction text copied. Paste it in a note.')} className={ROW_BUTTON}>
                      Copy correction
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
      {missing.length > 0 && <p className="px-2 text-[13px] text-[var(--text-muted)]">Not reported in this refresh: {missing.join(', ')}.</p>}
    </div>
  );
}
