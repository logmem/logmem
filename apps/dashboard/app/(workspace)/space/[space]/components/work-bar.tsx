import Link from 'next/link';
import { donePercent } from '../../../../../lib/work-model.mjs';

const TABS = [
  { id: 'work', label: 'Jobs' },
  { id: 'plans', label: 'Plans' },
] as const;

/** Jobs and Plans are two views of the same work, so they share one bar. */
export function WorkBar({ space, current, parts, end, children }: {
  space: string;
  current: 'work' | 'plans';
  /** Jobs in each stage. Left out when they could not be read. */
  parts?: { done: number; active?: number; blocked: number; all: number };
  /** A control at the right end of the first row. */
  end?: React.ReactNode;
  /** The second row. */
  children?: React.ReactNode;
}) {
  const stages = parts ? ([['done', parts.done], ['active', parts.active ?? 0], ['blocked', parts.blocked]] as const).filter(([, n]) => n > 0) : [];
  const rest = parts ? parts.all - stages.reduce((n, [, count]) => n + count, 0) : 0;
  return (
    <div className="lm-bar">
      <nav aria-label="Work views" className="lm-brief-switch" data-size="lg">
        {TABS.map((t) => (
          <Link key={t.id} href={`/space/${space}/${t.id}`} aria-current={current === t.id ? 'page' : undefined}>{t.label}</Link>
        ))}
      </nav>
      {parts && parts.all > 0 ? (
        <div className="lm-done">
          <p><b>{donePercent(parts.done, parts.all)}% done</b><span>{parts.done} of {parts.all} {parts.all === 1 ? 'job' : 'jobs'}</span></p>
          <div role="img" aria-label={[...stages.map(([stage, n]) => `${n} ${stage}`), rest > 0 ? `${rest} ${parts.active === undefined ? 'other' : 'open'}` : null].filter(Boolean).join(', ')} className="lm-done-track">
            {stages.map(([stage, n]) => <i key={stage} data-stage={stage} style={{ flex: n }} />)}
            {rest > 0 ? <i style={{ flex: rest, background: 'none' }} /> : null}
          </div>
        </div>
      ) : null}
      {end}
      {children ? <div className="flex basis-full flex-wrap items-center gap-2.5">{children}</div> : null}
    </div>
  );
}
