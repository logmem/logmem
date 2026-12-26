'use client';

// Saves one answer to a decision. The Inbox and the Decisions page both use it.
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
