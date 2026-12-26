import type { ReactNode } from 'react';

export function StatePanel({
  variant,
  title,
  detail,
  action,
}: {
  variant: 'error' | 'empty';
  title: string;
  detail?: string;
  action?: ReactNode;
}) {
  const isError = variant === 'error';
  return (
    <div
      role={isError ? 'alert' : 'status'}
      className={`p-5 text-sm md:px-6 ${isError ? 'lm-overlap rounded-[var(--radius-lg)] bg-[var(--danger-subtle)] text-[var(--danger)]' : 'lm-soft text-[var(--text-muted)]'}`}
    >
      <p className={`font-semibold ${isError ? 'text-[var(--danger)]' : 'text-[var(--text)]'}`}>
        {title}
      </p>
      {detail ? <p className="mt-1">{detail}</p> : null}
      {action ? <div className="mt-3">{action}</div> : null}
    </div>
  );
}

export function PageSkeleton({ rows = 5, tall = false }: { rows?: number; tall?: boolean }) {
  return (
    <div className="space-y-6 font-sans" aria-busy="true" aria-label="Loading">
      {/* The band keeps the size of a real page, so nothing jumps when the page arrives. */}
      <div className="lm-band" data-kind={tall ? 'hero' : undefined}>
        {tall ? <div className="lm-band-top"><div className="lm-skeleton h-[18px] w-32" /></div> : null}
        <div className="lm-band-main">
          <div className={`lm-skeleton ${tall ? 'h-[44px] w-full max-w-lg md:h-[72px]' : 'h-[42px] w-44 md:h-[54px]'}`} />
          <div className="lm-skeleton mt-2.5 h-[23px] w-full max-w-sm" />
        </div>
        {tall ? <div className="lm-band-aside"><div className="lm-skeleton h-[190px]" /></div> : null}
        {tall ? <div className="lm-line"><div className="lm-skeleton h-[300px] md:h-[150px]" /></div> : null}
      </div>
      <div className="lm-stat-grid">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="lm-stat-tile"
          >
            <div className="lm-skeleton h-[18px] w-16" />
            <div className="lm-skeleton h-[40px] w-12" />
          </div>
        ))}
      </div>
      <div className="lm-soft divide-y divide-[var(--border)]">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="flex items-center gap-3 p-4">
            <div className="lm-skeleton h-4 w-16 shrink-0" />
            <div className="lm-skeleton h-4 flex-1" />
            <div className="lm-skeleton h-4 w-20 shrink-0" />
          </div>
        ))}
      </div>
    </div>
  );
}
