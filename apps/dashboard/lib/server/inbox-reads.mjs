// The reads of the Inbox, without React or the session, so the tests can run them on a real store.
// It reads what the Inbox shows and no more. The Brief and the audit page read plans, run slots and the scorecard.
import { createStore } from '../../../../src/core/store.mjs';
import { agentsNow, auditView, buildView, needsView } from '../../../../src/http/view.mjs';
import { readOnly } from '../../../../src/lib/read-only.mjs';

const PAGE_LIMIT = 200;
const ARCHIVE_WINDOW = 120;

/**
 * Four settled results in this order: open requests, agents with the tasks and reviews, decisions, recent entries.
 * One failed read never hides the others.
 */
export function readInbox(redis, namespace, { person, now }) {
  const store = createStore(readOnly(redis), { space: namespace });
  return Promise.allSettled([
    auditView(store, redis, namespace, { limit: PAGE_LIMIT }, now, { pendingOnly: true }),
    Promise.all([
      agentsNow(store, { now }),
      // The decisions come from their own read below.
      needsView(store, readOnly(redis), namespace, { person, withDecisions: false }),
    ]).then(([agents, needs]) => ({ agents, needs: needs.items })),
    buildView(redis, namespace, 'decisions', { person }, now),
    buildView(redis, namespace, 'log', { limit: ARCHIVE_WINDOW, person }, now),
  ]);
}
