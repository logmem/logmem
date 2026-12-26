// Opens a Square checkout for a workspace. Prices, plans and the payment link come from src/http/square.mjs,
// which the vanilla dashboard also uses. No card detail ever reaches LogMem.
import { isSuspendedSafe } from '../../../../src/http/admin-roles.mjs';
import { createSquareCheckoutLink } from '../../../../src/http/square.mjs';
import { readWorkspace, WorkspaceError } from '../../../../src/http/workspaces.mjs';

/** A second checkout would add a second subscription: nothing cancels the first one. */
export function paysForPlan(w) {
  return Boolean(w.externalSubscriptionId || w.externalCustomerId) && (w.plan || 'free') !== 'free' && w.billingStatus !== 'canceled';
}

/** `viewer` must hold manage-members, the same right that the other billing changes need. */
export async function openCheckout(viewer, session, body, origin, deps) {
  if (viewer.isFleetAdmin) throw new WorkspaceError('no_plan', 400);
  if (await isSuspendedSafe(viewer.userId, deps.redis)) throw new WorkspaceError('account_suspended', 403);
  if (typeof body.requestId !== 'string' || !/^[A-Za-z0-9-]{8,45}$/.test(body.requestId)) throw new WorkspaceError('invalid_request');
  if (paysForPlan((await readWorkspace(deps.redis, viewer.workspaceId)).w)) throw new WorkspaceError('already_subscribed', 409);
  const { url } = await createSquareCheckoutLink(
    {
      workspaceId: viewer.workspaceId,
      userId: viewer.userId,
      email: (typeof body.email === 'string' && body.email.slice(0, 254)) || session.email || null,
      plan: body.plan,
      interval: body.interval,
      origin,
      idempotencyKey: body.requestId,
      returnPath: `/space/${viewer.spaceId}/settings?tab=billing&checkout=${encodeURIComponent(String(body.plan).toLowerCase())}`,
    },
    deps,
  );
  return { url };
}

/** The status and code to send for an error of openCheckout, or null for a server fault. */
export function checkoutRefusal(error) {
  if (error?.name === 'SuspensionStoreError') return { status: 503, body: { error: 'backend_unavailable' } };
  return Number.isInteger(error?.status) && typeof error?.code === 'string' ? { status: error.status, body: { error: error.code } } : null;
}
