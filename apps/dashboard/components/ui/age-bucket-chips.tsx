'use client';

import { Count } from './count';

export interface BucketOption<T extends string = string> {
  id: T;
  label: string;
  count: number;
  alwaysEnabled?: boolean;
}

export function AgeBucketChips<T extends string = string>({
  options,
  value,
  onChange,
  ariaLabel = 'Filter items',
  at,
}: {
  options: Array<BucketOption<T>>;
  value: T;
  onChange: (next: T) => void;
  ariaLabel?: string;
  /** The server time of the counts. They tick only when this changes, and not for a filter. */
  at?: number;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={ariaLabel}>
      {options.map((opt) => {
        const active = value === opt.id;
        const disabled = !active && !opt.alwaysEnabled && opt.count === 0;
        return (
          <button
            key={opt.id}
            type="button"
            disabled={disabled}
            aria-pressed={active}
            onClick={() => onChange(opt.id)}
            className="lm-choice"
          >
            <span>{opt.label}</span>
            <span className="font-normal"><Count value={opt.count} at={at} /></span>
          </button>
        );
      })}
    </div>
  );
}
