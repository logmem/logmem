// The live loop for one space, with no React and no DOM, so a test can drive it.
// It reads one number, the space version. Every write to the space raises it.
// When the number changes, the screen refreshes in place.

export const POLL_MS = 4000;
export const MAX_BACKOFF_MS = 60000;
export const RENEW_MS = 10000;

/** Wait after `fails` misses in a row: 4 s when healthy, then 8, 16, 32 and at most 60 s. */
export function nextDelay(fails) {
  return fails > 0 ? Math.min(MAX_BACKOFF_MS, POLL_MS * 2 ** Math.min(fails, 10)) : POLL_MS;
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
 * @param {() => boolean} [o.isStill]       true on a page that shows no live data
 */
export function createLiveLoop({
  rev, build, read, renew, refresh, onStatus = () => {}, isHidden = () => false,
  isRefreshing = () => false, isStill = () => false,
  setTimer = setTimeout, clearTimer = clearTimeout,
}) {
  let known = rev;
  let fails = 0;
  let timer = null;
  let running = false;
  let busy = false;

  function schedule() {
    clearTimer(timer);
    timer = running ? setTimer(check, nextDelay(fails)) : null;
  }

  async function check() {
    if (!running || busy) return;
    // A hidden tab sets no timer. wake() checks at once when the person comes back.
    if (isHidden()) return;
    // One refresh at a time. A slow page must not start a second one.
    if (isRefreshing()) return schedule();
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
      // A still page keeps the old number, so the next live page refreshes once.
      if (answer.rev !== known && !isStill()) {
        known = answer.rev;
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
    /** The tab is visible again, or the network is back. */
    wake() { return check(); },
  };
}
