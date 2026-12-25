'use client';

import Link from 'next/link';
import { useState } from 'react';
import { AgeBucketChips, StatTile, StatePanel } from '../../../../../components/ui';
import { PRIORITIES, priorityLabel } from '../../../../../lib/plans-model.mjs';
import type { PlanRow } from '../../../../../lib/server/plans';
import { PlanPriority, PriorityBadge, usePlanPriority } from './plan-priority';

const FOCUS =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]';

export function PlanProgress({ title, done, total, percent }: { title: string; done: number; total: number; percent: number }) {
  return (
    <div className="space-y-1">
      <p className="flex justify-between gap-3 text-xs text-[var(--text-muted)]">
        <span>{done} of {total} jobs done</span>
        <span className="font-mono tabular-nums">{percent}%</span>
      </p>
      <div role="progressbar" aria-label={`${title} progress`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} className="h-1.5 overflow-hidden rounded-full bg-[var(--surface-sunken)]">
        <div className="h-full rounded-full bg-[var(--brand)]" style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}

export function PlansView({ space, plans, canWrite }: { space: string; plans: PlanRow[]; canWrite: boolean }) {
  const priority = usePlanPriority(space);
  const [status, setStatus] = useState('all');
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const shown = plans.filter(
    (p) => (status === 'all' || p.status === status) && (!q || [p.title, p.id, p.next?.title, p.why].join(' ').toLowerCase().includes(q)),
  );
  const top = plans.find((p) => p.status === 'p0');
  const sum = (key: 'blocked' | 'overdue') => plans.reduce((n, p) => n + p[key], 0);
  const options = [
    { id: 'all', label: 'All', count: plans.length, alwaysEnabled: true },
    ...PRIORITIES.map((p) => ({ ...p, count: plans.filter((x) => x.status === p.id).length })),
  ];

  return (
    <div className="space-y-4">
      {priority.overlays}
      <section aria-label="Plan summary" className="lm-stat-grid">
        <StatTile label="Plans" value={plans.filter((p) => !p.general).length} note="in this space" />
        <StatTile label="Top priority" value={top ? `${top.percent}%` : 'None'} note={top ? top.title : 'pick one below'} />
        <StatTile label="Blocked jobs" value={sum('blocked')} note="across all plans" tone="danger" />
        <StatTile label="Overdue jobs" value={sum('overdue')} note="past their due date" tone="warning" />
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <AgeBucketChips options={options} value={status} onChange={setStatus} ariaLabel="Filter plans by priority" />
        <input
          type="search"
          aria-label="Search plans"
          placeholder="Search plans"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className={`min-h-[44px] w-full rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--text)] placeholder:text-[var(--text-subtle)] sm:w-64 ${FOCUS}`}
        />
      </div>

      {shown.length === 0 ? (
        <StatePanel variant="empty" title="No plans match." detail="Clear the search or pick All." />
      ) : (
        <ul className="divide-y divide-[var(--border)] rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)]">
          {shown.map((p) => (
            <li key={p.id} className="grid gap-3 px-4 py-3 lg:grid-cols-[minmax(0,1fr)_14rem_auto] lg:items-center lg:gap-6">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="min-w-0 text-sm font-semibold text-[var(--text)] break-words">
                    <Link prefetch={false} href={`/space/${space}/plans/${encodeURIComponent(p.id)}`} className={`hover:text-[var(--link)] hover:underline ${FOCUS}`}>
                      {p.title}
                    </Link>
                  </h2>
                  {!p.general && <PriorityBadge status={p.status} label={priorityLabel(p.status)} />}
                </div>
                <p className="text-xs text-[var(--text-muted)] break-words">
                  {p.next ? `Next: ${p.next.title}${p.next.date ? `, ${p.next.date}` : ''}` : 'No milestone set'}
                  {p.blocked > 0 && <span className="text-[var(--danger)]"> · {p.blocked} blocked</span>}
                  {p.overdue > 0 && <span className="text-[var(--warning)]"> · {p.overdue} overdue</span>}
                </p>
                {p.status === 'parked' && p.why && <p className="text-xs text-[var(--text-muted)] break-words">Paused: {p.why}</p>}
              </div>
              <PlanProgress {...p} />
              {canWrite && !p.general ? <div><PlanPriority plan={p} priority={priority} /></div> : <span />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
