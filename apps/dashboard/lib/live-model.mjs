// The live loop for one space, with no React and no DOM, so a test can drive it.
// It reads one number, the space version. Every write to the space raises it.
// When the number changes, the screen refreshes in place.

export const POLL_MS = 4000;
/** The shorter wait while a person uses the page, or just after a change. Each check costs two Clerk calls. */
export const ACTIVE_POLL_MS = 2000;
export const ACTIVE_FOR_MS = 60000;
export const MAX_BACKOFF_MS = 60000;
export const RENEW_MS = 10000;

/** Wait after `fails` misses in a row: 4 s when healthy (2 s when active), then 8, 16, 32 and at most 60 s. */
export function nextDelay(fails, active = false) {
  if (fails > 0) return Math.min(MAX_BACKOFF_MS, POLL_MS * 2 ** Math.min(fails, 10));
  return active ? ACTIVE_POLL_MS : POLL_MS;
}

/** Clerk waits for its script with no limit. A blocked script must not stop the loop for good. */
export function withTimeout(promise, ms = RENEW_MS) {
  let timer;
  const limit = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('timeout')), ms); });
  return Promise.race([promise, limit]).finally(() => clearTimeout(timer));
}

/** Runs `fn` again after a short wait when it throws. The second failure is the answer. */
export async function retryOnce(fn, ms = 250) {
  try {
    return await fn();
  } catch {
    await new Promise((done) => setTimeout(done, ms));
    return fn();
  }
}

/**
 * @param {object} o
 * @param {number} o.rev        version the server rendered this screen with
 * @param {string} [o.build]    build of the code in this tab
 * @param {() => Promise<{rev?: number, build?: string, signedOut?: boolean, refused?: boolean}>} o.read
 * @param {() => Promise<boolean>} o.renew  asks for a fresh sign-in token
 * @param {() => void} o.refresh            re-renders the screen in place
 * @param {(s: 'live'|'reconnecting'|'outdated') => void} [o.onStatus]
 * @param {() => boolean} [o.isHidden]
 * @param {() => boolean} [o.isRefreshing]  true while the last refresh still loads
 * @param {() => boolean} [o.isOpening]    true while the page that the person clicked still loads
 * @param {() => boolean} [o.isStill]       true on a page that shows no live data
 */
export function createLiveLoop({
  rev, build, read, renew, refresh, onStatus = () => {}, isHidden = () => false,
  isRefreshing = () => false, isOpening = () => false, isStill = () => false,
  setTimer = setTimeout, clearTimer = clearTimeout, now = Date.now,
}) {
  let known = rev;
  let fails = 0;
  let timer = null;
  let running = false;
  let busy = false;
  let activeUntil = 0;
  let due = 0;

  function schedule() {
    clearTimer(timer);
    timer = null;
    if (!running) return;
    // A still page shows no live data, so a shorter wait there gives nothing.
    const wait = nextDelay(fails, now() < activeUntil && !isStill());
    due = now() + wait;
    timer = setTimer(check, wait);
  }

  async function check() {
    if (!running || busy) return;
    // A hidden tab sets no timer. wake() checks at once when the person comes back.
    if (isHidden()) return;
    // One refresh at a time. A slow page must not start a second one.
    // A page that opens would also wait for the refresh, and it brings new data itself.
    if (isRefreshing() || isOpening()) return schedule();
    busy = true;
    try {
      let answer = await read();
      if (running && answer.signedOut && (await renew())) answer = await read();
      if (!running) return;
      if (answer.signedOut || answer.refused) {
        // Renewal did not help, or the account is suspended. The server decides what comes next:
        // sign-in, access denied or the suspended page.
        running = false;
        refresh();
        return;
      }
      fails = 0;
      if (build && answer.build && answer.build !== build) {
        // A new version is live. Next.js would reload the document on the next refresh and lose typed
        // text, so stop here and let the person choose when to reload.
        running = false;
        onStatus('outdated');
        return;
      }
      onStatus('live');
      // A still page keeps the old number, so the next live page refreshes once. So does a click during the read.
      if (answer.rev !== known && !isStill() && !isOpening()) {
        known = answer.rev;
        activeUntil = now() + ACTIVE_FOR_MS; // changes often come in groups
        refresh();
      }
    } catch {
      if (!running) return;
      fails += 1;
      onStatus('reconnecting');
    } finally {
      busy = false;
      if (running) schedule();
    }
  }

  return {
    start() { running = true; schedule(); },
    stop() { running = false; clearTimer(timer); timer = null; },
    /** The person used the page. A long wait that already runs gets shorter, never longer. */
    touch() {
      activeUntil = now() + ACTIVE_FOR_MS;
      if (timer !== null && fails === 0 && !busy && !isHidden() && !isStill() && due - now() > ACTIVE_POLL_MS) schedule();
    },
    /** The tab is visible again, or the network is back. */
    wake() { return check(); },
  };
}
