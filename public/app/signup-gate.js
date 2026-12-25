// signup-gate.js — one story on every public page: invite-only copy while
// hosted signup is closed, live-beta copy while it is open.
//
// The pages are static, so the gate runs in the browser: it asks /api/invites
// for the flag (an anonymous GET answers {open} and never the invite list) and
// rewrites the "invite only" phrases in place. Closed, unknown or a failed
// fetch all keep the static copy, so a page never claims signup is open on a
// hunch.

/** The phrase the public copy uses, and what it becomes when signup is open. */
export const CLOSED_PHRASE = "invite only";
export const OPEN_PHRASE = "open in the live beta";

/** The rewritten text, or the text untouched when signup is closed. */
export function openCopy(text, open) {
  if (!open || typeof text !== "string" || !text.includes(CLOSED_PHRASE)) return text;
  return text.split(CLOSED_PHRASE).join(OPEN_PHRASE);
}

/** Rewrite every text node under root. Skips script and style. */
export function swapInviteCopy(root, open) {
  if (!root || !open) return 0;
  let changed = 0;
  const walk = (node) => {
    if (node.nodeType === 3) {
      const next = openCopy(node.nodeValue, open);
      if (next !== node.nodeValue) {
        node.nodeValue = next;
        changed++;
      }
      return;
    }
    if (node.nodeType !== 1 && node.nodeType !== 9) return; // an element, or the whole document
    const tag = String(node.tagName || "").toUpperCase();
    if (tag === "SCRIPT" || tag === "STYLE") return;
    for (const child of Array.from(node.childNodes || [])) walk(child);
  };
  walk(root);
  return changed;
}

/** true (open), false (closed) or null (could not tell). */
export async function fetchSignupOpen(fetchFn) {
  if (typeof fetchFn !== "function") return null;
  try {
    const res = await fetchFn("/api/invites", { cache: "no-store", credentials: "same-origin" });
    if (!res || !res.ok) return null;
    const body = await res.json();
    return body && body.open === true ? true : body && body.open === false ? false : null;
  } catch {
    return null;
  }
}

/**
 * Show the open or the closed variant of every [data-signup-state] block.
 * Static pages ship with the closed variant visible, so an unknown answer
 * never claims signup is open.
 */
export function applyStateBlocks(root, open) {
  if (!root || typeof open !== "boolean" || typeof root.querySelectorAll !== "function") return 0;
  let changed = 0;
  for (const el of root.querySelectorAll("[data-signup-state]")) {
    const show = el.getAttribute("data-signup-state") === (open ? "open" : "closed");
    if (el.hidden === !show) continue;
    el.hidden = !show;
    changed++;
  }
  return changed;
}

/** Apply the gate to a document. Returns true when the copy was rewritten. */
export async function applySignupGate({ root, fetchFn = globalThis.fetch?.bind(globalThis) } = {}) {
  const open = await fetchSignupOpen(fetchFn);
  if (open === null) return false;
  const phrases = open ? swapInviteCopy(root, open) : 0;
  return phrases + applyStateBlocks(root, open) > 0;
}
