'use client';

// A list that shows what changed while a person looks at it. The rules are in lib/live-list-model.mjs and the
// movement is in live-motion.ts. LiveHold knows what the person does, so new rows can wait.
import { Component, createContext, Fragment, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, useTransition } from 'react';
import type React from 'react';
import { activeIds, AIM_MS, CALM_MS, EXIT_MS, SCROLLED_PX, first, isHeld, keepIn, next, release, sameIds } from '../../lib/live-list-model.mjs';
import { after, before, canMove, LIST, rowId, rowsIn, rowWith, type Before, type Change } from './live-motion';

type Who = 'live' | 'person';
interface Held { root: () => Element | null; waiting: string[]; held: boolean; release: (focused: string | null) => void }

/** A field that holds text. A checkbox or a button does not. */
const FIELD = 'input:not([type="checkbox"], [type="radio"], [type="button"], [type="submit"], [type="reset"], [type="file"], [type="range"]), textarea, select, [contenteditable="true"]';
const OVER = 'dialog[open], [aria-modal="true"], [role="menu"]';
const TICK_MS = 250;

/** What the person does now. Nothing here renders, except the number of rows that wait. */
class HoldStore {
  /** The person asked for the data that arrives next. */
  person = false;
  private lists = new Map<string, Held>();
  private used = new WeakMap<Element, number>();
  private readAt = 0;
  private point = '';
  private timer: ReturnType<typeof setInterval> | undefined;
  private watchers = new Set<() => void>();
  private count = 0;

  reading() {
    return window.scrollY > SCROLLED_PX || Boolean(document.activeElement?.matches(FIELD)) || Boolean(document.querySelector(OVER));
  }

  aiming(root: Element | null) {
    return Boolean(root) && Date.now() - (this.used.get(root!) ?? 0) < AIM_MS;
  }

  focused(root: Element | null) {
    const row = root && rowWith(root, document.activeElement);
    return row ? rowId(row) : null;
  }

  now(root: Element | null) {
    return { reading: this.reading(), aiming: this.aiming(root), focused: this.focused(root) };
  }

  put(id: string, entry: Held) {
    this.lists.set(id, entry);
    if (entry.held && !this.timer) this.timer = setInterval(this.tick, TICK_MS);
    if (entry.held && this.reading()) this.readAt = Date.now();
    this.tell();
  }

  drop(id: string) {
    this.lists.delete(id);
    this.tell();
  }

  /** Lists catch up when the person is done. It runs only while a list holds something back. */
  private tick = () => {
    if (this.reading()) this.readAt = Date.now();
    const calm = Date.now() - this.readAt >= CALM_MS;
    for (const entry of [...this.lists.values()]) {
      const root = entry.root();
      if (entry.held && calm && !this.aiming(root)) entry.release(this.focused(root));
    }
    if (![...this.lists.values()].some((l) => l.held)) {
      clearInterval(this.timer);
      this.timer = undefined;
    }
    this.tell();
  };

  /** Shows all waiting rows, and goes to the first one. */
  showAll = () => {
    const waiting = [...this.lists.values()].filter((l) => l.waiting.length);
    const wanted = waiting.map((l) => [l.root, new Set(l.waiting)] as const);
    for (const entry of waiting) entry.release(null);
    requestAnimationFrame(() => {
      const rows = wanted.flatMap(([root, ids]) => (root() ? rowsIn(root()!).filter((el) => ids.has(rowId(el)) && el.getClientRects().length) : []));
      rows.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
      if (!rows[0]) return;
      rows[0].scrollIntoView({ block: 'center', behavior: 'instant' });
      // The row itself gets the focus, not a button in it: a second Enter must not save an answer.
      rows[0].tabIndex = -1;
      rows[0].focus({ preventScroll: true });
    });
  };

  watch = (fn: () => void) => {
    this.watchers.add(fn);
    return () => void this.watchers.delete(fn);
  };

  waiting = () => this.count;

  private tell() {
    // Rows that wait only for the pointer come by themselves in 2 seconds, so they need no button.
    const n = [...this.lists.values()].reduce((sum, l) => sum + (l.root()?.getClientRects().length ? l.waiting.length : 0), 0);
    const count = n && (this.reading() || Date.now() - this.readAt < CALM_MS) ? n : 0;
    if (count === this.count) return;
    this.count = count;
    for (const fn of this.watchers) fn();
  }

