'use client';

// Adapted from 21st.dev components 43819 (flohoeller/decision-inbox),
// 36498 (syeddhasnainn/approval-card), and 23792 (educalvolpz/ai-approval),
// restyled strictly to LogMem semantic var(--*) tokens (zero raw hex).
import * as React from 'react';
import Link from 'next/link';
import { canBatch, pickKey } from '../../lib/decisions-model.mjs';
import { ActionDialog } from './action-dialog';
import { AgentLogo } from './agent-logo';
import { Count } from './count';
import { LiveMotion, useLiveRows } from './live-list';
import { ROW_BUTTON, ROW_MAIN, ROW_QUIET } from './row-button';
import {
  AlertTriangle,
  Check,
  Copy,
  MessageSquare,
} from 'lucide-react';

export interface DecisionTrayItem {
  trail: string;
  /** Version of the action on screen. An answer is only valid for this version. */
  digest?: string;
  summary: string;
  /** Who asks, for the logo. */
  by?: string;
  byLabel: string;
  ageLabel: string;
  whereLabel?: string;
  action?: string;
  touches?: string;
  blockedAgent?: string;
  irreversible: boolean;
  deferred?: boolean;
  /** Who postponed it, when and why. */
  deferredText?: string;
  /** Where to comment on this one. Without it, the link goes to the tray's commentHref. */
  commentHref?: string;
  /** Why this person cannot answer. Shown in place of the buttons. */
  locked?: string | null;
  /** Why Approve is off. The other answers still work. */
  approveProblem?: string | null;
}

export type DecisionVerdict = 'approve' | 'reject' | 'defer';

export interface DecisionApprovalTrayProps {
  items: DecisionTrayItem[];
  /** Without it, the title has no count. */
  totalCount?: number;
  title?: string;
  headingId?: string;
  /** Text beside the count. By default it says how many need input. */
  caption?: string;
  showAll?: boolean;
  /** Without it, the tray shows every item it gets and has no "See all" button. */
  onToggleShowAll?: () => void;
  /** A link to the page with every decision. */
  allHref?: string;
  commentHref: string;
  onCopyAction?: (action: string) => void;
  /** The server time of the items. */
  at?: number;
  /** The filters of the list. */
  view?: string;
  /** The first Approve button is the main button of the view. */
  lead?: boolean;
  /** Saves the answer. Resolves with an error to show, or null when it is saved. */
  onAction: (
    item: DecisionTrayItem,
    verdict: DecisionVerdict,
    note: string,
    confirmed: boolean,
  ) => Promise<string | null>;
  /** Answers the picked decisions with one note. Resolves with the ones that are saved. Without it, there is no batch. */
  onBatch?: (items: DecisionTrayItem[], verdict: 'approve' | 'reject', note: string) => Promise<DecisionTrayItem[]>;
}

const FOCUS =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]';

