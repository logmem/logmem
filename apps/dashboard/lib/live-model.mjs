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

/**
 * @param {object} o
 * @param {number} o.rev        version the server rendered this screen with
 * @param {() => Promise<{rev?: number, signedOut?: boolean}>} o.read
 * @param {() => Promise<boolean>} o.renew  asks for a fresh sign-in token
 * @param {() => void} o.refresh            re-renders the screen in place
 * @param {(s: 'live'|'reconnecting') => void} [o.onStatus]
 * @param {() => boolean} [o.isHidden]
 */
export function createLiveLoop({
  rev, read, renew, refresh, onStatus = () => {}, isHidden = () => false,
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
    busy = true;
    try {
      let answer = await read();
      if (running && answer.signedOut && (await renew())) answer = await read();
      if (!running) return;
      if (answer.signedOut) {
        // Renewal did not help. The server decides what comes next: sign-in or access denied.
        running = false;
        refresh();
        return;
      }
      fails = 0;
      onStatus('live');
      if (answer.rev !== known) {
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