  listen() {
    const use = (target: EventTarget | null) => {
      // The lists around it stay still too, or the row would move with them.
      for (let list = target instanceof Element ? target.closest(LIST) : null; list; list = list.parentElement?.closest(LIST) ?? null) this.used.set(list, Date.now());
    };
    const point = (e: PointerEvent) => {
      // The browser repeats the last place when the page moves under a pointer that rests.
      const at = `${e.clientX},${e.clientY}`;
      if (e.type === 'pointermove' && at === this.point) return;
      this.point = at;
      use(e.target);
    };
    const touch = (e: Event) => use(e.target);
    // The Inbox keys act on the marked item, which has no focus.
    const key = (e: KeyboardEvent) => use(e.target instanceof Element && e.target.closest(LIST) ? e.target : document.querySelector('[data-kb-active]'));
    const options = { passive: true, capture: true };
    window.addEventListener('pointermove', point, options);
    window.addEventListener('pointerdown', point, options);
    window.addEventListener('touchmove', touch, options);
    window.addEventListener('keydown', key, options);
    return () => {
      window.removeEventListener('pointermove', point, options);
      window.removeEventListener('pointerdown', point, options);
      window.removeEventListener('touchmove', touch, options);
      window.removeEventListener('keydown', key, options);
      clearInterval(this.timer);
      this.timer = undefined;
    };
  }
}

const Context = createContext<{ store: HoldStore; byPerson: (fn: () => void) => void } | null>(null);

