'use client';

// Three small charts. A person can move them: click two grips to swap, or use the arrow keys on one grip.
import { Suspense, use, useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent, type ReactNode } from 'react';
import { GripVertical } from 'lucide-react';
import { clientMix, DEFAULT_PULSE_ORDER, normalizePulseOrder, reorderKeys, weekOf } from '../../../../../lib/brief-model.mjs';
import type { WeekActivity } from '../../../../../lib/server/brief';

const FOCUS =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]';
type Row = { label: string; count: number };
type Week = { days: Array<{ key: string; letter: string; label: string; count: number }>; total: number; max: number; mix: Row[] };
export interface Gauge { mode: string; total: number; done: number; active: number; blocked: number; pct: number }

const plural = (n: number, one: string, many: string) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
const never = () => () => {};
/** False on the server and in the first paint. The server does not know the time zone of the reader. */
const useInBrowser = () => useSyncExternalStore(never, () => true, () => false);

function Card({ title, sub, grip, tools, children }: { title: string; sub?: string; grip: ReactNode; tools?: ReactNode; children: ReactNode }) {
  return (
    <>
      <div className="flex flex-wrap items-start gap-2 xl:flex-nowrap">
        <div className="min-w-0 flex-1"><h3 className="text-[15px] font-semibold text-[var(--text)]">{title}</h3>{sub ? <p className="text-xs text-[var(--text-muted)]">{sub}</p> : null}</div>
        {tools ? <div className="order-last basis-full xl:order-none xl:basis-auto">{tools}</div> : null}
        {grip}
      </div>
      {children}
    </>
  );
}

const Loading = ({ title, grip }: { title: string; grip: ReactNode }) => <Card title={title} sub="Loading" grip={grip}><div className="lm-skeleton mt-4 h-[176px]" /></Card>;
const Unavailable = ({ title, grip }: { title: string; grip: ReactNode }) => <Card title={title} sub="Unavailable" grip={grip}><p role="status" className="m-auto max-w-[30ch] py-8 text-center text-sm text-[var(--text-muted)]">LogMem could not read the activity of this week.</p></Card>;

/** Says which part of the week is missing. A count that can be low never looks complete. */
function partial(week: WeekActivity): string {
  if (week.since) return ` · partial, the index starts ${new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(week.since)}`;
  return week.cut ? ' · partial, a day has more entries than this chart reads' : '';
}

function GaugeCard({ gauge, grip }: { gauge: Gauge; grip: ReactNode }) {
  const agents = gauge.mode === 'agents';
  const arc = 'M24 116a92 92 0 0 1 184 0';
  // [label, count, colour]. A gap of one unit keeps two parts apart.
  const parts: Array<[string, number, string]> = [
    [agents ? 'Active' : 'Done', gauge.done, 'var(--viz-1)'],
    // A plan counts what is not done and not blocked. That work can also be waiting to start.
    [agents ? 'Idle' : 'Open', gauge.active, 'var(--viz-2)'],
    [agents ? 'Blocked jobs' : 'Blocked', gauge.blocked, 'var(--viz-5)'],
  ];
  let from = 0;
  return (
    <Card title={agents ? 'Agents active' : 'Plan completion'} sub={agents ? plural(gauge.total, 'agent', 'agents') : `${plural(gauge.total, 'job', 'jobs')} in plans`} grip={grip}>
      <div className="relative mx-auto mt-3 w-full max-w-[232px]">
        <svg viewBox="0 0 232 128" aria-hidden="true" className="block w-full">
          <path d={arc} fill="none" strokeWidth="20" stroke="var(--surface-sunken)" />
          {parts.slice(0, agents ? 2 : 3).map(([label, n, colour]) => {
            const len = gauge.total ? (n / gauge.total) * 100 : 0;
            const at = from;
            from += len;
            return len > 0 ? <path key={label} d={arc} pathLength={100} fill="none" strokeWidth="20" stroke={colour} strokeDasharray={`${Math.max(0.6, len - (at + len < 99.9 ? 1 : 0))} 100`} strokeDashoffset={-at} /> : null;
          })}
        </svg>
        <p className="absolute inset-x-0 bottom-1 text-center"><span className="lm-chart-number block">{gauge.pct}%</span><span className="text-xs text-[var(--text-muted)]">{gauge.done} {agents ? 'active now' : 'done'}</span></p>
      </div>
      <ul className="mt-auto flex flex-wrap justify-center gap-x-4 gap-y-1 pt-3 text-xs text-[var(--text-muted)]">
        {parts.map(([label, n, colour]) => <li key={label} className="inline-flex items-center gap-1.5"><i aria-hidden="true" className="size-2 rounded-full" style={{ background: colour }} />{label} <b className="font-semibold text-[var(--text)]">{n}</b></li>)}
      </ul>
    </Card>
  );
}

