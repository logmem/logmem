'use client';

// Asks the agent of one open request for an answer. The Inbox and the request page share it.
import { useRef } from 'react';
import { ActionDialog } from '../../../../../components/ui';
import { shortName } from '../../../../../lib/inbox-model.mjs';
import type { RunSpaceAction } from './use-space-action';

export function NudgeRequestDialog({ item, run, onSaved, onClose }: { item: { id: string; to: string; summary: string }; run: RunSpaceAction; onSaved: (message: string) => void; onClose: () => void }) {
  // One id for one opening, so a second try after a lost answer nudges once.
  const requestId = useRef<string | null>(null);
  return (
    <ActionDialog
      title={`Nudge ${shortName(item.to)}`}
      detail={<p className="text-sm text-[var(--text-muted)] break-words">{item.summary}</p>}
      fieldLabel="Note to the agent (optional)"
      submitLabel="Send nudge"
      onSubmit={async (note) => {
        requestId.current ??= crypto.randomUUID();
        const res = await run('nudge', { item: item.id, request_id: requestId.current, ...(note ? { note } : {}) });
        if (!res.ok) return res.error;
        onSaved(res.data.settled ? 'This handoff already has an answer. No nudge was sent.' : `Nudged ${shortName(res.data.to || item.to)}.`);
        return null;
      }}
      onClose={onClose}
    />
  );
}
