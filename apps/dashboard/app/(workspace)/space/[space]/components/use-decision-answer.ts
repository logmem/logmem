'use client';

// Saves one answer to a decision. The Inbox and the Decisions page both use it.
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { answerMany } from '../../../../../lib/decisions-model.mjs';
import { receiptKey } from '../../../../../lib/brief-model.mjs';
import type { DecisionTrayItem, DecisionVerdict } from '../../../../../components/ui/decision-approval-card';
import { useSpaceAction } from './use-space-action';

const SAVED: Record<DecisionVerdict, string> = {
  approve: 'Approval saved. The agent sees it in its next Brief.',
  reject: 'Change request saved. The agent sees your note.',
  defer: 'Postponed. The decision stays open.',
};

/** Resolves with an error to show, or null when the answer is saved. */
export function useDecisionAnswer(space: string, onSaved: (message: string) => void) {
  const run = useSpaceAction(space);
  return async (item: DecisionTrayItem, verdict: DecisionVerdict, note: string, confirmed: boolean): Promise<string | null> => {
    // The digest comes from the item the person read. If the action changed since, the server refuses.
    const res = await run('decide', {
      trail: item.trail,
      verdict,
      expected_hash: item.digest,
      ...(note ? { note } : {}),
      ...(confirmed ? { confirm: 'approve' } : {}),
    });
    if (!res.ok) return res.error;
    try {
      // The Brief confirms it once more, in this tab only.
      sessionStorage.setItem(receiptKey(space), JSON.stringify({ trail: item.trail, verdict, summary: item.summary }));
    } catch {
      // Storage is off. This page still says that the answer is saved.
    }
    onSaved(SAVED[verdict]);
    return null;
  };
}

export interface BatchFailure {
  item: DecisionTrayItem;
  error: string;
}

/** Answers several decisions with one note. `failed` names each one that is not saved. */
export function useDecisionBatch(space: string, onSaved: (message: string) => void) {
  const run = useSpaceAction(space);
  const router = useRouter();
  const [failed, setFailed] = useState<BatchFailure[]>([]);
  const answer = async (items: DecisionTrayItem[], verdict: 'approve' | 'reject', note: string): Promise<DecisionTrayItem[]> => {
    setFailed([]);
    const out = await answerMany(items, verdict, note, (fields: Record<string, unknown>) => run('decide', fields, { refresh: false }));
    router.refresh();
    setFailed(out.failed);
    if (out.saved.length) onSaved(`${verdict === 'approve' ? 'Approved' : 'Changes requested for'} ${out.saved.length} of ${items.length} decisions.`);
    return out.saved;
  };
  return { answer, failed, clear: () => setFailed([]) };
}
