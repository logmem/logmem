'use client';

import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { KindChip, PageHeader, StatTile } from '../../../../../components/ui';
import { dayText, priorityLabel } from '../../../../../lib/plans-model.mjs';
import type { Comments } from '../../../../../lib/server/discussion';
import type { PlanDetail, PlanJob } from '../../../../../lib/server/plans';
import { CommentsSection } from './comments-section';
import { PlanPriority, PriorityBadge, usePlanPriority } from './plan-priority';
import { PlanProgress } from './plans-view';

const FOCUS =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]';
const CARD = 'rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)]';
const STAGE_KIND: Record<string, string> = { active: 'progress', blocked: 'stuck', open: 'assigned', done: 'done' };
const MILESTONE: Record<string, { label: string; tone: string }> = {
  done: { label: 'Done', tone: 'text-[var(--success)]' },
  on_track: { label: 'On track', tone: 'text-[var(--text-muted)]' },
  at_risk: { label: 'At risk', tone: 'text-[var(--warning)]' },
  overdue: { label: 'Overdue', tone: 'text-[var(--danger)]' },
};

export function PlanDetailView({ space, plan, comments, canWrite, person, now }: { space: string; plan: PlanDetail; comments: Comments; canWrite: boolean; person: string; now: number }) {
  const priority = usePlanPriority(space);
  const reached = plan.milestones.filter((m) => m.status === 'done').length;
  return (
    <div className="space-y-6 font-sans">
      {priority.overlays}
      <div className="space-y-2">
        <Link href={`/space/${space}/plans`} className={`inline-flex min-h-[32px] items-center gap-1.5 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--link)] ${FOCUS}`}>
          <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />
          Back to Plans
        </Link>
        <PageHeader
          title={plan.title}
          subtitle={plan.desc ?? undefined}
          actions={plan.general ? undefined : canWrite ? <PlanPriority plan={plan} priority={priority} /> : <PriorityBadge status={plan.status} label={priorityLabel(plan.status)} />}
        />
        {plan.status === 'parked' && plan.why && <p className="text-sm text-[var(--text-muted)] break-words">Paused: {plan.why}</p>}
      </div>

      <section aria-label="Plan summary" className="space-y-3">
        <div className="lm-stat-grid">
          <StatTile label="Progress" value={`${plan.percent}%`} note={`${plan.done} of ${plan.total} jobs done`} />
          <StatTile label="Milestones" value={plan.milestones.length} note={`${reached} reached`} />
          <StatTile label="Blocked" value={plan.blocked} note="jobs" tone="danger" />
          <StatTile label="Overdue" value={plan.overdue} note="past their due date" tone="warning" />
        </div>
        <PlanProgress {...plan} />
      </section>

      <section aria-labelledby="plan-milestones" className="space-y-2">
        <h2 id="plan-milestones" className="font-heading text-base font-semibold text-[var(--text)]">Milestones</h2>
        {plan.milestones.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">No milestones yet. Agents add one with logmem_assign and details.milestone set to true.</p>
        ) : (
          <ol className="space-y-3">
            {plan.milestones.map((m) => (
              <li key={m.id} className={CARD}>
                <div className="space-y-1 border-b border-[var(--border)] px-4 py-3">
                  <h3 className="text-sm font-semibold text-[var(--text)] break-words">{m.title}</h3>
                  <p className="flex flex-wrap gap-x-3 text-xs text-[var(--text-muted)]">
                    <span className={`font-medium ${MILESTONE[m.status].tone}`}>{MILESTONE[m.status].label}</span>
                    <span>{m.date ?? 'No date'}{m.status !== 'done' && m.days != null && ` (${dayText(m.days)})`}</span>
                    {m.jobs.length > 0 && <span>{m.done} of {m.jobs.length} jobs done</span>}
                  </p>
                  {m.criteria && <p className="text-xs text-[var(--text-muted)] break-words">Done when: {m.criteria}</p>}
                </div>
                <JobList space={space} jobs={m.jobs} empty="No jobs count toward this milestone yet." />
              </li>
            ))}
          </ol>
        )}
      </section>

      <section aria-labelledby="plan-loose" className="space-y-2">
        <h2 id="plan-loose" className="font-heading text-base font-semibold text-[var(--text)]">{plan.milestones.length ? 'Jobs in no milestone' : 'Jobs'}</h2>
        <div className={CARD}>
          <JobList space={space} jobs={plan.loose} empty={plan.total ? 'Every job counts toward a milestone.' : 'No jobs in this plan yet.'} />
        </div>
      </section>

      <CommentsSection space={space} comments={comments} person={person} now={now} missingText="This plan has no record of its own to hold comments. Comment on one of its jobs." />
    </div>
  );
}

function JobList({ space, jobs, empty }: { space: string; jobs: PlanJob[]; empty: string }) {
  if (jobs.length === 0) return <p className="px-4 py-3 text-sm text-[var(--text-muted)]">{empty}</p>;
  return (
    <ul className="divide-y divide-[var(--border)]">
      {jobs.map((j) => (
        <li key={j.id} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1.5 px-4 py-2.5">
          <div className="min-w-0 flex-1 basis-56">
            <Link prefetch={false} href={`/space/${space}/work/${encodeURIComponent(j.id)}`} className={`text-sm font-medium text-[var(--text)] break-words hover:text-[var(--link)] hover:underline ${FOCUS}`}>
              {j.title}
            </Link>
            <p className="text-xs text-[var(--text-muted)] break-words">
              {j.owner || 'No owner'}
              {j.waits && ` · ${j.waits}`}
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs">
            {j.due && j.stage !== 'done' && <span className={j.overdue ? 'font-medium text-[var(--danger)]' : 'text-[var(--text-muted)]'}>{j.overdue ? 'overdue' : 'due'} {j.due}</span>}
            <KindChip kind={STAGE_KIND[j.stage] || j.stage} />
          </div>
        </li>
      ))}
    </ul>
  );
}