function ActivityCard({ promise, now, grip }: { promise: Promise<WeekActivity | null>; now: number; grip: ReactNode }) {
  const data = use(promise);
  const [picked, setPicked] = useState(6);
  if (!useInBrowser()) return <Loading title="7-day activity" grip={grip} />;
  if (!data) return <Unavailable title="7-day activity" grip={grip} />;
  const week = weekOf(data.slots, now) as Week;
  const day = week.days[picked];
  return (
    <Card title="7-day activity" sub={`${plural(week.total, 'entry', 'entries')} in seven days${partial(data)}`} grip={grip}>
      <p className="mt-3 flex items-baseline gap-2"><span className="lm-chart-number">{day.count.toLocaleString('en-US')}</span><span className="text-[13px] text-[var(--text-muted)]">{day.count === 1 ? 'entry' : 'entries'} on {day.label}</span></p>
      <ol aria-label="Entries for each day" className="mt-auto flex items-end gap-1 pt-3">
        {week.days.map((d, i) => (
          <li key={d.key} className="flex-1">
            <button type="button" aria-pressed={i === picked} aria-label={`${d.label}: ${plural(d.count, 'entry', 'entries')}`} onClick={() => setPicked(i)} onFocus={() => setPicked(i)} onPointerEnter={() => setPicked(i)} className={`lm-day-bar ${FOCUS}`}>
              <span className="lm-day-track"><i style={{ height: d.count ? `max(4px, ${(d.count / week.max) * 100}%)` : '2px' }} data-empty={d.count === 0 || undefined} /></span>
              <span aria-hidden="true">{d.letter}</span>
            </button>
          </li>
        ))}
      </ol>
    </Card>
  );
}

function MixCard({ promise, clients, now, grip }: { promise: Promise<WeekActivity | null>; clients: Promise<string[]>; now: number; grip: ReactNode }) {
  const data = use(promise);
  const surfaces = clientMix(use(clients)) as Row[];
  const [byClient, setByClient] = useState(false);
  if (!useInBrowser()) return <Loading title="Event mix" grip={grip} />;
  const show = byClient && surfaces.length > 0;
  if (!data && !surfaces.length) return <Unavailable title="Event mix" grip={grip} />;
  const rows = show ? surfaces : data ? (weekOf(data.slots, now) as Week).mix : [];
  const total = rows.reduce((n, r) => n + r.count, 0);
  const max = Math.max(1, ...rows.map((r) => r.count));
  const tools = surfaces.length ? (
    <div role="group" aria-label="What to count" className="lm-brief-switch">
      {[['Events', false], ['Clients', true]].map(([label, value]) => <button key={String(label)} type="button" aria-pressed={show === value} onClick={() => setByClient(value as boolean)} className={FOCUS}>{label}</button>)}
    </div>
  ) : null;
  return (
    <Card title={show ? 'Clients' : 'Event mix'} sub={show ? `Last shift of ${plural(total, 'agent', 'agents')}` : data ? `${plural(total, 'entry', 'entries')} in seven days${partial(data)}` : 'Unavailable'} tools={tools} grip={grip}>
      {rows.length ? (
        <ul className="mt-4 space-y-3">
          {rows.slice(0, 5).map((r) => (
            <li key={r.label} className="text-[13px] text-[var(--text)]">
              <div className="flex justify-between gap-3"><span className="min-w-0 truncate">{r.label}</span><span className="tabular-nums text-[var(--text-muted)]">{r.count.toLocaleString('en-US')} · {Math.round((r.count / total) * 100)}%</span></div>
              <div aria-hidden="true" className="mt-1.5 h-2 overflow-hidden rounded-full bg-[var(--surface-sunken)]"><i className="block h-full rounded-full bg-[var(--viz-1)]" style={{ width: `max(4px, ${(r.count / max) * 100}%)` }} /></div>
            </li>
          ))}
          {rows.length > 5 ? <li className="text-xs text-[var(--text-muted)]">{rows.length - 5} more not shown.</li> : null}
        </ul>
      ) : <p className="m-auto py-8 text-sm text-[var(--text-muted)]">{data ? 'No entries in these seven days.' : 'LogMem could not read the activity of this week.'}</p>}
    </Card>
  );
}

