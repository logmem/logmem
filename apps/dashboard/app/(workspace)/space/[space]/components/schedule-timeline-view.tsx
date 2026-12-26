'use client';

import * as React from 'react';
import Link from 'next/link';
import { Clock, Terminal } from 'lucide-react';
import {
  AgentLogo,
  CopyId,
  DailyTimelineScheduler,
  RelativeTime,
  RelativeTimeZone,
  RelativeTimeZoneDate,
  RelativeTimeZoneDisplay,
  RelativeTimeZoneLabel,
  ROW_BUTTON,
  Slider,
  Timeline,
  TimelineCurrentTime,
  TimelineGrid,
  TimelineHeader,
  TimelineProvider,
  TimelineRow,
  TimelineSlot,
  TimelineSlotContent,
  TimelineSlotLabel,
  timeToMinutes,
  type DailyTimelineEvent,
  type TimelineConfig,
  type TimelineRowData,
  type TimelineSlotData,
} from '../../../../../components/ui';
import { relativeTime } from '../../../../../lib/inbox-model.mjs';
import { cn } from '../../../../../lib/utils';

export interface ShiftTimelineRow extends TimelineRowData {
  surface: string;
  state: string;
  statusLabel: string;
}

export interface ShiftTimelineSlot extends TimelineSlotData {
  agent: string;
  surface: string;
  state: string;
  statusLabel: string;
  doing: string | null;
  startedAt: number;
}

interface ScheduleTimelineViewProps {
  space: string;
  rows: ShiftTimelineRow[];
  slots: ShiftTimelineSlot[];
  config: TimelineConfig;
  now: number;
}

const WORLD_ZONES = [
  { label: 'ET', zone: 'America/New_York' },
  { label: 'UTC', zone: 'UTC' },
  { label: 'PT', zone: 'America/Los_Angeles' },
];

function stateBorderClass(state: string) {
  if (state === 'active') return 'border-l-[3px] border-l-[var(--success)]';
  if (state === 'idle') return 'border-l-[3px] border-l-[var(--brand)]';
  return 'border-l-[3px] border-l-[var(--border-strong)]';
}

function stateDotClass(state: string) {
  if (state === 'active') return 'bg-[var(--success)]';
  if (state === 'idle') return 'bg-[var(--brand)]';
  return 'bg-[var(--text-subtle)]';
}

