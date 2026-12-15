'use client';

import * as React from 'react';
import { AlertTriangle, CalendarDays, CircleDot, Lock } from 'lucide-react';
import { CopyId } from '../../../../../components/ui';
import { cn } from '../../../../../lib/utils';
import type {
  PlannedRunBlock,
  PlannedRunCounts,
  PlannedRunDef,
  PlannedRunStatus,
  PlannedRunsData,
} from '../../../../../lib/server/schedule';

// Read only. This view never starts, pauses, edits or creates a run.
// All times are America/New_York and are computed on the server, so there is no hydration drift.

const STATUS_ORDER: PlannedRunStatus[] = ['ran', 'missed', 'upcoming', 'planned', 'unknown'];

const STATUS_META: Record<PlannedRunStatus, { label: string; dot: string; block: string }> = {
  ran: {
    label: 'Ran',
    dot: 'bg-[var(--success)]',
    block: 'bg-[var(--success)] border-[var(--success)]',
  },
  missed: {
    label: 'Missed',
    dot: 'bg-[var(--danger)]',
    block: 'bg-[var(--danger)] border-[var(--danger)]',
  },
  upcoming: {
    label: 'Coming up',
    dot: 'bg-[var(--info)]',
    block: 'bg-[var(--info-subtle)] border-[var(--info)]',
  },
  planned: {
    label: 'Planned (proposed)',
    dot: 'border border-dashed border-[var(--text-muted)] bg-[var(--surface)]',
    block: 'border-dashed border-[var(--text-muted)] bg-[var(--surface)]',
  },
  unknown: {
    label: 'Unknown (older than the log we read)',
    dot: 'bg-[var(--border-strong)]',
    block: 'bg-[var(--surface-sunken)] border-[var(--border-strong)]',
  },
};

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEKDAY_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const FREQUENCIES = [
  ['daily', 'Daily'],
  ['weekdays', 'Weekdays'],
  ['weekly', 'Weekly'],
] as const;

function clock(time: string) {
  const [h, m] = time.split(':').map(Number);
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

function hourLabel(h: number) {
  if (h === 0 || h === 24) return '12 AM';
  if (h === 12) return '12 PM';
  return h < 12 ? `${h} AM` : `${h - 12} PM`;
}

function total(c: PlannedRunCounts) {
  return STATUS_ORDER.reduce((n, s) => n + c[s], 0);
}

function CountChips({ counts, compact = false }: { counts: PlannedRunCounts; compact?: boolean }) {
  const shown = STATUS_ORDER.filter((s) => counts[s] > 0);
  if (shown.length === 0) return <span className="font-mono text-[11px] text-[var(--text-subtle)]">none</span>;
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      {shown.map((s) => (
        <span
          key={s}
          className="inline-flex items-center gap-1 font-mono text-[11px] tabular-nums text-[var(--text-muted)]"
          title={`${counts[s]} ${STATUS_META[s].label.toLowerCase()}`}
        >
          <span aria-hidden className={cn('inline-block size-2 rounded-full', STATUS_META[s].dot)} />
          {counts[s]}
          {compact ? null : <span className="sr-only">{STATUS_META[s].label}</span>}
        </span>
      ))}
    </span>
  );
}

