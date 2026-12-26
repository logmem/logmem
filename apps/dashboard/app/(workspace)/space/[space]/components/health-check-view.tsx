'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Check, Minus, Pause, TriangleAlert, X } from 'lucide-react';
import { AgeBucketChips, RetryButton, StatePanel } from '../../../../../components/ui';
import { CHECK_JOB, filterDays } from '../../../../../lib/health-model.mjs';
import type { HealthData, HealthDay } from '../../../../../lib/server/health';

const CHART_DAYS = 14;
type Filter = 'all' | 'mirror' | 'unanswered' | 'degraded';
const TONE = { success: 'text-[var(--success)]', danger: 'text-[var(--danger)]', warning: 'text-[var(--warning)]', neutral: 'text-[var(--text-muted)]' };
const ICON = { pass: Check, fail: X, low: Minus, paused: Pause, unknown: Minus };

export function DailyCheck({ space, check }: { space: string; check: HealthData['check'] }) {
  const [filter, setFilter] = useState<Filter>('all');
  const title = <h2 id="health-check" className="scroll-mt-16 font-heading text-[var(--text)]">Daily check</h2>;
  if (!check || check.days.length === 0) {
    return (
      <section aria-labelledby="health-check" className="space-y-3 pt-3">
        {title}
        {check ? <StatePanel variant="empty" title="No daily check has run in this space." detail="The first check writes its result here." /> : <StatePanel variant="error" title="The daily check could not be read right now." action={<RetryButton />} />}
      </section>
    );
  }

  const { days, deliverable, earliest } = check;
  const shown = filterDays(days, filter) as HealthDay[];
  const n = (key: string) => filterDays(days, key).length;
  return (
    <section aria-labelledby="health-check" className="space-y-3.5 pt-3">
      {title}
      <div className="lm-soft lm-brief-panel space-y-4">
        {check.missed > 0 && (
          <p className="flex items-start gap-2 rounded-[var(--radius-md)] bg-[var(--danger-subtle)] px-4 py-3 text-sm font-semibold text-[var(--danger)]">
            <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            The daily check did not run for {check.missed} {check.missed === 1 ? 'day' : 'days'}. It last ran on {days[0].date}, so the numbers below are old.
          </p>
        )}
        <div className="space-y-1">
          <p className="lm-card-title">{check.pass ? '7-day gate passed' : `7-day gate: ${check.passing} of 7 days pass`}</p>
          <p className="text-sm text-[var(--text-muted)]">
            The gate needs 7 passing days in a row and a finished deliverable.
            {earliest && <> The earliest pass is <strong className="text-[var(--text)]">{earliest.date}</strong>, if every day passes.</>}
          </p>
          {deliverable.job && (
            <p className="text-sm text-[var(--text-muted)]">
              Deliverable: {deliverable.stage === 'missing' ? `${deliverable.job}, not started` : <><Link prefetch={false} href={`/space/${space}/work/${encodeURIComponent(deliverable.job)}`} className="break-all text-[var(--link)] hover:underline">{deliverable.job}</Link>, {deliverable.stage}</>}
            </p>
          )}
        </div>
        <EntriesChart days={days.slice(0, CHART_DAYS).toReversed()} />
      </div>

      <div className="lm-bar">
        <AgeBucketChips
          ariaLabel="Filter days"
          value={filter}
          onChange={setFilter}
          options={([['all', 'All days'], ['mirror', 'Missing copies'], ['unanswered', 'Unanswered'], ['degraded', 'Degraded']] as Array<[Filter, string]>).map(([id, label]) => ({ id, label, count: id === 'all' ? days.length : n(id), alwaysEnabled: true }))}
        />
      </div>
      {shown.length === 0 ? (
        <StatePanel variant="empty" title="No days match this filter." />
      ) : (
        <ul className="lm-soft lm-brief-panel lm-list lm-list-tight">
          {shown.map((d) => <DayRow key={d.date} d={d} space={space} />)}
        </ul>
      )}
    </section>
  );
}