export function DecisionApprovalTray({
  items,
  totalCount,
  title = 'Decisions',
  headingId = 'inbox-decisions-h',
  caption,
  showAll,
  onToggleShowAll,
  allHref,
  commentHref,
  onCopyAction,
  at = 0,
  view,
  lead = true,
  onAction,
  onBatch,
}: DecisionApprovalTrayProps) {
  const [unfolded, setUnfolded] = React.useState<Set<string>>(new Set());
  const [expandedAction, setExpandedAction] = React.useState<Set<string>>(new Set());
  const [noteMode, setNoteMode] = React.useState<Record<string, '' | 'changes' | 'note'>>({});
  const [notes, setNotes] = React.useState<Record<string, string>>({});
  const [resolved, setResolved] = React.useState<Record<string, { label: string; tone: 'decision' | 'danger' | 'neutral' }>>({});
  const [feedback, setFeedback] = React.useState<Record<string, string>>({});

  const [saving, setSaving] = React.useState<Set<string>>(new Set());
  const [confirming, setConfirming] = React.useState<DecisionTrayItem | null>(null);

  const [picked, setPicked] = React.useState<Set<string>>(new Set());
  // The dialog keeps the items that the person sees in it, also when a refresh changes the list.
  const [batch, setBatch] = React.useState<{ verdict: 'approve' | 'reject'; items: DecisionTrayItem[] } | null>(null);

  // The rows are drawn from the items, so a note that a person types in a row that is gone stays.
  const { rows, active, motion } = useLiveRows(items, (i) => i.trail, { at, view });

  const batchable = onBatch ? active.filter((i) => canBatch(i) && !resolved[i.trail] && !saving.has(i.trail)) : [];
  const showBatch = batchable.length > 1;
  const chosen = batchable.filter((i) => picked.has(pickKey(i)));

  const sendBatch = async (note: string) => {
    if (!batch || !onBatch) return null;
    const saved = await onBatch(batch.items, batch.verdict, note);
    const label = batch.verdict === 'approve' ? { label: 'Approval saved', tone: 'decision' as const } : { label: 'Change request saved', tone: 'danger' as const };
    setResolved((prev) => ({ ...prev, ...Object.fromEntries(saved.map((i) => [i.trail, label])) }));
    setPicked(new Set());
    return null;
  };

  const hasIrreversible = items.some((i) => i.irreversible);

  const toggleAction = (trail: string) =>
    setExpandedAction((prev) => {
      const next = new Set(prev);
      next.has(trail) ? next.delete(trail) : next.add(trail);
      return next;
    });

  const send = async (item: DecisionTrayItem, verdict: DecisionVerdict, confirmed = false) => {
    const { trail } = item;
    if (saving.has(trail)) return null;
    setSaving((prev) => new Set(prev).add(trail));
    setFeedback((prev) => ({ ...prev, [trail]: '' }));
    const problem = await onAction(item, verdict, (notes[trail] || '').trim(), confirmed);
    setSaving((prev) => {
      const next = new Set(prev);
      next.delete(trail);
      return next;
    });
    // The note stays in its box after a failure.
    if (problem) return problem;
    setNoteMode((prev) => ({ ...prev, [trail]: '' }));
    setNotes((prev) => ({ ...prev, [trail]: '' }));
    // A postponed decision stays open, so it keeps its buttons.
    if (verdict !== 'defer') {
      setResolved((prev) => ({
        ...prev,
        [trail]:
          verdict === 'approve'
            ? { label: 'Approval saved', tone: 'decision' }
            : { label: 'Change request saved', tone: 'danger' },
      }));
    }
    return null;
  };

  const handleVerdict = async (item: DecisionTrayItem, verdict: DecisionVerdict) => {
    if (verdict === 'reject' && !(notes[item.trail] || '').trim()) {
      setNoteMode((prev) => ({ ...prev, [item.trail]: 'changes' }));
      setFeedback((prev) => ({ ...prev, [item.trail]: 'Add a short note explaining what should change.' }));
      return;
    }
    if (verdict === 'approve' && item.irreversible) {
      setConfirming(item);
      return;
    }
    const problem = await send(item, verdict);
    if (problem) setFeedback((prev) => ({ ...prev, [item.trail]: problem }));
  };

  return (
    <div className="lm-soft lm-brief-panel">
      <header className="lm-brief-head">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
          <h2 id={headingId} className="font-heading text-[var(--text)]">
            {title} {totalCount === undefined ? null : <b className="font-normal text-[var(--text-muted)]"><Count value={totalCount} at={at} /></b>}
          </h2>
          <span className="hidden text-[13px] text-[var(--text-muted)] sm:inline">
            {caption ?? (hasIrreversible ? 'irreversible first' : '')}
          </span>
        </div>
        <div className="-mr-3.5 flex flex-wrap items-center">
          {onToggleShowAll && totalCount !== undefined && totalCount > 3 && (
            <button type="button" onClick={onToggleShowAll} className={ROW_QUIET}>
              {showAll ? 'Show top 3' : `See all ${totalCount}`}
            </button>
          )}
          {allHref && (
            <Link href={allHref} className={ROW_QUIET}>
              All decisions
            </Link>
          )}
        </div>
      </header>

      {showBatch && (
        <div role="group" aria-label="Answer several decisions" className="flex flex-wrap items-center gap-2 pb-2">
          <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 pr-2 text-[13px] text-[var(--text-muted)] md:min-h-[38px]">
            <input
              type="checkbox"
              checked={chosen.length === batchable.length}
              onChange={(e) => setPicked(e.target.checked ? new Set(batchable.map(pickKey)) : new Set())}
              className="h-4 w-4 accent-[var(--brand)]"
            />
            Select all reversible ({batchable.length})
          </label>
          {chosen.length > 0 && (
            <>
              <button type="button" onClick={() => setBatch({ verdict: 'approve', items: chosen })} className={ROW_BUTTON}>
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                Approve selected ({chosen.length})
              </button>
              <button type="button" onClick={() => setBatch({ verdict: 'reject', items: chosen })} className={ROW_BUTTON}>
                Request changes ({chosen.length})
              </button>
            </>
          )}
        </div>
      )}

      <LiveMotion motion={motion}>
      <div ref={motion.root as React.RefObject<HTMLDivElement | null>}>
        {rows.map((item, idx) => {
          const isFolded = idx >= 2 && !unfolded.has(item.trail);
          const mode = noteMode[item.trail] || '';
          const isActionExpanded = expandedAction.has(item.trail);
          const actionText = (item.action || '').trim();
          const firstLine = actionText.split(/\r?\n/)[0] || '';
          const actionLong = actionText.includes('\n') || actionText.length > 88;
          const settled = resolved[item.trail];
          const busy = saving.has(item.trail);

          return (
            <article
              key={item.trail}
              data-live-row={item.trail}
              data-cockpit-item="true"
              data-irreversible={item.irreversible ? 'true' : 'false'}
              className="lm-item"
            >
              {showBatch && batchable.includes(item) && (
                <label className="lm-item-check">
                  <input
                    type="checkbox"
                    checked={picked.has(pickKey(item))}
                    onChange={(e) => {
                      const { checked } = e.target;
                      setPicked((prev) => {
                        const next = new Set(prev);
                        if (checked) next.add(pickKey(item));
                        else next.delete(pickKey(item));
                        return next;
                      });
                    }}
                    aria-label={`Select decision: ${item.summary}`}
                  />
                </label>
              )}
              <AgentLogo id={item.by ?? item.byLabel} size="lg" />
              <div className="lm-item-main">
                <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1.5">
                  <h3 className="lm-item-title flex-1 basis-56">{item.summary}</h3>
                  <span className="flex shrink-0 flex-wrap items-center gap-1.5">
                    <span className="lm-due" data-tone={item.irreversible ? 'danger' : undefined}>
                      {item.irreversible && <AlertTriangle className="mr-1 h-3 w-3" aria-hidden="true" />}
                      {item.irreversible ? 'Irreversible' : 'Reversible'}
                    </span>
                    {item.deferred && <span className="lm-due" data-tone="warning">Deferred</span>}
                  </span>
                </div>
                <p className="lm-item-meta">{[item.byLabel, item.whereLabel, item.ageLabel].filter(Boolean).join(' · ')}</p>

                {!isFolded && (
                  <div className="space-y-3 pt-3">
                    {item.deferredText && <p className="text-xs text-[var(--text-muted)] break-words">{item.deferredText}</p>}
                    {item.irreversible && (item.touches || item.blockedAgent) && (
                      <div className="space-y-0.5 rounded-[var(--radius-md)] bg-[var(--danger-subtle)] px-3.5 py-2.5 text-[13px] text-[var(--text)]">
                        {item.touches && (
                          <p>
                            <strong className="font-semibold text-[var(--danger)]">What this touches:</strong>{' '}
                            {item.touches}
                          </p>
                        )}
                        {item.blockedAgent && (
                          <p>
                            <strong className="font-semibold text-[var(--danger)]">Blocked agent:</strong>{' '}
                            {item.blockedAgent} (waiting for approval)
                          </p>
                        )}
                      </div>
                    )}
                    {actionText && (
                      <div className="overflow-hidden rounded-[var(--radius-md)] bg-[var(--surface-sunken)]">
                        <div className="flex min-h-[44px] items-center gap-2 py-1 pl-3.5 pr-1.5">
                          <span className="shrink-0 text-xs font-medium text-[var(--text-muted)]">
                            Action
                          </span>
                          <code
                            title={actionText}
                            className={`min-w-0 flex-1 font-mono text-xs text-[var(--text)] ${actionLong ? 'truncate' : '[overflow-wrap:anywhere]'}`}
                          >
                            {firstLine}
                          </code>
                          <div className="flex shrink-0 items-center gap-1">
                            {actionLong && (
                              <button
                                type="button"
                                aria-expanded={isActionExpanded}
                                onClick={() => toggleAction(item.trail)}
                                className={ROW_QUIET}
                              >
                                {isActionExpanded ? 'Hide' : 'Details'}
                              </button>
                            )}
                            {onCopyAction && (
                              <button
                                type="button"
                                onClick={() => onCopyAction(actionText)}
                                aria-label="Copy proposed action"
                                className={ROW_QUIET}
                              >
                                <Copy className="h-3 w-3" aria-hidden="true" />
                                Copy
                              </button>
                            )}
                          </div>
                        </div>
                        {isActionExpanded && (
                          <pre className="max-h-48 overflow-y-auto border-t border-[var(--border)] px-3.5 py-3 font-mono text-xs leading-relaxed text-[var(--text)] whitespace-pre-wrap break-words">
                            {actionText}
                          </pre>
                        )}
                      </div>
                    )}

                    {settled ? (
                      <div
                        role="status"
                        className={`flex items-center gap-2 rounded-[var(--radius-md)] px-3.5 py-2.5 text-[13px] font-medium ${
                          settled.tone === 'decision'
                            ? 'bg-[var(--decision-subtle)] text-[var(--decision)]'
                            : settled.tone === 'danger'
                              ? 'bg-[var(--danger-subtle)] text-[var(--danger)]'
                              : 'bg-[var(--surface-sunken)] text-[var(--text-muted)]'
                        }`}
                      >
                        <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>{settled.label}</span>
                      </div>
                    ) : item.locked ? (
                      <p className="text-xs text-[var(--text-muted)]">{item.locked}</p>
                    ) : (
                      <>
                        {item.approveProblem && (
                          <p className="text-xs text-[var(--text-muted)]">{item.approveProblem}</p>
                        )}
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            data-kb-primary="true"
                            disabled={busy || Boolean(item.approveProblem)}
                            onClick={() => handleVerdict(item, 'approve')}
                            className={lead && idx === 0 ? ROW_MAIN : ROW_BUTTON}
                          >
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            {busy ? 'Saving…' : 'Approve'}
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            aria-expanded={mode === 'changes'}
                            onClick={() => {
                              if ((notes[item.trail] || '').trim()) {
                                handleVerdict(item, 'reject');
                              } else {
                                setNoteMode((prev) => ({ ...prev, [item.trail]: 'changes' }));
                              }
                            }}
                            className={ROW_BUTTON}
                          >
                            Request changes
                          </button>
                          {!item.deferred && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleVerdict(item, 'defer')}
                              className={ROW_BUTTON}
                            >
                              Decide later
                            </button>
                          )}
                          <span className="flex-1" />
                          <button
                            type="button"
                            aria-expanded={Boolean(mode)}
                            onClick={() =>
                              setNoteMode((prev) => ({
                                ...prev,
                                [item.trail]: prev[item.trail] ? '' : 'note',
                              }))
                            }
                            className={ROW_QUIET}
                          >
                            {mode ? 'Hide note' : '+ Note'}
                          </button>
                          <Link
                            data-kb-comment="true"
                            prefetch={false}
                            href={item.commentHref ?? commentHref}
                            className={ROW_QUIET}
                          >
                            <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                            Comment
                          </Link>
                        </div>

                        {feedback[item.trail] && (
                          <p role="status" className="text-xs font-medium text-[var(--danger)]">
                            {feedback[item.trail]}
                          </p>
                        )}

                        {mode && (
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <input
                              type="text"
                              autoFocus
                              maxLength={1000}
                              value={notes[item.trail] || ''}
                              onChange={(e) =>
                                setNotes((prev) => ({ ...prev, [item.trail]: e.target.value }))
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' && mode === 'changes') {
                                  e.preventDefault();
                                  handleVerdict(item, 'reject');
                                } else if (e.key === 'Escape') {
                                  setNoteMode((prev) => ({ ...prev, [item.trail]: '' }));
                                }
                              }}
                              placeholder={
                                mode === 'changes'
                                  ? 'Explain what should change (required)…'
                                  : 'Add an optional note for the agent…'
                              }
                              aria-label="Note for decision"
                              className={`min-h-[44px] min-w-[200px] flex-1 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text)] placeholder:text-[var(--text-subtle)] ${FOCUS}`}
                            />
                            {mode === 'changes' && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleVerdict(item, 'reject')}
                                className={`inline-flex min-h-[44px] items-center rounded-[var(--radius-md)] bg-[var(--danger)] px-3 text-xs font-semibold text-[var(--text-inverse)] hover:opacity-90 ${FOCUS}`}
                              >
                                Send changes
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setNoteMode((prev) => ({ ...prev, [item.trail]: '' }))}
                              className={ROW_BUTTON}
                            >
                              Cancel
                            </button>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>
              {isFolded && (
                <div className="lm-item-actions">
                  <button
                    type="button"
                    aria-label={`Review: ${item.summary}`}
                    onClick={() => setUnfolded((s) => new Set(s).add(item.trail))}
                    className={ROW_BUTTON}
                  >
                    Review
                  </button>
                </div>
              )}
            </article>
          );
        })}
      </div>
      </LiveMotion>

      {batch && (
        <ActionDialog
          title={`${batch.verdict === 'approve' ? 'Approve' : 'Request changes for'} ${batch.items.length} ${batch.items.length === 1 ? 'decision' : 'decisions'}`}
          detail={
            <ul className="max-h-64 space-y-3 overflow-y-auto text-sm text-[var(--text)]">
              {batch.items.map((i) => (
                <li key={i.trail} className="space-y-1">
                  <p className="break-words">{i.summary}</p>
                  <pre className="rounded-[var(--radius-md)] bg-[var(--surface-sunken)] p-3 font-mono text-xs whitespace-pre-wrap break-words">{i.action}</pre>
                </li>
              ))}
            </ul>
          }
          fieldLabel={batch.verdict === 'approve' ? 'Note for the agents (optional)' : 'What should change?'}
          required={batch.verdict === 'reject'}
          maxLength={1000}
          submitLabel={batch.verdict === 'approve' ? `Approve ${batch.items.length}` : `Send ${batch.items.length}`}
          onSubmit={sendBatch}
          onClose={() => setBatch(null)}
        />
      )}

      {confirming && (
        <ActionDialog
          title="This can’t be undone"
          detail={
            <div className="space-y-2 text-sm text-[var(--text-muted)]">
              <p className="break-words">{confirming.summary}</p>
              <pre className="max-h-48 overflow-y-auto rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-sunken)] p-3 font-mono text-xs text-[var(--text)] whitespace-pre-wrap break-words">
                {confirming.action}
              </pre>
            </div>
          }
          fieldLabel="Type approve to confirm"
          confirmWord="approve"
          submitLabel="Approve"
          onSubmit={() => send(confirming, 'approve', true)}
          onClose={() => setConfirming(null)}
        />
      )}
    </div>
  );
}
