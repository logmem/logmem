// The pricing page leads here. It finds the workspace to upgrade, then opens Plan & Billing.
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getPlanCatalog } from '../../../../../../../src/http/billing-plans.mjs';
import { customerRedis } from '../../../../../../../src/http/jail.mjs';
import { listMySpaces, requireSession } from '../../../../../lib/server/auth';
import { SELECT_SPACE_PATH, upgradeChoice } from '../../../../../lib/server/routes.mjs';
import { startOptions } from '../../../../../lib/server/workspace-start.mjs';
import { billingHref, planPrice, upgradeTargets } from '../../../../../lib/upgrade-model.mjs';
import { Gate } from '../../../../../components/ui/gate';
import { CreateWorkspaceForm, NotInvited, PersonalSpaceCard } from '../../../select-space/start-workspace';

export const dynamic = 'force-dynamic';

export default async function UpgradePage({ params }: { params: Promise<{ plan: string; interval: string }> }) {
  const { plan: planId, interval } = await params;
  const path = `/upgrade/${planId}/${interval}`;
  const choice = upgradeChoice(path);
  const plan = choice && getPlanCatalog().plans.find((p) => p.id === choice.plan);
  if (!choice || !plan) redirect(SELECT_SPACE_PATH);

  const { session } = await requireSession(path);
  const [workspaces, { canCreate, hasPersonalSpace }] = await Promise.all([
    listMySpaces(path),
    startOptions(session, { redis: customerRedis(process.env) }),
  ]);
  const targets = upgradeTargets(workspaces);
  const payable = targets.flatMap((t) => (t.manages && t.space ? [{ ...t, space: t.space }] : []));
  const archived = targets.filter((t) => t.manages && !t.space);
  const others = targets.filter((t) => !t.manages);
  if (payable.length === 1 && !hasPersonalSpace) redirect(billingHref(payable[0].space, choice));

  return (
    <Gate wide>
      <div>
        <h1 className="font-heading">Get the {plan.name} plan</h1>
        <p className="lm-gate-text mt-2">
          {planPrice(plan, choice.interval)}. {payable.length ? 'Choose the workspace to upgrade.' : archived.length ? 'A plan needs a workspace with an open space.' : 'A plan belongs to a workspace, so you need one of your own first.'}
        </p>
      </div>
      {payable.length ? (
        <ul className="space-y-2.5">
          {payable.map((t) => (
            <li key={t.id}>
              <Link
                href={billingHref(t.space, choice)}
                className="lm-gate-row"
              >
                <span className="min-w-0 truncate font-semibold">{t.name}</span>
                <span className="shrink-0 text-[13px] text-[var(--text-muted)]">{t.plan === plan.id ? 'Has this plan' : `Now on ${t.plan}`}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
      {archived.length ? (
        <p className="lm-gate-text">
          Every space of {archived.map((t) => t.name).join(', ')} is archived. Restore one, then open this page again.
        </p>
      ) : null}
      {!payable.length && others.length ? (
        <p className="lm-gate-text">
          To upgrade {others.map((t) => t.name).join(', ')}, ask its owner or an admin.
        </p>
      ) : null}
      {hasPersonalSpace ? <PersonalSpaceCard next={path} /> : null}
      {!payable.length && canCreate ? <CreateWorkspaceForm next={path} /> : null}
      {!payable.length && !archived.length && !canCreate && !hasPersonalSpace ? <NotInvited email={session.email || ''} /> : null}
      <Link href={SELECT_SPACE_PATH} className="inline-flex min-h-[44px] items-center text-sm text-[var(--link)] underline">Go to my spaces</Link>
    </Gate>
  );
}