/** Entries per day in one color. The result sits under each bar as an icon. The list below holds the same numbers as text. */
function EntriesChart({ days }: { days: HealthDay[] }) {
  const max = Math.max(1, ...days.map((d) => d.entries ?? 0));
  return (
    <figure className="space-y-2">
      <figcaption className="text-[13px] text-[var(--text-muted)]">Entries checked each day, highest {max}</figcaption>
      <ol className="flex max-w-xl gap-0.5">
        {days.map((d) => {
          const Icon = ICON[d.result.kind];
          const label = `${d.date}: ${d.entries ?? 'unknown'} entries, ${d.result.label}`;
          return (
            <li key={d.date} tabIndex={0} aria-label={label} className="group relative min-w-0 flex-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--focus)]">
              <span aria-hidden="true" className="flex h-24 items-end justify-center border-b border-[var(--border-strong)] group-hover:bg-[var(--surface-sunken)]">
                {d.entries ? <span className="w-full max-w-6 rounded-t-[4px] bg-[var(--brand)]" style={{ height: `${Math.max(3, (d.entries / max) * 100)}%` }} /> : null}
              </span>
              <span aria-hidden="true" className="mt-1 flex flex-col items-center gap-0.5 text-xs tabular-nums text-[var(--text-muted)]">
                <Icon className={`size-3.5 ${TONE[d.result.tone]}`} />
                {d.date.slice(8)}
              </span>
              <span aria-hidden="true" className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden w-32 -translate-x-1/2 rounded-[var(--radius-md)] bg-[var(--surface-raised)] p-2.5 text-xs text-[var(--text)] shadow-[var(--shadow-2)] group-first:left-0 group-first:translate-x-0 group-last:left-auto group-last:right-0 group-last:translate-x-0 group-hover:block group-focus:block">
                {label}
              </span>
            </li>
          );
        })}
      </ol>
    </figure>
  );
}

function DayRow({ d, space }: { d: HealthDay; space: string }) {
  const Icon = ICON[d.result.kind];
  const active = d.signals.filter((s) => s.active);
  const utc = (ms: number) => new Date(ms).toISOString().slice(0, 16).replace('T', ' ');
  return (
    <li className="lm-item">
      <details className="w-full">
        <summary className="flex min-h-[44px] cursor-pointer md:min-h-[32px] flex-wrap items-center gap-x-4 gap-y-1 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]">
          <time className="text-[15px] font-medium tabular-nums text-[var(--text)]">{d.date}</time>
          <span className={`inline-flex items-center gap-1 font-semibold ${TONE[d.result.tone]}`}><Icon aria-hidden="true" className="size-3.5" />{d.result.label}</span>
          <span className="text-[13px] text-[var(--text-muted)]">
            {d.entries ?? 'Unknown'} entries{active.map((s) => ` · ${s.value} ${s.short}`).join('')}
          </span>
        </summary>
        <div className="mt-3 grid gap-4 text-sm sm:grid-cols-2">
          <div>
            <h3 className="text-[13px] font-semibold text-[var(--text-muted)]">Signals</h3>
            <ul className="mt-1 space-y-1">
              {d.signals.map((s) => (
                <li key={s.key}><strong className={`font-mono tabular-nums ${s.active ? 'text-[var(--danger)]' : ''}`}>{s.value ?? 'Unknown'}</strong> {s.label} <span className="text-xs text-[var(--text-muted)]">({s.note})</span></li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="text-[13px] font-semibold text-[var(--text-muted)]">Volume</h3>
            <ul className="mt-1 space-y-1">
              {d.volume.map((v) => (
                <li key={v.label}>{v.label}: <strong>{v.pass === null ? 'unknown' : v.pass ? 'yes' : 'no'}</strong> <span className="text-xs text-[var(--text-muted)]">({v.value ?? 'not recorded'})</span></li>
              ))}
            </ul>
          </div>
          <p className="text-xs text-[var(--text-muted)] sm:col-span-2">
            {d.window ? `Window ${utc(d.window[0])} to ${utc(d.window[1])} UTC.` : 'No exact window was recorded.'} {d.optOuts ?? 'Unknown'} entries skipped the copy on purpose.{' '}
            <Link prefetch={false} href={`/space/${space}/work/${CHECK_JOB}`} className="text-[var(--link)] hover:underline">Open the check log</Link> and look for <span className="font-mono">{d.trail}</span>.
          </p>
        </div>
      </details>
    </li>
  );
}
