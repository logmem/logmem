// What a list shows when its data changes while a person looks at it. Plain rules: no React, no DOM, no clock.
// `order` is what the list draws. `waiting` holds new rows that do not show yet. `gone` holds rows that the
// server dropped and that still show.

/** More changes than this in one update show together, with one fade. */
export const TOGETHER_OVER = 5;
/** A list keeps its rows this long after the last use of the pointer, a finger or the keyboard in it. */
export const AIM_MS = 2000;
/** Waiting rows show by themselves after the person is done for this long. */
export const CALM_MS = 1000;
export const SCROLLED_PX = 200;
export const ENTER_MS = 320;
export const EXIT_MS = 140;
export const CLOSE_MS = 240;
export const TINT_MS = 2000;

const CALM = { reading: false, aiming: false, focused: null };

export const sameIds = (a, b) => a.length === b.length && a.every((id, i) => id === b[i]);

/** @returns {ListState} */
export const first = (ids, at, view) => ({ ids, at, view, order: ids, waiting: [], gone: [] });

/** True while the list does not show what the server sent last. */
export const isHeld = (state) => !sameIds(state.order, state.ids);

/**
 * The rows that the person sees and that still exist. An action on all rows takes only these.
 * @param {ListState} state
 */
export function activeIds(state) {
  const listed = new Set(state.ids);
  return state.order.filter((id) => listed.has(id));
}

/** Puts rows back into a list, each one behind the row that it followed before. */
export function keepIn(order, before, rows) {
  if (!rows.length) return order;
  const extra = new Set(rows);
  const out = order.filter((id) => !extra.has(id));
  const has = new Set(out);
  let prev = null;
  for (const id of before) {
    if (extra.has(id)) out.splice(prev === null ? 0 : out.indexOf(prev) + 1, 0, id);
    else if (!has.has(id)) continue;
    prev = id;
  }
  return out;
}

/**
 * @typedef {{ ids: string[], at: number, view: string, order: string[], waiting: string[], gone: string[] }} ListState
 * @typedef {{ reading: boolean, aiming: boolean, focused: string | null }} Doing  what the person does now
 * @typedef {{ state: ListState, added: string[], left: string[], mode: 'none' | 'rows' | 'together' }} Step
 */

/**
 * @param {ListState} state
 * @param {{ ids: string[], at: number, capped?: boolean }} input
 * @param {'live' | 'person' | 'local'} by
 * @param {Doing} hold
 * @returns {Step}
 */
function step(state, { ids, at, capped = false }, by, hold) {
  const listed = new Set(ids);
  const shown = new Set(state.order);
  const holds = hold.reading || hold.aiming;
  const waited = new Set(state.waiting);
  // A change of the person shows at once. Rows that waited before it still wait.
  const waiting = ids.filter((id) => !shown.has(id) && (by === "live" ? holds : waited.has(id) && (holds || by === "local")));
  const absent = state.order.filter((id) => !listed.has(id));
  const wasGone = new Set(state.gone);
  let gone;
  if (by === "live" && hold.aiming) gone = absent;
  else {
    // A list of fixed length drops its last rows for new ones. While those wait, the last rows stay.
    const pushed = new Set(capped ? absent.slice(0, waiting.length) : []);
    gone = absent.filter((id) => pushed.has(id) || (by === "live" ? id === hold.focused : by === "local" && wasGone.has(id)));
  }
  const hidden = new Set(waiting);
  const order = by === "live" && hold.aiming ? state.order : keepIn(ids.filter((id) => !hidden.has(id)), state.order, gone);
  // Rows that appear without new data come from "Load older" or "Undo", so they just show.
  const added = by === "local" ? [] : order.filter((id) => !shown.has(id));
  const stays = new Set(gone);
  const left = absent.filter((id) => !stays.has(id));
  const count = added.length + left.length;
  const still = by === "local" ? count === 0 : sameIds(order, state.order);
  return {
    state: { ids, at, view: state.view, order, waiting, gone },
    added,
    left,
    mode: still ? "none" : count > TOGETHER_OVER ? "together" : "rows",
  };
}

/**
 * @param {ListState} state
 * @param {{ ids: string[], at: number, view: string, capped?: boolean }} input
 * @param {'live' | 'person'} by who asked for this data. The same `at` means a change on this screen only.
 * @param {Doing} hold
 * @returns {Step}
 */
export function next(state, input, by, hold) {
  if (input.view !== state.view) return { state: first(input.ids, input.at, input.view), added: [], left: [], mode: "none" };
  return step(state, input, input.at === state.at ? "local" : by, hold);
}

/**
 * Shows all that waits. Only the row with the focus can stay longer.
 * @param {ListState} state
 * @param {string | null} [focused]
 */
export const release = (state, focused = null) => step(state, { ids: state.ids, at: state.at }, "live", { ...CALM, focused });

export const newLabel = (n) => `${n > 99 ? "99+" : n} new`;
