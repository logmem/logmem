import * as React from "react";

export interface CostBreakdownItem {
  label: string;
  value: number;
}

export interface CostMeterProps {
  label: string;
  used?: number;
  budget?: number;
  unit?: string;
  format?: (value: number) => string;
  showBudget?: boolean;
  breakdown?: CostBreakdownItem[];
}

export function CostMeter({
  label,
  used = 0,
  budget = 100,
  unit,
  format,
  showBudget = true,
  breakdown,
}: CostMeterProps): React.ReactElement {
  const safeBudget = Math.max(1e-6, budget);
  const pct = Math.max(0, Math.min(100, (used / safeBudget) * 100));
  const fmt = (v: number) =>
    format ? format(v) : unit ? `${v.toLocaleString("en-US")} ${unit}` : v.toLocaleString("en-US");

  const tone =
    pct >= 90
      ? "var(--danger)"
      : pct >= 75
        ? "var(--warning)"
        : "var(--brand)";

  return (
    <div className="flex flex-col gap-2 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-4">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-sm font-medium text-[var(--text)]">{label}</span>
        <span className="font-mono text-xs text-[var(--text-muted)] tabular-nums">
          <strong className="text-[var(--text)]">{fmt(used)}</strong>
          {showBudget ? ` / ${fmt(budget)}` : null}
        </span>
      </div>

      <div
        role="progressbar"
        aria-valuenow={used}
        aria-valuemin={0}
        aria-valuemax={budget}
        className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-sunken)]"
      >
        <div
          className="h-full rounded-full transition-[width] duration-300"
          style={{ width: `${pct}%`, background: tone }}
        />
      </div>

      {breakdown && breakdown.length > 0 && (
        <div className="mt-1 flex flex-wrap gap-3 text-xs text-[var(--text-muted)]">
          {breakdown.map((b) => (
            <span key={b.label} className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--brand)]" />
              <span>{b.label}:</span>
              <strong className="font-mono text-[var(--text)]">{fmt(b.value)}</strong>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
