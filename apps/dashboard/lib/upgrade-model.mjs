// The plan a person chose on the pricing page. No server code here: the browser uses it too.
import { upgradeChoice } from './server/routes.mjs';

/** Plans that Square can sell. The others are a request to the LogMem team. */
export const isCheckoutPlan = (plan) => upgradeChoice(`/upgrade/${plan}/monthly`) !== null;

/**
 * @returns {{ plan: string, interval: 'monthly' | 'annual' } | null}
 * The choice in a billing page address, or null. A plan the workspace already has is no upgrade.
 */
export function chosenUpgrade(params, currentPlan) {
  const choice = upgradeChoice(`/upgrade/${params.get('plan')}/${params.get('interval')}`);
  return choice && choice.plan !== currentPlan ? choice : null;
}

export function planPrice(plan, interval) {
  const [usd, every] = interval === 'annual' ? [plan.priceUsdYear, 'year'] : [plan.priceUsdMonth, 'month'];
  return Number.isFinite(usd) ? `$${usd.toLocaleString('en-US')} a ${every}` : 'Price on the checkout page';
}

export function billingHref(space, { plan, interval }) {
  return `/space/${space}/settings?tab=billing&plan=${plan}&interval=${interval}`;
}

/**
 * The workspaces of an upgrade, each with the space whose settings open. Fleet has no plan.
 * Those this person can pay for come first.
 * @param {any[]} workspaces
 * @returns {{ id: string, name: string, plan: string, space: string, canPay: boolean }[]}
 */
export function upgradeTargets(workspaces) {
  return workspaces
    .filter((w) => w.spaces.length && !w.isFleetAdmin)
    .map((w) => ({ id: w.id, name: w.name, plan: w.plan || 'free', space: (w.spaces.find((s) => s.status === 'active') || w.spaces[0]).id, canPay: w.role === 'owner' || w.role === 'admin' }))
    .sort((a, b) => Number(b.canPay) - Number(a.canPay));
}
