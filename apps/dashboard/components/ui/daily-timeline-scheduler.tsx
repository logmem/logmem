'use client';

import * as React from 'react';
import { Clock, Pencil, Plus, Trash2, X } from 'lucide-react';
import { cn } from '../../lib/utils';

export interface DailyTimelineEvent {
  id: string;
  title: string;
  /** Minutes since midnight UTC (0..1439) for deterministic server/client rendering. */
  minutes: number;
  meta?: string | null;
  readOnly?: boolean;
}

export interface DailyTimelineSchedulerProps {
  startHour?: number;
  endHour?: number;
  stepMinutes?: number;
  initialEvents?: DailyTimelineEvent[];
  title?: string;
  subtitle?: string;
  allowLocalAdd?: boolean;
  className?: string;
}

function formatHourMinute(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(24 * 60 - 1, Math.floor(totalMinutes)));
  const h24 = Math.floor(clamped / 60);
  const m = clamped % 60;
  const suffix = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function DailyTimelineScheduler({
  startHour = 6,
  endHour = 22,
  stepMinutes = 60,
  initialEvents = [],
  title = 'Daily time slots',
  subtitle = 'UTC slots · local scratchpad items stay in this browser session only.',
  allowLocalAdd = true,
  className,
}: DailyTimelineSchedulerProps) {
  // Only the notes of this person are state. The recorded shifts come from the page, so they stay up to date.
  const [notes, setNotes] = React.useState<DailyTimelineEvent[]>([]);
  const events = [...initialEvents, ...notes];
  const [composerHour, setComposerHour] = React.useState<number | null>(null);
  const [draftTitle, setDraftTitle] = React.useState('');
  const [draftMinute, setDraftMinute] = React.useState('00');
  const [editingId, setEditingId] = React.useState<string | null>(null);

  const slots = React.useMemo(() => {
    const out: { hour: number; minute: number; startMin: number }[] = [];
    const safeStep = Math.max(15, Math.min(60, stepMinutes));
    for (let h = startHour; h <= endHour; h += 1) {
      for (let m = 0; m < 60; m += safeStep) {
        if (h === endHour && m > 0) continue;
        out.push({ hour: h, minute: m, startMin: h * 60 + m });
      }
    }
    return out;
  }, [startHour, endHour, stepMinutes]);

  function openAdd(hour: number) {
    setComposerHour(hour);
    setDraftTitle('');
    setDraftMinute('00');
    setEditingId(null);
  }

  function openEdit(ev: DailyTimelineEvent) {
    const h = Math.floor(ev.minutes / 60);
    const m = ev.minutes % 60;
    const snapped = ['00', '15', '30', '45'].includes(String(m).padStart(2, '0'))
      ? String(m).padStart(2, '0')
      : '00';
    setComposerHour(h);
    setDraftTitle(ev.title);
    setDraftMinute(snapped);
    setEditingId(ev.id);
  }

  function saveEvent(e: React.FormEvent) {
    e.preventDefault();
    if (composerHour === null || !draftTitle.trim()) return;
    const minutes = composerHour * 60 + Number(draftMinute);
    if (editingId) {
      setNotes((prev) =>
        prev.map((ev) => (ev.id === editingId ? { ...ev, title: draftTitle.trim(), minutes } : ev)),
      );
    } else {
      setNotes((prev) => [
        ...prev,
        {
          id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          title: draftTitle.trim(),
          minutes,
          meta: 'local note',
          readOnly: false,
        },
      ]);
    }
    setComposerHour(null);
    setDraftTitle('');
    setEditingId(null);
  }

  function deleteEvent(id: string) {
    setNotes((prev) => prev.filter((ev) => ev.id !== id));
    if (editingId === id) {
      setEditingId(null);
      setComposerHour(null);
    }
  }

  return (
    <section
      data-slot="daily-timeline-scheduler"
      className={cn(
        'lm-soft lm-brief-panel',
        className,
      )}
    >
      <header className="mb-3">
        <h3 className="text-[15px] font-semibold text-[var(--text)]">{title}</h3>
        {subtitle ? <p className="mt-0.5 text-[13px] text-[var(--text-muted)]">{subtitle}</p> : null}
      </header>

      <div className="max-h-[420px] divide-y divide-[var(--border)] overflow-y-auto pr-3">
        {slots.map(({ hour, minute, startMin }) => {
          const nextMin = startMin + Math.max(15, Math.min(60, stepMinutes));
          const slotEvents = events.filter((ev) => ev.minutes >= startMin && ev.minutes < nextMin);
          const isComposing = composerHour === hour;

          return (
            <div key={`${hour}-${minute}`} className="py-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] tabular-nums text-[var(--text-muted)]">
                  {formatHourMinute(startMin)} UTC
                </span>
                {allowLocalAdd ? (
                  <button
                    type="button"
                    onClick={() => (isComposing ? setComposerHour(null) : openAdd(hour))}
                    className="inline-flex min-h-[44px] items-center gap-1 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] px-3 text-[13px] md:min-h-[34px] font-medium text-[var(--text-muted)] hover:border-[var(--border-strong)] hover:text-[var(--text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus)]"
                  >
                    {isComposing ? (
                      <>
                        <X aria-hidden="true" className="size-3" />
                        Close
                      </>
                    ) : (
                      <>
                        <Plus aria-hidden="true" className="size-3" />
                        Note
                      </>
                    )}
                  </button>
                ) : null}
              </div>

              {isComposing ? (
                <form
                  onSubmit={saveEvent}
                  className="mt-2.5 flex flex-wrap items-center gap-2 rounded-[var(--radius-md)] bg-[var(--surface-sunken)] p-3"
                >
                  <label htmlFor={`slot-title-${hour}`} className="sr-only">
                    Note title
                  </label>
                  <input
                    id={`slot-title-${hour}`}
                    type="text"
                    value={draftTitle}
                    onChange={(e) => setDraftTitle(e.target.value)}
                    placeholder="Add local slot note…"
                    className="min-w-[160px] flex-1 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-3 min-h-[44px] text-sm md:min-h-[38px] text-[var(--text)] placeholder:text-[var(--text-subtle)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus)]"
                  />
                  <label htmlFor={`slot-min-${hour}`} className="sr-only">
                    Minute
                  </label>
                  <select
                    id={`slot-min-${hour}`}
                    value={draftMinute}
                    onChange={(e) => setDraftMinute(e.target.value)}
                    className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2 min-h-[44px] text-sm md:min-h-[38px] text-[var(--text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus)]"
                  >
                    {['00', '15', '30', '45'].map((m) => (
                      <option key={m} value={m}>
                        :{m}
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    className="rounded-[var(--radius-sm)] bg-[var(--action)] px-4 min-h-[44px] text-[13px] md:min-h-[38px] font-medium text-[var(--on-action)] hover:bg-[var(--action-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus)]"
                  >
                    {editingId ? 'Update' : 'Save'}
                  </button>
                </form>
              ) : null}

              {slotEvents.length > 0 ? (
                <ul className="mt-2 space-y-1.5">
                  {slotEvents.map((ev) => (
                    <li
                      key={ev.id}
                      className="flex items-center justify-between gap-2 rounded-[var(--radius-md)] bg-[var(--surface-sunken)] px-3 py-2 text-[13px]"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <Clock aria-hidden="true" className="size-3 shrink-0 text-[var(--brand)]" />
                        <span className="shrink-0 tabular-nums text-[var(--text-muted)]">
                          {formatHourMinute(ev.minutes)}
                        </span>
                        <span className="truncate font-medium text-[var(--text)]">{ev.title}</span>
                        {ev.meta ? (
                          <span className="hidden truncate text-[var(--text-muted)] sm:inline">
                            · {ev.meta}
                          </span>
                        ) : null}
                      </div>
                      {!ev.readOnly ? (
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            aria-label={`Edit ${ev.title}`}
                            onClick={() => openEdit(ev)}
                            className="grid size-11 md:size-8 place-items-center rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:bg-[var(--surface-sunken)] hover:text-[var(--text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus)]"
                          >
                            <Pencil aria-hidden="true" className="size-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Delete ${ev.title}`}
                            onClick={() => deleteEvent(ev.id)}
                            className="grid size-11 md:size-8 place-items-center rounded-[var(--radius-sm)] text-[var(--danger)] hover:bg-[var(--danger-subtle)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus)]"
                          >
                            <Trash2 aria-hidden="true" className="size-3.5" />
                          </button>
                        </div>
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          );
        })}
      </div>
    </section>
  );
}

export default DailyTimelineScheduler;
