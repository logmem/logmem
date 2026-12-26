// Browser side of the space actions: send one, and say what happened in plain words. No React.
import { shortName } from './inbox-model.mjs';

const INTENT = { decide: 'decide', create_key: 'agent-keys', revoke_key: 'agent-keys', disconnect_app: 'connections' };
const TIMEOUT_MS = 30_000;

const CODE_TEXT = {
  account_suspended: 'This account is suspended.',
  not_found: 'Your access changed, or this item is gone. Reload the page.',
  forbidden: 'Your role cannot do this.',
  request_not_allowed: 'The browser blocked this request. Reload the page and try again.',
  reload_required: 'Reload the page to read the current action, then answer it.',
  bad_agent_id: 'Use 1 to 64 letters, numbers, dots, dashes or underscores. Start with a letter or number.',
  connection_limit: 'This workspace has 20 keys, which is the limit. Revoke one first.',
  connection_rate_limit: 'You made 20 keys in the last hour. Try again later.',
  update_conflict: 'The workspace changed at the same time. Try again.',
  invalid_job: 'Write a title of 1 to 120 characters.',
  backend_unavailable: 'LogMem storage did not answer. Try again in a minute.',
  misconfigured: 'Decisions are off on this server. Ask the person who runs LogMem.',
};

export class ActionError extends Error {
  constructor(message, { status = 0, code = '', unknown = false } = {}) {
    super(message);
    this.name = 'ActionError';
    this.status = status;
    this.code = code;
    /** True when the write may have been saved, because no answer came back. */
    this.unknown = unknown;
  }
}

/**
 * Send one action. Resolves with the server's answer, or throws an ActionError with text to show.
 * `renew` gets a new sign-in token. A redirect means the access check refused before any write, so
 * one more try is safe.
 */
export async function sendAction(space, op, fields = {}, { fetch: send = fetch, renew = async () => {}, timeoutMs = TIMEOUT_MS } = {}) {
  const post = async () => {
    try {
      return await send(`/api/space/${encodeURIComponent(space)}/actions`, {
        method: 'POST',
        redirect: 'manual',
        // A write that has started must finish when the person leaves the page.
        keepalive: true,
        headers: { 'Content-Type': 'application/json', 'X-LogMem-Intent': INTENT[op] || 'work' },
        body: JSON.stringify({ ...fields, op }),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch {
      throw new ActionError('No answer from LogMem. Check whether the change is there before you try again.', { unknown: true });
    }
  };
  let res = await post();
  if (res.type === 'opaqueredirect') {
    await Promise.resolve(renew()).catch(() => {});
    res = await post();
  }
  if (res.type === 'opaqueredirect') throw new ActionError('Sign in again, or ask a workspace owner for access.', { status: 401 });
  const body = await res.json().catch(() => null);
  if (res.ok && body) return body;
  const text = CODE_TEXT[body?.error] || CODE_TEXT[body?.code] || (body?.code === 'delivery_pending' && String(body.error)) || (body?.error && res.status < 500 ? String(body.error) : `LogMem had a problem${body?.ref ? ` (ref ${body.ref})` : ''}. Try again.`);
  throw new ActionError(text, { status: res.status, code: body?.code || '' });
}

/** Why this person cannot answer the decision, or null when they can. The server checks again. */
export function decisionLock(ask, { person, canApprove }) {
  if (!canApprove) return 'Your role cannot answer decisions in this space.';
  if (ask.to && ask.to !== person) {
    const name = shortName(ask.to);
    // An account id tells the reader nothing.
    return name.startsWith('user_') ? 'Another person must answer this decision.' : `Only ${name} can answer this decision.`;
  }
  if (ask.by === person) return 'You asked for this decision. A different person must answer it.';
  return null;
}

/** Why Approve is off for this decision, or null. */
export function approveProblem(ask) {
  if (!ask.ask_digest) return 'Reload the page to read the current action, then answer it.';
  if (!String(ask.payload?.action || '').trim()) return 'The agent must give the exact action before you can approve.';
  return null;
}

/** The one action that fits a blocked job: unblock it, nudge someone, or nothing here. */
export function blockedJobAction(job) {
  if (job.stage !== 'blocked') return null;
  // An answer in the Inbox unblocks these.
  if (job.blockedType === 'decision' || job.blockedType === 'task') return null;
  if (job.blockedType === 'agent') return { op: 'nudge', agent: shortName(job.blockedRef) === 'unknown' ? undefined : shortName(job.blockedRef), label: 'Nudge' };
  // Only an agent can get a nudge. With no agent to ask, a person says why the job can move.
  if (job.blockedType || !job.owner || job.ownerIsPerson) return { op: 'unblock', label: 'Unblock' };
  return { op: 'nudge', label: 'Ask owner why' };
}
