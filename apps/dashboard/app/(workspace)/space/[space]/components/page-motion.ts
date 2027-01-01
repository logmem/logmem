// Moves the real elements of a page when it opens. No overlay, so a click works at any time. The new page is
// on screen before a movement starts, and nothing waits for the end of one.
import { MOVE_MS, ROW_MS, rowDelay, travelOf } from '../../../../../lib/motion-model.mjs';

export type Move = 'across' | 'deeper' | 'back';
/** The place of a title on the screen, and its font size. */
export interface Box { left: number; top: number; size: number }

const FADE_MS = 200;
/** Where the content comes from, in px, and where the landscape comes from, in %. */
const FROM: Record<Move, { content: string; picture: [number, number] }> = {
  across: { content: 'translateY(8px)', picture: [0, -4] },
  deeper: { content: 'translateX(24px)', picture: [-4, -4] },
  back: { content: 'translateX(-24px)', picture: [4, -4] },
};
/** A card bounces a little. A row of text does not. */
const CARDS = '.lm-job, .lm-agent-card, .lm-need, .lm-stat-tile';
const ROWS = `${CARDS}, .lm-item, .lm-log-row, tbody > tr`;

const running = new Set<Animation>();

export const canMove = () =>
  !document.hidden && 'animate' in Element.prototype && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function curve(name: string) {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return CSS.supports('transition-timing-function', value) ? value : 'ease-out';
}

/** Without `to`, the element ends where the page puts it. */
function run(el: Element, from: Keyframe, options: KeyframeAnimationOptions, elapsed = 0, to: Keyframe = {}) {
  const animation = el.animate([from, to], options);
  if (elapsed) animation.currentTime = elapsed;
  running.add(animation);
  animation.onfinish = animation.oncancel = () => running.delete(animation);
}

export function stopMoves() {
  for (const animation of [...running]) animation.cancel();
}

const shown = (el: Element) => el.getClientRects().length > 0;
const inView = (el: Element) => {
  const { top, bottom } = el.getBoundingClientRect();
  return shown(el) && bottom > 0 && top < window.innerHeight;
};
export const heading = (root: ParentNode) => [...root.querySelectorAll<HTMLElement>('h1')].find(shown) ?? null;

export function boxOf(el: HTMLElement): Box {
  const { left, top } = el.getBoundingClientRect();
  return { left, top, size: parseFloat(getComputedStyle(el).fontSize) };
}

/** The title of a record in a list: the one in the row of `near`, or else the first one on the page. */
export function findTitle(root: ParentNode, key: string, near?: Element): HTMLElement | null {
  const mark = `[data-title="${CSS.escape(key)}"]`;
  const row = near?.closest('li, tr, article');
  const own = row ? [...row.querySelectorAll<HTMLElement>(mark)].find(shown) : null;
  return own ?? [...root.querySelectorAll<HTMLElement>(mark)].find(shown) ?? null;
}

/** Brings an element from another place on the screen to its own place. */
export function travel(el: HTMLElement, from: Box, elapsed = 0) {
  if (!canMove() || elapsed >= MOVE_MS || !inView(el) || from.top < 0 || from.top > window.innerHeight) return;
  const { x, y, scale } = travelOf(from, boxOf(el));
  // Above the cards that it passes. The title of a page is positioned for this, see .lm-band-title.
  const keep = { transformOrigin: '0 0', zIndex: 1 };
  run(el, { ...keep, transform: `translate(${x}px, ${y}px) scale(${scale})` }, { duration: MOVE_MS, easing: curve('--ease-carry') }, elapsed, { ...keep, transform: 'none' });
}

/** The content comes in and the landscape settles. The title stays, so there is one fixed point.
 *  The part with `title` in it does not fade, so a title stays solid on its way. True while the content moves. */
export function openPage(root: HTMLElement, move: Move, elapsed = 0, title?: Element | null) {
  stopMoves();
  if (!canMove() || elapsed >= MOVE_MS) return false;
  const options = { duration: MOVE_MS, easing: curve('--ease-standard') };
  const band = [...root.querySelectorAll<HTMLElement>('.lm-band')].find(shown);
  const content = band ? [...band.parentElement!.children].slice([...band.parentElement!.children].indexOf(band) + 1) : [...root.children];
  for (const el of content) if (inView(el)) run(el, { opacity: title && el.contains(title) ? 1 : 0.35, transform: FROM[move].content }, options, elapsed);
  if (!band) return true;
  const places = getComputedStyle(band).backgroundPosition.split(', ');
  const [x, y] = places.at(-1)!.split(' ').map(parseFloat);
  const [dx, dy] = FROM[move].picture;
  places[places.length - 1] = `${x + dx}% ${y + dy}%`;
  run(band, { backgroundPosition: places.join(', ') }, options, elapsed);
  return true;
}

/** Real content takes the place of grey bars. What the outline already said does not fade. Content that still
 *  moves has its own fade, and rows have theirs. */
export function fadeIn(page: HTMLElement, known: { title: string; sub?: string }, moving: boolean) {
  if (!canMove()) return;
  const band = [...page.querySelectorAll<HTMLElement>('.lm-band')].find(shown);
  const parts = band
    ? [...band.querySelectorAll('.lm-band-main > *, .lm-band-top, .lm-band-aside, .lm-band-actions'), ...(moving ? [] : [...band.parentElement!.children].filter((el) => el !== band && !el.querySelector(ROWS) && !el.matches(ROWS)))]
    : moving ? [] : [...page.children];
  for (const el of parts) {
    const text = el.querySelector('h1')?.textContent ?? el.textContent;
    if (inView(el) && text !== known.title && text !== known.sub) run(el, { opacity: 0.35 }, { duration: FADE_MS, easing: curve('--ease-standard') });
  }
}

/** The rows in view arrive one by one. The row of a title that travels is there at once. The caller runs this
 *  only when a person opens a page. */
export function arriveRows(page: HTMLElement, title?: Element | null) {
  if (!canMove()) return;
  const rows = [...page.querySelectorAll(ROWS)].filter((el) => inView(el) && !el.parentElement?.closest(ROWS) && !(title && el.contains(title)));
  const text = curve('--ease-standard');
  const card = curve('--ease-spring');
  rows.forEach((el, i) => run(el, { opacity: 0, transform: 'translateY(8px)' }, { duration: ROW_MS, delay: rowDelay(i), fill: 'backwards', easing: el.matches(CARDS) ? card : text }));
}
