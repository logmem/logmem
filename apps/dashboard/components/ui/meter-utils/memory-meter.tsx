import * as React from "react";

export interface MemorySegment {
  label: string;
  value: number;
}

export interface MemoryMeterProps {
  label: string;
  total?: number;
  segments?: MemorySegment[];
}

const SEGMENT_COLORS = [
  "var(--viz-1, #0E6863)",
  "var(--viz-2, #2453D6)",
  "var(--viz-3, #A86B12)",
  "var(--viz-4, #8248B8)",
];

export function MemoryMeter({
  label,
  total = 100,
  segments = [],
}: MemoryMeterProps): React.ReactElement {
  const used = segments.reduce((sum, s) => sum + s.value, 0);
  const safeTotal = Math.max(1e-6, total, used);
  const free = Math.max(0, safeTotal - used);

  return (
    <div className="flex flex-col gap-2.5 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-4">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-sm font-medium text-[var(--text)]">{label}</span>
        <span className="font-mono text-xs text-[var(--text-muted)] tabular-nums">
          <strong className="text-[var(--text)]">{used.toLocaleString("en-US")}</strong> /{" "}
          {safeTotal.toLocaleString("en-US")}
        </span>
      </div>

      <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[var(--surface-sunken)]">
        {segments.map((s, idx) => (
          <div
            key={s.label}
            title={`${s.label}: ${s.value.toLocaleString("en-US")}`}
            style={{
              width: `${(s.value / safeTotal) * 100}%`,
              background: SEGMENT_COLORS[idx % SEGMENT_COLORS.length],
            }}
          />
        ))}
      </div>

      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--text-muted)]">
        {segments.map((s, idx) => (
          <span key={s.label} className="inline-flex items-center gap-1.5">
            <span
              className="h-2 w-2 rounded-full"
              style={{ background: SEGMENT_COLORS[idx % SEGMENT_COLORS.length] }}
            />
            <span>{s.label}:</span>
            <strong className="font-mono text-[var(--text)]">
              {s.value.toLocaleString("en-US")}
            </strong>
          </span>
        ))}
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-[var(--border-strong)]" />
          <span>Room left:</span>
          <strong className="font-mono text-[var(--text)]">
            {free.toLocaleString("en-US")}
          </strong>
        </span>
      </div>
    </div>
  );
}
