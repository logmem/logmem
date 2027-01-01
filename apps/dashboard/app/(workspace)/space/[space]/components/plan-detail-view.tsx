'use client';

import Link from 'next/link';
import { AgentLogo, LiveList, PageHeader, StatTile } from '../../../../../components/ui';
import { dayText, priorityLabel } from '../../../../../lib/plans-model.mjs';
import { donePercent } from '../../../../../lib/work-model.mjs';
import { whoLabel } from '../../../../../lib/inbox-model.mjs';
import type { Comments } from '../../../../../lib/server/discussion';
import type { PlanDetail, PlanJob } from '../../../../../lib/server/plans';
import { CommentsSection } from './comments-section';
import { PlanPriority, PriorityBadge, usePlanPriority } from './plan-priority';
import { PlanProgress } from './plans-view';
import { StageChip } from './stage-chip';

const FOCUS =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]';
const CARD = 'lm-soft lm-brief-panel';
const MILESTONE: Record<string, { label: string; tone?: string }> = {
  done: { label: 'Done', tone: 'success' },
  on_track: { label: 'On track' },
  at_risk: { label: 'At risk', tone: 'warning' },
  overdue: { label: 'Overdue', tone: 'danger' },
};

export function PlanDetailView({ space, plan, comments, canWrite, person, now }: { space: string; plan: PlanDetail; comments: Comments; canWrite: boolean; person: string; now: number }) {
  const priority = usePlanPriority(space);
  const reached = plan.milestones.filter((m) => m.status === 'done').length;
  return (
    <div className="space-y-3.5 font-sans">
      <PageHeader
        back={{ href: `/space/${space}/plans`, label: 'Back to Plans' }}
        title={plan.title}
        subtitle={plan.desc ?? undefined}
        actions={plan.general ? undefined : canWrite ? <PlanPriority plan={plan} priority={priority} /> : <PriorityBadge status={plan.status} label={priorityLabel(plan.status)} />}
      >
        {plan.status === 'parked' && plan.why && <p className="text-sm text-[var(--text-muted)] break-words">Paused: {plan.why}</p>}
      </PageHeader>

      <section aria-label="Plan summary" className="lm-stat-grid">
        <StatTile label="Progress" value={`${donePercent(plan.done, plan.total)}%`} note={`${plan.done} of ${plan.total} jobs done`} />
        <StatTile label="Milestones" value={plan.milestones.length} note={`${reached} reached`} />
        <StatTile label="Blocked" value={plan.blocked} note="jobs" tone="danger" />
        <StatTile label="Overdue" value={plan.overdue} note="past their due date" tone="warning" />
      </section>
      <div className="lm-bar"><PlanProgress {...plan} /></div>

      <section aria-labelledby="plan-milestones" className="space-y-3 pt-3">
        <h2 id="plan-milestones" className="font-heading text-[var(--text)]">Milestones</h2>
        {plan.milestones.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">No milestones yet. Agents add one with logmem_assign and details.milestone set to true.</p>
        ) : (
          <LiveList as="ol" ids={plan.milestones.map((m) => m.id)} at={now} className="space-y-3.5">
            {plan.milestones.map((m) => (
              <li key={m.id} className={CARD}>
                <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
                  <h3 className="lm-card-title min-w-0 flex-1 basis-56">{m.title}</h3>
                  <span className="lm-due" data-tone={MILESTONE[m.status].tone}>{MILESTONE[m.status].label}</span>
                </div>
                <p className="mt-1.5 text-[13px] text-[var(--text-muted)]">
                  {m.date ?? 'No date'}{m.status !== 'done' && m.days != null && ` (${dayText(m.days)})`}
                  {m.jobs.length > 0 && ` · ${m.done} of ${m.jobs.length} jobs done`}
                </p>
                {m.criteria && <p className="mt-1 text-[13px] text-[var(--text-muted)] break-words">Done when: {m.criteria}</p>}
                <JobList space={space} person={person} jobs={m.jobs} now={now} empty="No jobs count toward this milestone yet." />
              </li>
            ))}
          </LiveList>
        )}
      </section>

      <section aria-labelledby="plan-loose" className={CARD}>
        <h2 id="plan-loose" className="font-heading text-[var(--text)]">{plan.milestones.length ? 'Jobs in no milestone' : 'Jobs'}</h2>
        <JobList space={space} person={person} jobs={plan.loose} now={now} empty={plan.total ? 'Every job counts toward a milestone.' : 'No jobs in this plan yet.'} />
      </section>

      <CommentsSection space={space} comments={comments} person={person} now={now} missingText="This plan has no record of its own to hold comments. Comment on one of its jobs." />
      {priority.overlays}
    </div>
  );
}

function JobList({ space, jobs, person, now, empty }: { space: string; jobs: PlanJob[]; person: string; now: number; empty: string }) {
  if (jobs.length === 0) return <p className="mt-3 text-sm text-[var(--text-muted)]">{empty}</p>;
  return (
    <LiveList ids={jobs.map((j) => j.id)} at={now} className="mt-3">
      {jobs.map((j) => (
        <li key={j.id} className="lm-item items-center">
          <AgentLogo id={j.ownerRef} />
          <div className="lm-item-main">
            <Link prefetch={false} href={`/space/${space}/work/${encodeURIComponent(j.id)}`} className={`rounded-[var(--radius-sm)] text-[15px] font-medium text-[var(--text)] break-words hover:underline ${FOCUS}`}>
              <span data-title={`/space/${space}/work/${encodeURIComponent(j.id)}`} className="lm-marked">{j.title}</span>
            </Link>
            <p className="text-[13px] text-[var(--text-muted)] break-words">
              {whoLabel(j.ownerRef, person) ?? 'No owner'}
              {j.waits && ` · ${j.waits}`}
            </p>
          </div>
          <div className="lm-item-actions text-[13px]">
            {j.due && j.stage !== 'done' && <span className={j.overdue ? 'font-medium text-[var(--danger)]' : 'text-[var(--text-muted)]'}>{j.overdue ? 'overdue' : 'due'} {j.due}</span>}
            <StageChip stage={j.stage} />
          </div>
        </li>
      ))}
    </LiveList>
  );
}
