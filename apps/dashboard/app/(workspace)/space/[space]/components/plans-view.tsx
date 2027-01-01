'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Search } from 'lucide-react';
import { AgeBucketChips, LiveList, StatTile, StatePanel } from '../../../../../components/ui';
import { PRIORITIES, priorityLabel } from '../../../../../lib/plans-model.mjs';
import type { PlanRow } from '../../../../../lib/server/plans';
import { donePercent } from '../../../../../lib/work-model.mjs';
import { PlanPriority, PriorityBadge, usePlanPriority } from './plan-priority';
import { WorkBar } from './work-bar';

const FOCUS =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]';

export function PlanProgress({ title, done, total }: { title: string; done: number; total: number }) {
  const percent = donePercent(done, total);
  return (
    <div className="lm-done">
      <p><b>{percent}% done</b><span>{done} of {total} {total === 1 ? 'job' : 'jobs'}</span></p>
      <div role="progressbar" aria-label={`${title} progress`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} className="lm-done-track">
        {done > 0 && <i data-stage="done" style={{ width: `${percent}%` }} />}
      </div>
    </div>
  );
}

export function PlansView({ space, plans, canWrite, now }: { space: string; plans: PlanRow[]; canWrite: boolean; now: number }) {
  const priority = usePlanPriority(space);
  const [status, setStatus] = useState('all');
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const shown = plans.filter(
    (p) => (status === 'all' || p.status === status) && (!q || [p.title, p.id, p.next?.title, p.why].join(' ').toLowerCase().includes(q)),
  );
  const top = plans.find((p) => p.status === 'p0');
  const sum = (key: 'blocked' | 'overdue' | 'done' | 'total') => plans.reduce((n, p) => n + p[key], 0);
  const options = [
    { id: 'all', label: 'All', count: plans.length, alwaysEnabled: true },
    ...PRIORITIES.map((p) => ({ ...p, count: plans.filter((x) => x.status === p.id).length })),
  ];

  return (
    <>
      <WorkBar space={space} current="plans" parts={{ done: sum('done'), blocked: sum('blocked'), all: sum('total') }}>
        <AgeBucketChips options={options} value={status} onChange={setStatus} ariaLabel="Filter plans by priority" at={now} />
        <label className="lm-bar-search">
          <Search aria-hidden="true" className="size-4 shrink-0" />
          <span className="sr-only">Search plans</span>
          <input type="search" placeholder="Search plans" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
      </WorkBar>

      <section aria-label="Plan summary" className="lm-stat-grid">
        <StatTile label="Plans" value={plans.filter((p) => !p.general).length} note="in this space" />
        <StatTile label="Top priority" value={top ? `${donePercent(top.done, top.total)}%` : 'None'} note={top ? top.title : 'pick one below'} />
        <StatTile label="Blocked jobs" value={sum('blocked')} note="across all plans" tone="danger" />
        <StatTile label="Overdue jobs" value={sum('overdue')} note="past their due date" tone="warning" />
      </section>

      {shown.length === 0 ? (
        <StatePanel variant="empty" title="No plans match." detail="Clear the search or pick All." />
      ) : (
        <LiveList ids={shown.map((p) => p.id)} at={now} view={`${status}|${q}`} className="lm-soft lm-brief-panel lm-list">
          {shown.map((p) => (
            <li key={p.id} className="lm-item items-center lg:gap-x-8">
              <div className="lm-item-main">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 data-title={`/space/${space}/plans/${encodeURIComponent(p.id)}`} className="lm-item-title min-w-0">
                    <Link prefetch={false} href={`/space/${space}/plans/${encodeURIComponent(p.id)}`} className={`rounded-[var(--radius-sm)] hover:underline ${FOCUS}`}>
                      {p.title}
                    </Link>
                  </h2>
                  {!p.general && <PriorityBadge status={p.status} label={priorityLabel(p.status)} />}
                </div>
                <p className="mt-1 text-[13px] text-[var(--text-muted)] [overflow-wrap:anywhere]">
                  {p.next ? `Next: ${p.next.title}${p.next.date ? `, ${p.next.date}` : ''}` : 'No milestone set'}
                  {p.blocked > 0 && <span className="text-[var(--danger)]"> · {p.blocked} blocked</span>}
                  {p.overdue > 0 && <span className="text-[var(--warning)]"> · {p.overdue} overdue</span>}
                </p>
                {p.status === 'parked' && p.why && <p className="mt-1 text-[13px] text-[var(--text-muted)] [overflow-wrap:anywhere]">Paused: {p.why}</p>}
              </div>
              <div className="w-full sm:w-56"><PlanProgress {...p} /></div>
              {canWrite && (p.general ? <span className="hidden w-[270px] lg:block" /> : <PlanPriority plan={p} priority={priority} />)}
            </li>
          ))}
        </LiveList>
      )}
      <p className="px-2 pb-4 text-[13px] text-[var(--text-muted)]">Every job belongs to one plan. Only one plan can be Top priority.</p>
      {priority.overlays}
    </>
  );
}
