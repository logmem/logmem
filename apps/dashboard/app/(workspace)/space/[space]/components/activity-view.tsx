'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { filterEntriesByGroup, groupCounts, joinOlder } from '../../../../../lib/activity-model.mjs';
import { placeOf, relativeTime } from '../../../../../lib/inbox-model.mjs';
import type { ActivityEntry } from '../../../../../lib/server/activity';
import {
  ActivityTimeline,
  CopyId,
  EntryRow,
  KindChip,
  StatePanel,
  type ActivityTimelineEvent,
} from '../../../../../components/ui';
import { ACTION_BUTTON } from './action-button';
import { RecallForm } from './recall-form';

type GroupFilter = 'all' | 'work' | 'handoff' | 'signal' | 'decision' | 'error' | 'system';

const fullWhen = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});

type Held = { entries: ActivityEntry[]; nextCursor: string | null; coverageNote: string | null };
interface Props { space: string; entries: ActivityEntry[]; nextCursor: string | null; coverageNote: string | null; now: number }

export function ActivityView({ space, entries, nextCursor, coverageNote, now }: Props) {
  const [group, setGroup] = useState<GroupFilter>('all');
  const [mode, setMode] = useState<'timeline' | 'compact'>('timeline');
  const [held, setHeld] = useState<Held | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const joined = useMemo(() => joinOlder(entries, held?.entries) as ActivityEntry[] | null, [entries, held]);
  const all = joined ?? entries;
  const cursor = joined && held ? held.nextCursor : nextCursor;
  const note = joined && held ? held.coverageNote : coverageNote;

  const counts = useMemo(() => groupCounts(all), [all]);
  const shown = useMemo(() => filterEntriesByGroup(all, group) as ActivityEntry[], [all, group]);

  const loadOlder = async () => {
    if (loading || !cursor) return;
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`/api/space/${encodeURIComponent(space)}/activity?before=${cursor}`, { cache: 'no-store' });
      if (!res.ok || res.redirected) throw new Error('refused');
      const page = (await res.json()) as Held;
      const keys = new Set(all.map((e) => e.key));
      setHeld({ ...page, entries: [...all, ...page.entries.filter((e) => !keys.has(e.key))] });
    } catch {
      setError('The older updates could not be read. Try again.');
    }
    setLoading(false);
  };

  const options: Array<[GroupFilter, string]> = [
    ['all', 'All'], ['work', 'Work'], ['handoff', 'Handoffs'], ['decision', 'Decisions'], ['signal', 'Signals'], ['error', 'Problems'], ['system', 'System'],
  ];

  const timelineEvents = useMemo<ActivityTimelineEvent[]>(
    () =>
      shown.map((e) => {
        const place = placeOf(e.where, `/space/${space}`);
        return {
          id: e.key,
          at: e.ts || now,
          by: e.by,
          actor: e.actor,
          title: e.summary,
          meta: (
            <>
              <KindChip kind={e.kind} />
              {place ? <Link prefetch={false} href={place.href} className="text-[var(--link)] underline [overflow-wrap:anywhere]">{place.label}</Link> : e.where}
              {e.via ? <span>via {e.via}</span> : null}
              {e.unverified ? <strong title="LogMem could not verify that a person made this decision." className="font-semibold text-[var(--warning)]">Unverified</strong> : null}
            </>
          ),
          detail: (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              {e.ts ? <span>{fullWhen.format(e.ts)} ET</span> : null}
              {e.where ? <span className="font-mono text-[var(--text)] [overflow-wrap:anywhere]">{e.where}</span> : null}
              {e.trail ? <span className="inline-flex items-center gap-1.5">Trail <CopyId id={e.trail} label="Copy trail" /></span> : null}
              {e.origin ? <span className="inline-flex items-center gap-1.5">Follows <CopyId id={e.origin} label="Copy origin" /></span> : null}
            </div>
          ),
        };
      }),
    [shown, now, space],
  );

  return (
    <>
      <div className="lm-bar">
        <RecallForm space={space} bare />
        <div role="group" aria-label="Activity display mode" className="lm-brief-switch" data-size="lg">
          <button type="button" aria-pressed={mode === 'timeline'} onClick={() => setMode('timeline')}>Timeline</button>
          <button type="button" aria-pressed={mode === 'compact'} onClick={() => setMode('compact')}>Compact</button>
        </div>
        <div role="group" aria-label="Filter activity by kind group" className="flex basis-full flex-wrap gap-1.5">
          {options.map(([id, label]) => (
            <button key={id} type="button" aria-pressed={group === id} disabled={id !== 'all' && group !== id && counts[id] === 0} onClick={() => setGroup(id)} className="lm-choice">
              {label} <span className="font-normal tabular-nums">{counts[id]}</span>
            </button>
          ))}
        </div>
      </div>

      {all.length === 0 ? (
        <StatePanel variant="empty" title="No activity recorded in this space yet." detail="Every agent shift start, job update, handoff, and human decision appears here in chronological order." />
      ) : shown.length === 0 ? (
        <StatePanel variant="empty" title="No entries in this filter." detail="Switch back to All to see every recorded event in this space." />
      ) : mode === 'timeline' ? (
        <ActivityTimeline events={timelineEvents} now={now} timeZone="America/New_York" label="Space activity timeline" />
      ) : (
        <ul className="overflow-hidden lm-soft">
          {shown.map((e) => (
            <EntryRow
              key={e.key}
              timeLabel={e.ts ? relativeTime(e.ts, now) : '—'}
              timeTitle={e.ts ? `${fullWhen.format(e.ts)} ET` : undefined}
              kind={e.kind}
              actor={e.actor}
              summary={e.summary}
              where={e.where}
              trail={e.trail}
              origin={e.origin}
              via={e.via}
              unverified={e.unverified}
            />
          ))}
        </ul>
      )}

      {cursor || note || error ? (
        <div className="space-y-2 pb-4 text-center text-[13px] text-[var(--text-muted)]">
          {error ? <p role="alert" className="text-[var(--danger)]">{error}</p> : null}
          {cursor ? <button type="button" aria-disabled={loading} onClick={loadOlder} className={ACTION_BUTTON}>{loading ? 'Loading…' : 'Load older updates'}</button> : null}
          {note ? <p>{note}</p> : null}
        </div>
      ) : null}
    </>
  );
}
