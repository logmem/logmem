// How a page change moves. No React and no DOM, so a test can run it.
import { outlineOf } from './page-outline.mjs';

/** The time of one move. Each movement ends in 420 ms at most, and all the rows together count as one. */
export const MOVE_MS = 320;
export const ROW_MS = 140;
export const ROW_STEP_MS = 40;
export const ROWS_IN_TURN = 8;
/** A title travels back to its row only if the list shows this soon. Later, the eye has left it. */
export const BACK_TRAVEL_MS = 300;

const partsOf = (address) => address.split(/[?#]/)[0].split('/').filter(Boolean);

/** Where a move goes: to a page in this one, to the page around it, or to a page beside it. */
export function moveOf(from, to) {
  const a = partsOf(from);
  const b = partsOf(to);
  if (a[1] !== b[1] || a.length === b.length) return 'across';
  return b.length > a.length ? 'deeper' : 'back';
}

/** The first rows wait for their turn. The rest arrive together with the last of them. */
export const rowDelay = (index) => Math.min(index, ROWS_IN_TURN - 1) * ROW_STEP_MS;

/** The offset and the scale that put an element at `to` on the place and the font size of `from`. */
export const travelOf = (from, to) => ({ x: from.left - to.left, y: from.top - to.top, scale: from.size / to.size });

/** The path of a record, which names its title. Null for another page, and for a link to a part of a page. */
export function titleKey(href) {
  if (href.includes('#')) return null;
  const path = href.split('?')[0];
  return outlineOf(path)?.kind === 'record' ? path : null;
}
