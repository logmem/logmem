'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState, useTransition } from 'react';
import { authorChoices, filterEntriesByGroup, groupCounts, joinOlder } from '../../../../../lib/activity-model.mjs';
import { placeOf, relativeTime, whoLabel } from '../../../../../lib/inbox-model.mjs';
import type { ActivityEntry } from '../../../../../lib/server/activity';
import {
  ActivityTimeline,
  Count,
  CopyId,
  EntryRow,
  KindChip,
  LiveList,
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

type Held = { by?: string | null; entries: ActivityEntry[]; nextCursor: string | null; coverageNote: string | null };
interface Props { space: string; by: string | null; agents: string[]; entries: ActivityEntry[]; nextCursor: string | null; coverageNote: string | null; now: number }

export function ActivityView({ space, by, agents, entries, nextCursor, coverageNote, now }: Props) {
  const [group, setGroup] = useState<GroupFilter>('all');
  const [mode, setMode] = useState<'timeline' | 'compact'>('timeline');
  const [loaded, setLoaded] = useState<Held | null>(null);
  // Older pages of another author do not belong to this list.
  const held = loaded && loaded.by === by ? loaded : null;
  const router = useRouter();
  const [changing, startChange] = useTransition();
  // The list shows the new choice at once, while its entries load.
  const [picked, setPicked] = useState(by);
  const author = changing ? picked : by;
  const authors = useMemo(() => authorChoices(agents, entries, author) as string[], [agents, entries, author]);
  const pickAuthor = (next: string) => {
    setPicked(next || null);
    setError('');
    startChange(() => router.replace(`/space/${space}/activity${next ? `?by=${encodeURIComponent(next)}` : ''}`, { scroll: false }));
  };
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // An agent can be missing on the newest page. Then the older pages are the list.
  const joined = useMemo(() => (by && !entries.length ? held?.entries ?? null : joinOlder(entries, held?.entries)) as ActivityEntry[] | null, [entries, held, by]);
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
      const res = await fetch(`/api/space/${encodeURIComponent(space)}/activity?before=${cursor}${by ? `&by=${encodeURIComponent(by)}` : ''}`, { cache: 'no-store' });
      if (!res.ok || res.redirected) throw new Error('refused');
      const page = (await res.json()) as Held;
      const keys = new Set(all.map((e) => e.key));
      setLoaded({ ...page, by, entries: [...all, ...page.entries.filter((e) => !keys.has(e.key))] });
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
              {label} <span className="font-normal"><Count value={counts[id]} at={now} /></span>
            </button>
          ))}
          <select aria-label="Filter by agent" value={author ?? ''} onChange={(e) => pickAuthor(e.target.value)} className="lm-form-field max-md:basis-full md:ml-auto md:w-[180px]!">
            <option value="">All agents</option>
            {authors.map((a) => <option key={a} value={a}>{whoLabel(a)}</option>)}
          </select>
        </div>
      </div>

      <div aria-busy={changing} className={changing ? 'space-y-3.5 opacity-60' : 'space-y-3.5'}>
      {all.length === 0 && by ? (
        cursor ? (
          <StatePanel variant="empty" title={`Nothing from ${whoLabel(by)} in the newest updates.`} detail="Load older updates to look further back." />
        ) : (
          <StatePanel variant="empty" title={`No entries from ${whoLabel(by)}.`} action={<button type="button" onClick={() => pickAuthor('')} className={ACTION_BUTTON}>Show all agents</button>} />
        )
      ) : all.length === 0 ? (
        <StatePanel variant="empty" title="No activity recorded in this space yet." detail="Every agent shift start, job update, handoff, and human decision appears here in chronological order." />
      ) : shown.length === 0 ? (
        <StatePanel variant="empty" title="No entries in this filter." detail="Switch back to All to see every recorded event in this space." />
      ) : mode === 'timeline' ? (
        <ActivityTimeline events={timelineEvents} now={now} view={`${group}|${by ?? ''}`} timeZone="America/New_York" label="Space activity timeline" />
      ) : (
        <LiveList ids={shown.map((e) => e.key)} at={now} view={`${group}|${by ?? ''}`} capped className="overflow-hidden lm-soft">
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
        </LiveList>
      )}

      {cursor || note || error ? (
        <div className="space-y-2 pb-4 text-center text-[13px] text-[var(--text-muted)]">
          {error ? <p role="alert" className="text-[var(--danger)]">{error}</p> : null}
          {cursor ? <button type="button" aria-disabled={loading} onClick={loadOlder} className={ACTION_BUTTON}>{loading ? 'Loading…' : 'Load older updates'}</button> : null}
          {note ? <p>{note}</p> : null}
        </div>
      ) : null}
      </div>
    </>
  );
}
