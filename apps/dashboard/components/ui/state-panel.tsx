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
