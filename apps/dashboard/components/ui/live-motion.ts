// Moves the rows of a list when a live update changes it, and keeps the place that a person reads. This is the
// only file that animates a live change. The new rows are in the page before a movement starts, so a click
// counts at any time and nothing waits for the end of a movement.
import { CLOSE_MS, ENTER_MS, EXIT_MS, TINT_MS } from '../../lib/live-list-model.mjs';

const TOGETHER_MS = 200;
const TICK_MS = 200;
/** A card bounces a little when it arrives. A row of text does not. */
const CARDS = '.lm-job, .lm-agent-card, .lm-need';
const ROW = '[data-live-row]';
export const LIST = '[data-live-list]';

export const canMove = () =>
  !document.hidden && 'animate' in Element.prototype && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function curve(name: string) {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return CSS.supports('transition-timing-function', value) ? value : 'ease-out';
}

/** The list that a row belongs to. A row can hold a list of its own, such as the jobs of a milestone. */
const listOf = (row: Element) => row.parentElement?.closest(LIST) ?? null;
const owns = (root: Element, row: Element) => {
  const list = listOf(row);
  return !list || list === root || !root.contains(list);
};
/** The rows of this list, without the rows of a list inside it. */
export const rowsIn = (root: Element) => [...root.querySelectorAll<HTMLElement>(ROW)].filter((el) => owns(root, el));
/** The row of this list that holds the element. */
export function rowWith(root: Element, el: Element | null) {
  let row = el?.closest<HTMLElement>(ROW) ?? null;
  while (row && root.contains(row) && !owns(root, row)) row = row.parentElement?.closest<HTMLElement>(ROW) ?? null;
  return row && root.contains(row) ? row : null;
}
export const rowId = (el: HTMLElement) => el.dataset.liveRow!;

const shown = (el: Element) => el.getClientRects().length > 0;
const inView = (r: DOMRect) => r.bottom > 0 && r.top < window.innerHeight && r.height > 0;

/** The movements that run in each list. */
const running = new WeakMap<Element, Animation[]>();

export interface Before {
  rows: Map<string, DOMRect>;
  /** The first lines that the person sees, and their height on the screen. */
  lines: { el: Element; top: number }[];
}

/** What was where, just before React changes the page. */
export function before(root: Element | null): Before | null {
  if (!root || !shown(root)) return null;
  const lines: Before['lines'] = [];
  if (window.scrollY > 0) {
    const page = root.closest('[data-page]') ?? root;
    for (const el of page.querySelectorAll(`${ROW}, h1, h2, h3`)) {
      const r = el.getBoundingClientRect();
      // A line that moves now has no sure place.
      if (r.top < 0 || !inView(r) || el.getAnimations().some((a) => !a.id)) continue;
      lines.push({ el, top: r.top });
      if (lines.length === 5) break;
    }
  }
  return { rows: new Map(rowsIn(root).map((el) => [rowId(el), el.getBoundingClientRect()])), lines };
}

/** The line that the person reads goes back to its height. Chrome does the same, and then nothing is left to do. */
function keepPlace(lines: Before['lines'], leaving: Set<string>) {
  if (!(window.scrollY > 0)) return;
  const line = lines.find(({ el }) => el.isConnected && shown(el) && !(el instanceof HTMLElement && el.dataset.liveRow && leaving.has(el.dataset.liveRow)));
  const by = line ? line.el.getBoundingClientRect().top - line.top : 0;
  if (Math.abs(by) >= 1) window.scrollBy({ top: by, behavior: 'instant' });
}

export interface Change {
  mode: 'none' | 'rows' | 'together';
  added: string[];
  /** Rows that fade now. React removes them after that. */
  leaving: string[];
  /** The data is new, so the place of the person must stay. */
  keep: boolean;
}

/** Just after React changed the page. With `moves` false, another library moves the rows. */
export function after(root: Element | null, was: Before, change: Change, moves = true) {
  if (!root || !shown(root)) return;
  for (const a of running.get(root) ?? []) a.cancel();
  running.delete(root);
  const leaving = new Set(change.leaving);
  if (change.keep) keepPlace(was.lines, leaving);
  if (change.mode === 'none' || !canMove()) return;
  const made: Animation[] = [];
  const run = (el: Element, frames: Keyframe[], options: KeyframeAnimationOptions) => made.push(el.animate(frames, options));
  const text = curve('--ease-standard');
  if (change.mode === 'together') {
    run(root, [{ opacity: 0.35 }, {}], { duration: TOGETHER_MS, easing: text });
  } else {
    const added = new Set(change.added);
    // All places are read first, so the browser computes the layout once.
    const places = rowsIn(root).map((el) => [el, rowId(el), el.getBoundingClientRect()] as const);
    for (const [el, id, now] of places) {
      const old = was.rows.get(id);
      if (added.has(id)) {
        if (!inView(now)) continue;
        const card = el.querySelector(CARDS) ?? (el.matches(CARDS) ? el : null);
        if (moves) run(el, [{ opacity: 0, transform: 'translateY(-10px)' }, {}], { duration: ENTER_MS, easing: card ? curve('--ease-spring') : text });
        // Its id keeps the tint apart from the movements. It is a colour, so a later update does not stop it.
        (card ?? el).animate([{ backgroundColor: 'var(--brand-subtle)' }, {}], { id: 'tint', duration: TINT_MS, easing: 'ease-out' });
      } else if (!moves || !old) continue;
      else if (leaving.has(id)) run(el, [{}, { opacity: 0 }], { duration: EXIT_MS, easing: text, fill: 'forwards' });
      else {
        const x = old.left - now.left;
        const y = old.top - now.top;
        if ((Math.abs(x) >= 1 || Math.abs(y) >= 1) && (inView(now) || inView(old))) run(el, [{ transform: `translate(${x}px, ${y}px)` }, {}], { duration: CLOSE_MS, easing: text });
      }
    }
  }
  if (made.length) running.set(root, made);
}

/** A number slides in from below when it went up, and from above when it went down. */
export function tick(el: Element, up: boolean) {
  if (!canMove() || !inView(el.getBoundingClientRect())) return;
  el.animate([{ opacity: 0, transform: `translateY(${up ? 40 : -40}%)` }, {}], { duration: TICK_MS, easing: curve('--ease-standard') });
}
