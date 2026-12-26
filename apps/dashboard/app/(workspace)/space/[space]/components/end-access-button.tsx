'use client';

// Revoke a key or disconnect an app: one button, one question, then the list refreshes.
import { useEffect, useState } from 'react';
import { ActionDialog } from '../../../../../components/ui';
import { ACTION_BUTTON } from './action-button';
import { useSpaceAction } from './use-space-action';

export function EndAccessButton({ space, op, fields, label, name, question, focusId }: {
  space: string;
  op: 'revoke_key' | 'disconnect_app';
  fields: Record<string, string>;
  label: string;
  /** What the button acts on, for a screen reader. */
  name: string;
  question: string;
  /** The heading that takes the focus when this row goes away. */
  focusId: string;
}) {
  const run = useSpaceAction(space);
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (done && !open) document.getElementById(focusId)?.focus();
  }, [done, open, focusId]);

  return (
    <>
      <button type="button" disabled={done} aria-label={`${label} ${name}`} onClick={() => setOpen(true)} className={`${ACTION_BUTTON} min-h-[44px] shrink-0`}>
        {done ? 'Done' : label}
      </button>
      {open && (
        <ActionDialog
          title={`${label} ${name}?`}
          detail={<p className="text-sm text-[var(--text-muted)]">{question}</p>}
          submitLabel={label}
          onSubmit={async () => {
            const result = await run(op, { ...fields, request_id: crypto.randomUUID() });
            if (!result.ok) return result.error;
            setDone(true);
            return null;
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
