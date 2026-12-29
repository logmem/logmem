'use client';

import { ACTION_BUTTON } from './action-button';
import type { BatchFailure } from './use-decision-answer';

/** The decisions of a batch that are not saved, each with its reason. It stays until the person closes it. */
export function BatchFailures({ failed, onClose }: { failed: BatchFailure[]; onClose: () => void }) {
  if (failed.length === 0) return null;
  return (
    <div role="alert" className="lm-soft lm-brief-panel">
      <div className="lm-brief-head">
        <h2 className="font-heading text-[var(--danger)]">
          {failed.length === 1 ? '1 decision is not saved' : `${failed.length} decisions are not saved`}
        </h2>
        <button type="button" onClick={onClose} className={ACTION_BUTTON}>Close</button>
      </div>
      <ul className="space-y-2 text-sm">
        {failed.map(({ item, error }) => (
          <li key={item.trail} className="break-words text-[var(--text-muted)]">
            <strong className="font-medium text-[var(--text)]">{item.summary}</strong> {error}
          </li>
        ))}
      </ul>
    </div>
  );
}