export function PlannedRunsView({ data }: { data: PlannedRunsData }) {
  const todayIndex = Math.max(0, data.days.findIndex((d) => d.isToday));
  const [scale, setScale] = React.useState<'day' | 'week'>('day');
  const [dayIndex, setDayIndex] = React.useState(todayIndex);
  const [selected, setSelected] = React.useState<{ runId: string; block: PlannedRunBlock | null }>(() => {
    const digestId = data.runs.find((r) => r.highlight)?.id ?? '';
    const digest = digestId ? data.days[todayIndex]?.blocks.find((b) => b.runId === digestId) ?? null : null;
    return { runId: digestId, block: digest };
  });

  const day = data.days[dayIndex];
  const runById = React.useMemo(() => new Map(data.runs.map((r) => [r.id, r])), [data.runs]);
  const selectedRun = runById.get(selected.runId) ?? null;
  const { startHour, endHour, quietEndHour } = data.window;
  const spanMin = (endHour - startHour) * 60;
  const pct = (minuteOfDay: number) => ((minuteOfDay - startHour * 60) / spanMin) * 100;
  const hours = Array.from({ length: endHour - startHour + 1 }, (_, i) => startHour + i);
  const quietPct = Math.max(0, Math.min(100, pct(quietEndHour * 60)));
  const showNow = day?.isToday && data.nowMinuteOfDay >= startHour * 60 && data.nowMinuteOfDay <= endHour * 60;

  const noRunsOnRow = (rowId: string) => data.runs.filter((r) => r.row === rowId && !r.cron);

  return (
    <div className="space-y-3">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
        <div className="flex flex-wrap items-center gap-3">
          <div
            role="group"
            aria-label="Planned runs scale"
            className="inline-flex rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-sunken)] p-0.5"
          >
            {(
              [
                ['day', 'Day'],
                ['week', 'Week'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-pressed={scale === id}
                onClick={() => setScale(id)}
                className={cn(
                  'rounded-[var(--radius-sm)] px-3 py-1 text-xs font-semibold transition-colors',
                  scale === id
                    ? 'bg-[var(--surface)] text-[var(--text)] shadow-sm'
                    : 'text-[var(--text-muted)] hover:text-[var(--text)]',
                )}
              >
                {label}
              </button>
            ))}
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-[var(--radius-pill)] border border-[var(--border)] px-2 py-0.5 font-mono text-[11px] text-[var(--text-muted)]">
            <Lock className="size-3" aria-hidden />
            Read only
          </span>
          <span className="font-mono text-[11px] text-[var(--text-subtle)]">Times in ET (America/New_York)</span>
        </div>
        <ul className="flex flex-wrap items-center gap-3" aria-label="Legend">
          {STATUS_ORDER.map((s) => (
            <li key={s} className="inline-flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
              <span aria-hidden className={cn('inline-block size-2.5 rounded-full', STATUS_META[s].dot)} />
              {STATUS_META[s].label}
            </li>
          ))}
        </ul>
      </div>

      {/* Week strip */}
      <div
        role="tablist"
        aria-label="Days this week"
        className="grid grid-cols-7 gap-1.5 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-1.5"
      >
        {data.days.map((d, i) => (
          <button
            key={d.dateKey}
            type="button"
            role="tab"
            aria-selected={scale === 'day' && i === dayIndex}
            onClick={() => {
              setDayIndex(i);
              setScale('day');
            }}
            className={cn(
              'flex min-w-0 flex-col items-start gap-1 rounded-[var(--radius-sm)] px-2 py-1.5 text-left transition-colors',
              scale === 'day' && i === dayIndex
                ? 'bg-[var(--brand-subtle)] ring-1 ring-[var(--brand)]'
                : 'hover:bg-[var(--surface-sunken)]',
            )}
          >
            <span className="flex w-full items-baseline justify-between gap-1">
              <span className="text-xs font-semibold text-[var(--text)]">
                {WEEKDAY_SHORT[d.weekday]} {d.day}
              </span>
              {d.isToday ? (
                <>
                  <span className="hidden rounded-[var(--radius-pill)] bg-[var(--brand)] px-1.5 font-mono text-[10px] text-[var(--on-brand)] sm:inline">
                    today
                  </span>
                  <span aria-label="today" className="inline-block size-1.5 rounded-full bg-[var(--brand)] sm:hidden" />
                </>
              ) : null}
            </span>
            <span className="hidden sm:inline">
              <CountChips counts={d.counts} compact />
            </span>
            <span className="font-mono text-[10px] text-[var(--text-subtle)] sm:hidden">{total(d.counts)}</span>
          </button>
        ))}
      </div>

      <div className="grid gap-3 lg:grid-cols-12">
        <div className="min-w-0 space-y-3 lg:col-span-8">
          {scale === 'day' && day ? (
            <div className="overflow-hidden rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)]">
              <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-2">
                <h3 className="text-sm font-semibold text-[var(--text)]">
                  {WEEKDAY_LONG[day.weekday]}, {MONTH_SHORT[day.month - 1]} {day.day}
                </h3>
                <span className="font-mono text-[11px] text-[var(--text-subtle)]">
                  {hourLabel(startHour)} to {hourLabel(endHour)}
                  {day.outsideWindow > 0 ? ` · ${day.outsideWindow} more outside this window` : ''}
                </span>
              </div>
              <div className="overflow-x-auto">
                <div className="min-w-[860px]">
                  {/* Hour header */}
                  <div className="flex border-b border-[var(--border)]">
                    <div className="w-28 shrink-0 sm:w-40" />
                    <div className="relative h-6 flex-1">
                      {hours.map((h) => (
                        <span
                          key={h}
                          className="absolute -translate-x-1/2 font-mono text-[10px] text-[var(--text-subtle)]"
                          style={{ left: `${pct(h * 60)}%`, top: 4 }}
                        >
                          {h === endHour ? '' : hourLabel(h)}
                        </span>
                      ))}
                    </div>
                  </div>
                  {data.rows.map((row) => {
                    const blocks = day.blocks.filter((b) => b.row === row.id);
                    const idle = noRunsOnRow(row.id);
                    // One lane per run, so two runs at the same minute never cover each other.
                    const laneIds = data.runs.filter((r) => r.row === row.id && r.cron).map((r) => r.id);
                    const lanes = Math.max(1, laneIds.length);
                    return (
                      <div key={row.id} className="flex border-b border-[var(--border)] last:border-b-0">
                        <div className="flex w-28 shrink-0 sm:w-40 flex-col justify-center gap-0.5 border-r border-[var(--border)] px-3 py-2">
                          <span className="truncate text-xs font-semibold text-[var(--text)]">{row.label}</span>
                          <CountChips counts={day.byRow[row.id]} compact />
                          {idle.length > 0 && blocks.length > 0 ? (
                            <span className="truncate text-[10px] text-[var(--text-subtle)]" title={idle.map((r) => r.note ?? r.title).join(' ')}>
                              {idle.map((r) => `${r.title}: owner open`).join(' · ')}
                            </span>
                          ) : null}
                        </div>
                        <div className="relative h-14 flex-1">
                          {/* Quiet hours */}
                          <div
                            aria-hidden
                            className="absolute inset-y-0 left-0 bg-[var(--surface-sunken)]"
                            style={{ width: `${quietPct}%` }}
                            title="Quiet hours, 11 PM to 8 AM ET"
                          />
                          {hours.map((h) => (
                            <div
                              key={h}
                              aria-hidden
                              className="absolute inset-y-0 w-px bg-[var(--border)]"
                              style={{ left: `${pct(h * 60)}%` }}
                            />
                          ))}
                          {showNow ? (
                            <div
                              aria-hidden
                              className="absolute inset-y-0 z-10 w-0.5 bg-[var(--brand)]"
                              style={{ left: `${pct(data.nowMinuteOfDay)}%` }}
                            />
                          ) : null}
                          {blocks.map((b) => {
                            const run = runById.get(b.runId);
                            const isSel = selected.block?.trail === b.trail;
                            const isDigest = run?.highlight === true;
                            return (
                              <button
                                key={b.trail}
                                type="button"
                                onClick={() => setSelected({ runId: b.runId, block: b })}
                                aria-label={`${run?.title ?? b.runId}, ${clock(b.time)} ET, ${STATUS_META[b.status].label}`}
                                title={`${run?.title ?? b.runId} · ${clock(b.time)} ET · ${STATUS_META[b.status].label}`}
                                className={cn(
                                  'absolute z-20 -translate-y-1/2 rounded-[var(--radius-sm)] border-2 transition-shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus)]',
                                  STATUS_META[b.status].block,
                                  run?.kind === 'box' ? 'w-1.5' : 'w-3',
                                  isDigest && 'w-4 ring-2 ring-[var(--brand)] ring-offset-1 ring-offset-[var(--surface)]',
                                  isSel && 'ring-2 ring-[var(--text)]',
                                )}
                                style={{
                                  left: `${pct(b.minuteOfDay)}%`,
                                  top: `${((Math.max(0, laneIds.indexOf(b.runId)) + 0.5) / lanes) * 100}%`,
                                  height: `${Math.min(28, Math.floor(52 / lanes) - 2)}px`,
                                }}
                              />
                            );
                          })}
                          {blocks
                            .filter((b) => runById.get(b.runId)?.highlight)
                            .map((b) => (
                              <span
                                key={`${b.trail}-label`}
                                className="absolute top-0.5 z-20 ml-5 rounded-[var(--radius-sm)] bg-[var(--brand-subtle)] px-1 font-mono text-[10px] font-semibold text-[var(--text)]"
                                style={{ left: `${pct(b.minuteOfDay)}%` }}
                              >
                                {clock(b.time)} digest
                              </span>
                            ))}
                          {blocks.length === 0 ? (
                            <span className="absolute inset-y-0 left-3 flex items-center text-[11px] text-[var(--text-subtle)]">
                              {idle.length > 0 ? idle.map((r) => `${r.title}: no times, owner open`).join(' · ') : 'Nothing planned this day.'}
                            </span>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)]">
              <table className="w-full min-w-[720px] text-left text-xs">
                <caption className="sr-only">Planned runs this week by owner and day, ET</caption>
                <thead>
                  <tr className="border-b border-[var(--border)]">
                    <th scope="col" className="px-3 py-2 font-semibold text-[var(--text-muted)]">
                      Owner
                    </th>
                    {data.days.map((d, i) => (
                      <th key={d.dateKey} scope="col" className="px-2 py-2 font-semibold text-[var(--text-muted)]">
                        <button
                          type="button"
                          onClick={() => {
                            setDayIndex(i);
                            setScale('day');
                          }}
                          className={cn('hover:text-[var(--link)] hover:underline', d.isToday && 'text-[var(--text)]')}
                        >
                          {WEEKDAY_SHORT[d.weekday]} {d.day}
                        </button>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((row) => (
                    <tr key={row.id} className="border-b border-[var(--border)] last:border-b-0">
                      <th scope="row" className="px-3 py-2 font-semibold text-[var(--text)]">
                        {row.label}
                      </th>
                      {data.days.map((d) => (
                        <td key={d.dateKey} className={cn('px-2 py-2 align-top', d.isToday && 'bg-[var(--brand-subtle)]')}>
                          <CountChips counts={d.byRow[row.id]} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <p className="text-[11px] text-[var(--text-subtle)]">
            A time counts as ran only when an entry with trail <code className="font-mono">ID-YYYYMMDD-HHMM</code> exists.
            Proposed and paused runs show as planned, never missed.
            {data.coverage.complete
              ? ' The whole log was read.'
              : data.coverage.oldest
                ? ` Times older than the oldest entry read are shown as unknown.`
                : ' No log entries could be read, so past times show as unknown.'}{' '}
            {data.source === 'job'
              ? <>Run list: muse&apos;s definitions on <CopyId id="job:scheduler-ms-ui-read" />, for the plan Mikey approved Nov 27.</>
              : <>Run list: a copy in code of the plan Mikey approved Nov 27 (<CopyId id={`trail:${data.planTrail}`} />). No definitions by muse were found on the job.</>}
          </p>
        </div>

        {/* Side panel */}
        <aside className="space-y-3 lg:col-span-4" aria-label="Run details and open items">
          {selectedRun ? <RunDetail run={selectedRun} block={selected.block} /> : null}

          <section className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-4">
            <h3 className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-[var(--text)]">
              <AlertTriangle className="size-4 text-[var(--warning)]" aria-hidden />
              Urgent triggers ({data.urgentTriggers.length})
            </h3>
            <p className="mb-2 text-[11px] text-[var(--text-muted)]">
              Only these reach Mikey outside the 8:30 AM digest. Quiet hours are 11 PM to 8 AM ET.
            </p>
            <ol className="list-decimal space-y-1 pl-4 text-xs text-[var(--text)]">
              {data.urgentTriggers.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ol>
          </section>

          <section className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-4">
            <h3 className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-[var(--text)]">
              <CircleDot className="size-4 text-[var(--text-muted)]" aria-hidden />
              Open items
            </h3>
            <ul className="space-y-2">
              {data.openItems.map((item) => (
                <li key={item.id} className="text-xs">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-[var(--text)]">{item.label}</span>
                    <span
                      className={cn(
                        'rounded-[var(--radius-pill)] px-1.5 font-mono text-[10px]',
                        item.state === 'open'
                          ? 'bg-[var(--warning-subtle)] text-[var(--text)]'
                          : 'bg-[var(--success-subtle)] text-[var(--text)]',
                      )}
                    >
                      {item.state}
                    </span>
                  </div>
                  <p className="text-[var(--text-muted)]">{item.detail}</p>
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}

function RunDetail({ run, block }: { run: PlannedRunDef; block: PlannedRunBlock | null }) {
  const picker = run.picker;
  return (
    <section className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-4">
      <div className="mb-2 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-[var(--text)]">{run.title}</h3>
          <p className="font-mono text-[11px] text-[var(--text-subtle)]">
            {run.owner ? run.owner.replace(/^agent:/, '') : 'owner open'} · {run.kind === 'box' ? 'box script' : 'agent run'} ·{' '}
            {run.status}
          </p>
        </div>
        <CalendarDays className="size-4 shrink-0 text-[var(--text-muted)]" aria-hidden />
      </div>

      {block ? (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-[var(--radius-sm)] bg-[var(--surface-sunken)] px-2 py-1.5 text-xs">
          <span aria-hidden className={cn('inline-block size-2.5 rounded-full', STATUS_META[block.status].dot)} />
          <span className="text-[var(--text)]">
            {clock(block.time)} ET · {STATUS_META[block.status].label}
          </span>
          <CopyId id={`trail:${block.trail}`} />
        </div>
      ) : null}

      {/* Cadence, shown read only */}
      <fieldset disabled aria-describedby={`cadence-${run.id}`} className="mb-3 space-y-2">
        <legend className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">Cadence</legend>
        {picker ? (
          <>
            <div className="inline-flex rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-sunken)] p-0.5">
              {FREQUENCIES.map(([id, label]) => (
                <span
                  key={id}
                  aria-current={picker.frequency === id ? 'true' : undefined}
                  className={cn(
                    'cursor-not-allowed rounded-[var(--radius-sm)] px-2.5 py-1 text-xs',
                    picker.frequency === id
                      ? 'bg-[var(--surface)] font-semibold text-[var(--text)]'
                      : 'text-[var(--text-subtle)]',
                  )}
                >
                  {label}
                </span>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
                Time
                <input
                  type="time"
                  value={picker.time}
                  readOnly
                  disabled
                  className="cursor-not-allowed rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-sunken)] px-1.5 py-0.5 font-mono text-xs text-[var(--text)]"
                />
              </label>
              <span className="font-mono text-[11px] text-[var(--text-subtle)]">America/New_York</span>
            </div>
            {picker.frequency !== 'daily' ? (
              <div className="flex flex-wrap gap-1">
                {WEEKDAY_SHORT.map((d, i) => (
                  <span
                    key={d}
                    className={cn(
                      'cursor-not-allowed rounded-[var(--radius-pill)] border px-1.5 font-mono text-[10px]',
                      picker.days.includes(i)
                        ? 'border-[var(--brand)] bg-[var(--brand-subtle)] text-[var(--text)]'
                        : 'border-[var(--border)] text-[var(--text-subtle)]',
                    )}
                  >
                    {d}
                  </span>
                ))}
              </div>
            ) : null}
          </>
        ) : null}
        <p id={`cadence-${run.id}`} className="text-xs text-[var(--text)]">
          {run.cadence}
        </p>
      </fieldset>

      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
        <dt className="text-[var(--text-muted)]">Next run</dt>
        <dd className="text-[var(--text)]">
          {run.nextRun ? `${WEEKDAY_LONG[run.nextRun.weekday]} ${clock(run.nextRun.time)} ET` : 'Not scheduled'}
        </dd>
        <dt className="text-[var(--text-muted)]">Posts to</dt>
        <dd className="text-[var(--text)]">{run.postsTo}</dd>
        <dt className="text-[var(--text-muted)]">Reaches Mikey</dt>
        <dd className="text-[var(--text)]">{run.reachesMikey}</dd>
        {run.cron ? (
          <>
            <dt className="text-[var(--text-muted)]">Cron (ET)</dt>
            <dd className="font-mono text-[var(--text)]">{run.cron}</dd>
          </>
        ) : null}
      </dl>
      {run.note ? <p className="mt-2 text-xs text-[var(--text-muted)]">{run.note}</p> : null}
      <p className="mt-3 border-t border-[var(--border)] pt-2 text-[11px] text-[var(--text-subtle)]">
        Read only. Edits come when the runner works.
      </p>
    </section>
  );
}
