import Link from 'next/link';
import { requireSpace } from '../../../../../lib/server/auth';
import { getScheduleData } from '../../../../../lib/server/schedule';
import { buildShiftTimeline, scheduleSentence } from '../../../../../lib/schedule-model.mjs';
import { relativeTime } from '../../../../../lib/inbox-model.mjs';
import { AgentLogo, CopyId, PageHeader, StatePanel, RetryButton } from '../../../../../components/ui';
import {
  ScheduleTimelineView,
  type ShiftTimelineRow,
  type ShiftTimelineSlot,
} from '../components/schedule-timeline-view';
import { StageChip } from '../components/stage-chip';
import { PlannedRunsView } from '../components/planned-runs-view';

export const dynamic = 'force-dynamic';

export default async function SchedulePage({ params }: { params: Promise<{ space: string }> }) {
  const { space } = await params;
  await requireSpace(space, 'read');
  const { shifts, upcoming, planned, unavailable, now } = await getScheduleData(space);

  if (unavailable) {
    return (
      <div className="space-y-3.5 font-sans">
        <PageHeader title="Schedule" />
        <StatePanel
          variant="error"
          title="Schedule data could not be read right now."
          detail="Nothing is shown because an empty schedule would be wrong."
          action={<RetryButton />}
        />
      </div>
    );
  }

  const timeline = buildShiftTimeline(shifts, now);

  return (
    <div className="space-y-3.5 font-sans">
      <PageHeader
        title="Schedule"
        subtitle={scheduleSentence(planned?.days.find((d) => d.isToday)?.counts)}
      />

      <section aria-labelledby="sched-planned-h" className="space-y-3 pt-3">
        <h2 id="sched-planned-h" className="font-heading text-[var(--text)]">
          Planned runs this week
        </h2>
        {planned ? (
          <PlannedRunsView data={planned} />
        ) : (
          <StatePanel
            variant="error"
            title="Planned runs could not be read right now."
            detail="Nothing is shown because a guess about which runs ran would be wrong."
            action={<RetryButton />}
          />
        )}
      </section>

      <section aria-labelledby="sched-timeline-h" className="space-y-3 pt-3">
        <h2 id="sched-timeline-h" className="font-heading text-[var(--text)]">
          Shift timeline ({shifts.length})
        </h2>
        {shifts.length === 0 ? (
          <StatePanel
            variant="empty"
            title="No recorded shifts yet."
            detail="When an agent calls logmem_start, its active and recent shifts appear on this timeline."
          />
        ) : (
          <ScheduleTimelineView
            space={space}
            rows={timeline.rows as ShiftTimelineRow[]}
            slots={timeline.slots as ShiftTimelineSlot[]}
            config={timeline.config}
            now={now}
          />
        )}
      </section>

      <section aria-labelledby="sched-due-h" className="space-y-3 pt-3">
        <h2 id="sched-due-h" className="font-heading text-[var(--text)]">
          Upcoming due dates and milestones ({upcoming.length})
        </h2>
        {upcoming.length === 0 ? (
          <StatePanel
            variant="empty"
            title="No open dated jobs or milestones in this space."
            detail="Jobs opened with a due date or milestone date appear here in chronological order."
          />
        ) : (
          <ul className="lm-soft lm-brief-panel lm-list lm-list-short">
            {upcoming.map((item) => (
              <li key={item.id} className="lm-item items-center">
                <AgentLogo id={item.owner} size="lg" />
                <div className="lm-item-main">
                  <h3 className="lm-item-title">
                    <Link prefetch={false} href={`/space/${encodeURIComponent(space)}/work/${encodeURIComponent(item.id)}`} className="rounded-[var(--radius-sm)] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]">{item.title}</Link>
                  </h3>
                  <p className="lm-item-meta">{[item.isMilestone ? 'Milestone' : null, item.owner ?? 'No owner', item.plan].filter(Boolean).join(' · ')}</p>
                </div>
                <div className="lm-item-actions">
                  {item.stage === 'blocked' && <StageChip stage="blocked" />}
                  <span className="lm-due tabular-nums">{item.due}</span>
                  <CopyId id={`job:${item.id}`} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {shifts.length > 0 ? (
        <section aria-labelledby="sched-shifts-h" className="space-y-3 pt-3">
          <h2 id="sched-shifts-h" className="font-heading text-[var(--text)]">
            Recent agent shifts ({shifts.length})
          </h2>
          <ul className="lm-soft lm-brief-panel lm-list lm-list-short">
            {shifts.map((s) => (
              <li key={s.id} className="lm-item items-center">
                <AgentLogo id={s.agent} size="lg" />
                <div className="lm-item-main">
                  <h3 className="lm-item-title">
                    <Link prefetch={false} href={`/space/${encodeURIComponent(space)}/agents/${encodeURIComponent(s.agent)}`} className="rounded-[var(--radius-sm)] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]">{s.agent}</Link>
                  </h3>
                  {s.doing ? <p className="mt-1 text-[13px] text-[var(--text-muted)] [overflow-wrap:anywhere]">{s.doing}</p> : null}
                  <p className="lm-item-meta">via {s.surface} · started {relativeTime(s.startedAt, now)}</p>
                </div>
                <span className="lm-due">{s.statusLabel}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