export function ScheduleTimelineView({
  space,
  rows,
  slots,
  config,
  now,
}: ScheduleTimelineViewProps) {
  const [percentageInView, setPercentageInView] = React.useState(100);
  const [selectedId, setSelectedId] = React.useState<string | null>(slots[0]?.id ?? null);
  const [viewMode, setViewMode] = React.useState<'gantt' | 'slots'>('gantt');

  const selected = React.useMemo(
    () => slots.find((s) => s.id === selectedId) ?? null,
    [slots, selectedId],
  );

  const dailyEvents = React.useMemo<DailyTimelineEvent[]>(
    () =>
      slots.map((s) => ({
        id: s.id,
        title: `${s.agent}: ${s.doing || `Shift via ${s.surface}`}`,
        minutes: timeToMinutes(s.startTime),
        meta: `${s.statusLabel} · via ${s.surface}`,
        readOnly: true,
      })),
    [slots],
  );

  if (rows.length === 0 || slots.length === 0) return null;

  return (
    <div className="space-y-3.5">
      <div className="lm-bar">
        <div className="flex min-w-0 flex-1 basis-80 flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px] text-[var(--text-muted)]">
            <div role="group" aria-label="Schedule timeline view mode" className="lm-brief-switch" data-size="lg">
              <button type="button" aria-pressed={viewMode === 'gantt'} onClick={() => setViewMode('gantt')}>Shifts</button>
              <button type="button" aria-pressed={viewMode === 'slots'} onClick={() => setViewMode('slots')}>Hours of the day</button>
            </div>

            {[
              ['Active', 'active'],
              ['Idle', 'idle'],
              ['Quiet', 'quiet'],
            ].map(([label, key]) => (
              <span key={key} className="inline-flex items-center gap-1.5">
                <span aria-hidden="true" className={cn('size-2 rounded-full', stateDotClass(key))} />
                {label}
              </span>
            ))}
          </div>

          {viewMode === 'gantt' ? (
            <div className="flex w-full max-w-[210px] items-center gap-3">
              <label
                htmlFor="schedule-zoom-slider"
                className="shrink-0 text-[13px] tabular-nums text-[var(--text-muted)]"
              >
                Zoom {Math.round((100 / percentageInView) * 100)}%
              </label>
              <Slider
                id="schedule-zoom-slider"
                aria-label="Timeline zoom level"
                min={50}
                max={100}
                step={5}
                value={[percentageInView]}
                onValueChange={(val) => setPercentageInView(val[0] ?? 100)}
              />
            </div>
          ) : null}
        </div>

        <div className="px-2">
          <RelativeTime defaultTime={new Date(now)} className="flex flex-wrap gap-x-5 gap-y-1">
            {WORLD_ZONES.map(({ label, zone }) => (
              <RelativeTimeZone key={zone} zone={zone}>
                <RelativeTimeZoneLabel>{label}</RelativeTimeZoneLabel>
                <RelativeTimeZoneDate className="hidden xl:block" />
                <RelativeTimeZoneDisplay />
              </RelativeTimeZone>
            ))}
          </RelativeTime>
        </div>
      </div>

      {viewMode === 'gantt' ? (
        <>
          <TimelineProvider
            config={config}
            percentageInView={percentageInView}
            onSlotClick={(id) => setSelectedId(id)}
          >
            <Timeline slots={slots} rows={rows}>
              <TimelineGrid>
                <TimelineHeader columnLabel="Agent" />
                {rows.map((row) => (
                  <TimelineRow
                    key={row.id}
                    row={row}
                    slots={slots}
                    renderRowHeader={(r) => {
                      const typed = r as ShiftTimelineRow;
                      return (
                        <div className="min-w-0 px-3 py-1.5">
                          <Link
                            href={`/space/${encodeURIComponent(space)}/agents/${encodeURIComponent(typed.id)}`}
                            className="block truncate text-xs font-semibold text-[var(--text)] hover:text-[var(--link)] hover:underline"
                          >
                            {typed.label}
                          </Link>
                          <div className="flex items-center gap-1 truncate font-mono text-xs text-[var(--text-muted)]">
                            <Terminal aria-hidden="true" className="size-2.5 shrink-0" />
                            <span className="truncate">{typed.surface}</span>
                          </div>
                        </div>
                      );
                    }}
                  >
                    {(slot) => {
                      const s = slot as ShiftTimelineSlot;
                      return (
                        <TimelineSlot
                          key={s.id}
                          slot={s}
                          selected={selectedId === s.id}
                          ariaLabel={`${s.agent} shift started at ${s.startTime} UTC via ${s.surface}`}
                          className={cn('px-2 py-1', stateBorderClass(s.state))}
                        >
                          <TimelineSlotLabel>{s.doing || `Shift via ${s.surface}`}</TimelineSlotLabel>
                          <TimelineSlotContent className="mt-0.5 flex items-center gap-1.5">
                            <Clock aria-hidden="true" className="size-2.5 shrink-0" />
                            <span>{s.startTime}</span>
                            <span>· {s.statusLabel}</span>
                          </TimelineSlotContent>
                        </TimelineSlot>
                      );
                    }}
                  </TimelineRow>
                ))}
                <TimelineCurrentTime nowLabel="Now" nowTs={now} />
              </TimelineGrid>
            </Timeline>
          </TimelineProvider>

          {selected ? (
            <div className="lm-soft lm-brief-panel flex flex-wrap items-center gap-x-4 gap-y-3">
              <AgentLogo id={selected.agent} size="lg" />
              <div className="lm-item-main">
                <p className="lm-item-title">{selected.doing || 'No active task recorded for this shift.'}</p>
                <p className="lm-item-meta">{selected.agent} · {selected.statusLabel} · via {selected.surface} · started {relativeTime(selected.startedAt, now)} ({selected.startTime} UTC)</p>
              </div>
              <div className="lm-item-actions">
                <CopyId id={`agent:${selected.agent}`} label={`Copy agent:${selected.agent}`} />
                <Link prefetch={false} href={`/space/${encodeURIComponent(space)}/agents/${encodeURIComponent(selected.agent)}`} className={ROW_BUTTON}>Open agent</Link>
              </div>
            </div>
          ) : null}
        </>
      ) : (
        <DailyTimelineScheduler
          startHour={config.startHour}
          endHour={Math.min(23, config.endHour)}
          stepMinutes={60}
          initialEvents={dailyEvents}
          title="Shifts by hour, UTC"
          subtitle="Recorded shifts are read-only; notes added here are gone when you leave the page."
        />
      )}
    </div>
  );
}
