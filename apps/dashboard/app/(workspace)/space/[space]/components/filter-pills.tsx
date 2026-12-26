'use client';

/** One row of filters with a count on each. */
export function FilterPills<T extends string>({ label, options, value, onChange }: { label: string; options: ReadonlyArray<readonly [T, string, number]>; value: T; onChange: (next: T) => void }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map(([id, name, count]) => (
        <button
          key={id}
          type="button"
          aria-pressed={value === id}
          onClick={() => onChange(id)}
          className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-3 text-xs font-medium sm:min-h-[34px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)] ${
            value === id ? 'border-[var(--brand)] bg-[var(--brand-subtle)] text-[var(--brand)]' : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:border-[var(--border-strong)]'
          }`}
        >
          {name} <span className="font-mono tabular-nums">{count}</span>
        </button>
      ))}
    </div>
  );
}
