'use client';

import * as React from 'react';
import { useId, useMemo, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '../../lib/utils';
import { AgentLogo } from './agent-logo';
import { Count } from './count';
import { LiveMotion, useLiveRows } from './live-list';

export interface ActivityTimelineEvent {
  id: string;
  /** Epoch milliseconds or ISO timestamp. */
  at: string | number;
  /** Who wrote the entry, shown first in foreground ink. */
  actor?: string;
  /** Whose logo stands beside the entry. */
  by?: string | null;
  /** Primary summary text. */
  title: string;
  /** Facts under the title. Links can stand here, because they are not part of the button. */
  meta?: React.ReactNode;
  /** More about the entry. A press on the row opens it in place. */
  detail?: React.ReactNode;
}

export interface ActivityTimelineProps {
  events: ActivityTimelineEvent[];
  /** The server time of the events. */
  now: number;
  label: string;
  /** The filters and the page of the log. */
  view?: string;
  timeZone?: string;
  locale?: string;
  defaultExpanded?: string[];
  headingLevel?: 2 | 3;
  className?: string;
}

type Row = ActivityTimelineEvent & { time: number; day: string };
type Group = { day: string; label: string; rows: Row[] };

const HOUR = 3_600_000;

function dayKey(time: number, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(time));
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

function relativeLabel(time: number, now: number) {
  const minutes = Math.max(0, Math.floor((now - time) / 60_000));
  if (minutes < 1) return { short: 'Now', long: 'just now' };
  if (minutes < 60) {
    return {
      short: `${minutes}m`,
      long: `${minutes} ${minutes === 1 ? 'minute' : 'minutes'} ago`,
    };
  }
  const hours = Math.floor(minutes / 60);
  return {
    short: `${hours}h`,
    long: `${hours} ${hours === 1 ? 'hour' : 'hours'} ago`,
  };
}

function ActivityRow({
  row,
  expanded,
  onToggle,
  timeLabel,
  timeFull,
}: {
  row: Row;
  expanded: boolean;
  onToggle: () => void;
  timeLabel: string;
  timeFull: string;
}) {
  const detailId = useId();
  const line = (
    <>
      <span className="min-w-0 flex-1 text-[15px] leading-snug text-[var(--text)] [overflow-wrap:anywhere]">
        {row.actor ? <b className="font-semibold">{row.actor} </b> : null}
        {row.title}
      </span>
      <time className="shrink-0 pt-0.5 text-[13px] tabular-nums text-[var(--text-muted)]" dateTime={new Date(row.time).toISOString()} title={timeFull}>
        <span aria-hidden="true">{timeLabel}</span>
        <span className="sr-only">{timeFull}</span>
      </time>
      {row.detail ? <ChevronDown aria-hidden="true" className={cn('mt-0.5 size-4 shrink-0 text-[var(--text-subtle)] transition-transform duration-150 motion-reduce:transition-none', expanded && 'rotate-180')} /> : null}
    </>
  );

  return (
    <li data-slot="activity-timeline-item" data-live-row={row.id}>
      <AgentLogo id={row.by ?? row.actor} size="lg" />
      <div className="min-w-0 flex-1">
        {row.detail ? (
          <button type="button" data-timeline-trigger="" aria-expanded={expanded} aria-controls={expanded ? detailId : undefined} onClick={onToggle} className="lm-log-row">
            {line}
          </button>
        ) : (
          <div className="lm-log-row">{line}</div>
        )}
        {row.meta ? <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">{row.meta}</div> : null}
        {expanded && row.detail ? (
          <div id={detailId} className="mt-2.5 rounded-[var(--radius-md)] bg-[var(--surface-sunken)] px-3.5 py-3 text-xs text-[var(--text-muted)]">
            {row.detail}
          </div>
        ) : null}
      </div>
    </li>
  );
}

/** One card for each day. A line joins the logos of the agents that wrote. */
export function ActivityTimeline({
  events,
  now,
  label,
  view,
  timeZone = 'UTC',
  locale = 'en-US',
  defaultExpanded = [],
  headingLevel = 2,
  className,
}: ActivityTimelineProps) {
  const id = useId();
  const Heading = `h${headingLevel}` as const;
  // One list for all days, because a new entry can start a new day.
  const { rows: drawn, motion } = useLiveRows(events, (event) => event.id, { at: now, view, capped: true });
  const scrollerRef = motion.root;
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(defaultExpanded));

  const groups = useMemo<Group[]>(() => {
    const today = dayKey(now, timeZone);
    const yesterday = dayKey(now - 24 * HOUR, timeZone);
    const heading = new Intl.DateTimeFormat(locale, {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      timeZone,
    });
    const byDay = new Map<string, Row[]>();
    [...drawn]
      .map((event) => ({ ...event, time: new Date(event.at).getTime() }))
      .filter((event) => Number.isFinite(event.time) && event.time > 0)
      .sort((a, b) => b.time - a.time)
      .forEach((event) => {
        const day = dayKey(event.time, timeZone);
        const list = byDay.get(day);
        if (list) list.push({ ...event, day });
        else byDay.set(day, [{ ...event, day }]);
      });
    return [...byDay].map(([day, rows]) => ({
      day,
      rows,
      label:
        day === today
          ? 'Today'
          : day === yesterday
            ? 'Yesterday'
            : heading.format(new Date(rows[0].time)),
    }));
  }, [drawn, now, timeZone, locale]);

  const formats = useMemo(
    () => ({
      clock: new Intl.DateTimeFormat(locale, {
        hour: 'numeric',
        minute: '2-digit',
        timeZone,
      }),
      full: new Intl.DateTimeFormat(locale, {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        timeZone,
      }),
    }),
    [locale, timeZone],
  );

  function toggle(rowId: string) {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(rowId)) next.delete(rowId);
      else next.add(rowId);
      return next;
    });
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    const triggers = [
      ...(scrollerRef.current?.querySelectorAll<HTMLElement>('[data-timeline-trigger]') ?? []),
    ];
    const index = triggers.indexOf(document.activeElement as HTMLElement);
    if (index < 0) return;
    event.preventDefault();
    const next =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? triggers.length - 1
          : Math.min(Math.max(index + (event.key === 'ArrowDown' ? 1 : -1), 0), triggers.length - 1);
    triggers[next]?.focus();
  }

  return (
    <LiveMotion motion={motion}>
    <div ref={scrollerRef as React.RefObject<HTMLDivElement | null>} data-slot="activity-timeline" role="region" aria-label={label} onKeyDown={onKeyDown} className={cn('space-y-3.5', className)}>
      {groups.map((group) => (
        <section key={group.day} aria-labelledby={`${id}-${group.day}`} className="lm-soft lm-brief-panel">
          <div className="lm-brief-head">
            <Heading id={`${id}-${group.day}`} className="font-heading text-[var(--text)]">{group.label}</Heading>
            <span className="text-[13px] text-[var(--text-muted)]"><Count value={group.rows.length} at={now} /> {group.rows.length === 1 ? 'update' : 'updates'}</span>
          </div>
          <ol className="lm-log">
            {group.rows.map((row) => {
              const isToday = group.label === 'Today' && now - row.time < 12 * HOUR;
              const time = isToday
                ? relativeLabel(row.time, now)
                : { short: formats.clock.format(new Date(row.time)), long: '' };
              const timeFull = isToday
                ? `${time.long}, ${formats.full.format(new Date(row.time))}`
                : formats.full.format(new Date(row.time));

              return (
                <ActivityRow
                  key={row.id}
                  row={row}
                  expanded={expanded.has(row.id)}
                  onToggle={() => toggle(row.id)}
                  timeLabel={time.short}
                  timeFull={timeFull}
                />
              );
            })}
          </ol>
        </section>
      ))}
    </div>
    </LiveMotion>
  );
}

export default ActivityTimeline;
