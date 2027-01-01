'use client';

// New rows wait here while a person reads, types or has a dialog open.
import { useEffect, useRef, useState } from 'react';
import { ArrowUp } from 'lucide-react';
import { useLiveHold } from '../../../../../components/ui/live-list';
import { newLabel } from '../../../../../lib/live-list-model.mjs';
import { MAIN_BUTTON } from './action-button';
import { usePageChange } from './page-change';

/** A screen reader hears the number at most this often. */
const SAY_MS = 10_000;

export function NewItems() {
  const { waiting, showAll } = useLiveHold();
  const opening = Boolean(usePageChange().change?.outline);
  const shown = opening ? 0 : waiting;
  const [said, setSaid] = useState('');
  const saidAt = useRef(0);
  useEffect(() => {
    if (!shown) return setSaid('');
    const timer = setTimeout(() => {
      saidAt.current = Date.now();
      setSaid(`${newLabel(shown)} ${shown === 1 ? 'item' : 'items'}`);
    }, Math.max(0, saidAt.current + SAY_MS - Date.now()));
    return () => clearTimeout(timer);
  }, [shown]);

  return (
    <div className="lm-new-items">
      <p role="status" className="sr-only">{said}</p>
      {shown > 0 ? (
        <button type="button" onClick={showAll} className={`${MAIN_BUTTON} tabular-nums shadow-[var(--shadow-3)]`}>
          <ArrowUp aria-hidden="true" className="size-4" />
          {newLabel(shown)}
        </button>
      ) : null}
    </div>
  );
}