const NAME: Record<string, string> = { gauge: 'Plan completion', activity: '7-day activity', breakdown: 'Event mix' };

export function BriefCharts({ store, gauge, week, clients, now }: { store: string; gauge: Gauge; week: Promise<WeekActivity | null>; clients: Promise<string[]>; now: number }) {
  const key = `lm-pulse-order:${store}`;
  const [order, setOrder] = useState<string[]>(DEFAULT_PULSE_ORDER);
  const [held, setHeld] = useState<string | null>(null);
  const [said, setSaid] = useState('');
  const grips = useRef(new Map<string, HTMLButtonElement>());
  const refocus = useRef<string | null>(null);
  useEffect(() => {
    try {
      setOrder(normalizePulseOrder(JSON.parse(localStorage.getItem(key) ?? 'null')));
    } catch {
      setOrder(DEFAULT_PULSE_ORDER);
    }
  }, [key]);
  useEffect(() => {
    // A card that moves in the page can lose the focus, and the next arrow key would then do nothing.
    if (refocus.current) grips.current.get(refocus.current)?.focus();
    refocus.current = null;
  }, [order]);
  const custom = order.some((k, i) => k !== DEFAULT_PULSE_ORDER[i]);

  const move = (next: string[], note: string, focus: string | null) => {
    refocus.current = focus;
    setOrder(next);
    setHeld(null);
    setSaid(note);
    try {
      if (next.every((k, i) => k === DEFAULT_PULSE_ORDER[i])) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(next));
    } catch {
      // The order holds until the next load.
    }
  };
  const pick = (id: string) => {
    if (!held) {
      setHeld(id);
      setSaid(`${NAME[id]} selected. Choose another grip, or use the arrow keys.`);
    } else if (held === id) {
      setHeld(null);
      setSaid(`${NAME[id]} stayed in place.`);
    } else move(reorderKeys(order, held, id), `${NAME[held]} moved.`, held);
  };
  const onKey = (e: KeyboardEvent, id: string) => {
    if (e.key === 'Escape' && held) {
      setHeld(null);
      setSaid('Move cancelled.');
      return;
    }
    const step = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const to = order.indexOf(id) + step;
    if (to >= 0 && to < order.length) move(reorderKeys(order, id, order[to]), `${NAME[id]} moved to place ${to + 1} of ${order.length}.`, id);
  };
  const grip = (id: string) => (
    <button type="button" ref={(el) => { if (el) grips.current.set(id, el); else grips.current.delete(id); }} aria-pressed={held === id} aria-label={`Move ${NAME[id]}`} title="Click two grips to swap, or use the arrow keys" onClick={() => pick(id)} onKeyDown={(e) => onKey(e, id)} className={`lm-grip ${FOCUS}`}><GripVertical aria-hidden="true" className="size-4" /></button>
  );
  const card: Record<string, ReactNode> = {
    gauge: <GaugeCard gauge={gauge} grip={grip('gauge')} />,
    activity: <Suspense fallback={<Loading title="7-day activity" grip={grip('activity')} />}><ActivityCard promise={week} now={now} grip={grip('activity')} /></Suspense>,
    breakdown: <Suspense fallback={<Loading title="Event mix" grip={grip('breakdown')} />}><MixCard promise={week} clients={clients} now={now} grip={grip('breakdown')} /></Suspense>,
  };
  return (
    <section aria-label="Charts" className="space-y-2">
      <div className="grid gap-3.5 lg:grid-cols-3">
        {order.map((id) => <article key={id} data-held={held === id || undefined} className="lm-soft lm-chart">{card[id]}</article>)}
      </div>
      {custom ? <button type="button" onClick={() => move([...DEFAULT_PULSE_ORDER], 'The first order is back.', null)} className={`min-h-[44px] rounded-[var(--radius-sm)] text-sm font-medium text-[var(--link)] underline ${FOCUS}`}>Reset layout</button> : null}
      <p role="status" className="sr-only">{said}</p>
    </section>
  );
}