export function LiveHold({ children }: { children: React.ReactNode }) {
  const [store] = useState(() => new HoldStore());
  const [pending, start] = useTransition();
  useEffect(() => store.listen(), [store]);
  // The data that the person asked for is on screen when the transition ends.
  useEffect(() => {
    if (!pending) store.person = false;
  }, [pending, store]);
  const [value] = useState(() => ({
    store,
    byPerson: (fn: () => void) => {
      store.person = true;
      start(fn);
    },
  }));
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

const never = () => () => {};
const none = () => 0;

export function useLiveHold() {
  const hold = useContext(Context);
  return {
    waiting: useSyncExternalStore(hold?.store.watch ?? never, hold?.store.waiting ?? none, none),
    showAll: hold?.store.showAll ?? (() => {}),
    /** Runs a refresh that the person caused. What it brings never waits. */
    byPerson: hold?.byPerson ?? ((fn: () => void) => fn()),
  };
}

export interface LiveOptions<T> {
  /** The server time of the data. The same time means that the person changed the list on this screen. */
  at: number;
  /** The filters and the page. Another view is another list, so nothing moves. */
  view?: string;
  /** The list has a fixed length, so a new row pushes out the last one. */
  capped?: boolean;
  /** The rows keep what they show while the person uses the list. For a board, where a card can change its column. */
  freeze?: boolean;
  /** What else a row can change on this screen, such as its column. */
  mark?: (item: T) => string;
  /** False when another library moves the rows. */
  moves?: boolean;
}

type State = ReturnType<typeof first>;
interface Live {
  state: State;
  sig: string;
  /** The rows on screen. Rows that fade are still in it. */
  drawn: string[];
  change: Change;
  /** Goes up with each change, so the movement runs once. */
  n: number;
  frozen: boolean;
}

const STILL: Change = { mode: 'none', added: [], leaving: [], keep: false };

/** The rows that a list draws now. Put `data-live-row={id}` on each one, and wrap the list in LiveMotion. */
export function useLiveRows<T>(items: T[], idOf: (item: T) => string, { at, view = '', capped = false, freeze = false, mark, moves = true }: LiveOptions<T>) {
  const store = useContext(Context)?.store;
  const listId = useId();
  const root = useRef<HTMLElement | null>(null);
  /** The rows of the last render, for a row that the server no longer sends. */
  const last = useRef(new Map<string, T>());
  const ids = [...new Set(items.map(idOf))];
  const sig = mark ? items.map(mark).join('\n') : '';
  const [saved, setLive] = useState<Live>(() => ({ state: first(ids, at, view), sig, drawn: ids, change: STILL, n: 0, frozen: false }));

  const settle = (was: Live, r: ReturnType<typeof next>, more: { sig: string; keep: boolean; frozen: boolean }): Live => {
    const leaving = moves && r.mode === 'rows' && canMove() ? r.left : [];
    return {
      state: r.state,
      sig: more.sig,
      drawn: keepIn(r.state.order, was.drawn, leaving),
      change: { mode: r.mode, added: r.added, leaving, keep: more.keep },
      n: was.n + 1,
      frozen: more.frozen,
    };
  };

  let live = saved;
  if (at !== live.state.at || view !== live.state.view || sig !== live.sig || !sameIds(ids, live.state.ids)) {
    const fresh = at !== live.state.at && view === live.state.view;
    const by: Who = store?.person ? 'person' : 'live';
    // A list that is not on the page yet has nothing to hold still.
    const hold = store && root.current ? store.now(root.current) : { reading: false, aiming: false, focused: null };
    live = settle(live, next(live.state, { ids, at, view, capped }, by, hold), { sig, keep: fresh, frozen: freeze && fresh && by === 'live' && hold.aiming });
    setLive(live);
  }

  const [rows, active] = useMemo(() => {
    const current = new Map(items.map((item) => [idOf(item), item]));
    const pick = (ids: string[]) => ids.flatMap((id) => {
      const item = (live.frozen ? last.current.get(id) : undefined) ?? current.get(id) ?? last.current.get(id);
      return item === undefined ? [] : [item];
    });
    return [pick(live.drawn), pick(activeIds(live.state))];
    // `idOf` is the same rule in each render.
  }, [items, live]);

  useLayoutEffect(() => {
    last.current = new Map(rows.map((item) => [idOf(item), item]));
    if (root.current) root.current.dataset.liveList = '';
  });

  const { n } = live;
  const held = live.frozen || isHeld(live.state);
  useLayoutEffect(() => {
    store?.put(listId, {
      root: () => root.current,
      waiting: live.state.waiting,
      held,
      release: (focused) =>
        setLive((was) => {
          const r = release(was.state, focused);
          return was.frozen || !sameIds(r.state.order, was.state.order) ? settle(was, r, { sig: was.sig, keep: true, frozen: false }) : was;
        }),
    });
    // `n` stands for all of `live`.
  }, [store, listId, n, held]);
  useEffect(() => () => store?.drop(listId), [store, listId]);

  // The rows that fade go, and then the others close the gap.
  const fading = live.change.leaving.length > 0;
  useEffect(() => {
    if (!fading) return;
    const timer = setTimeout(
      () => setLive((was) => (was.n === n ? { ...was, drawn: was.state.order, change: { mode: 'rows', added: [], leaving: [], keep: true }, n: n + 1 } : was)),
      EXIT_MS,
    );
    return () => clearTimeout(timer);
  }, [fading, n]);

  return {
    rows,
    /** The rows without the ones that are gone. Use these for an action on all rows. */
    active,
    /** For LiveMotion. */
    motion: { root, n, change: live.change, moves, ended: [...live.change.leaving, ...(capped || freeze ? [] : live.state.gone)] },
  };
}

interface MotionProps {
  motion: ReturnType<typeof useLiveRows>['motion'];
  /** The ids of the children, for rows that do not carry their own. */
  ids?: string[];
  children: React.ReactNode;
}

/** Reads the places of the rows before React changes the page, and moves them after. Only a class can do that. */
export class LiveMotion extends Component<MotionProps> {
  getSnapshotBeforeUpdate(prev: MotionProps): Before | null {
    const { n, root } = this.props.motion;
    return n === prev.motion.n ? null : before(root.current);
  }

  componentDidMount() {
    this.name();
  }

  componentDidUpdate(_prev: MotionProps, _state: unknown, was: Before | null) {
    this.name();
    const { root, change, moves, ended } = this.props.motion;
    const over = new Set(ended);
    for (const el of root.current ? rowsIn(root.current) : []) {
      const done = over.has(rowId(el));
      if (done === el.hasAttribute('data-gone') && !done) continue;
      el.toggleAttribute('data-gone', done);
      // `inert` would take the focus away, so a row that has it stays as it is.
      el.inert = done && !el.contains(document.activeElement);
    }
    if (was) after(root.current, was, change, moves);
  }

  /** Writes the id of each row on its element. */
  private name() {
    const { ids, motion } = this.props;
    if (!ids || !motion.root.current) return;
    [...motion.root.current.children].forEach((el, i) => {
      if (el instanceof HTMLElement && ids[i] !== undefined && el.dataset.liveRow !== ids[i]) el.dataset.liveRow = ids[i];
    });
  }

  render() {
    return this.props.children;
  }
}

interface LiveListProps extends Omit<React.HTMLAttributes<HTMLElement>, 'children'>, Pick<LiveOptions<unknown>, 'at' | 'view' | 'capped'> {
  as?: 'ul' | 'ol' | 'tbody';
  /** The id of each child, in the same order. Each child is one element. */
  ids: string[];
  children: React.ReactNode[];
}

/** A list of rows that are ready to draw. A row that the server drops keeps its last look while it leaves. */
export function LiveList({ as: Tag = 'ul', ids, at, view, capped, children, ...props }: LiveListProps) {
  const { rows, motion } = useLiveRows(ids.map((id, i) => ({ id, node: children[i] })), (row) => row.id, { at, view, capped });
  return (
    <LiveMotion motion={motion} ids={rows.map((row) => row.id)}>
      <Tag ref={motion.root as React.RefObject<never>} {...props}>
        {rows.map((row) => <Fragment key={row.id}>{row.node}</Fragment>)}
      </Tag>
    </LiveMotion>
  );
}
