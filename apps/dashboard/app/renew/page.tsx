// Renews an expired sign-in token, then returns to the screen the person asked for.
import { ClerkLoaded } from '@clerk/nextjs';
import { Gate } from '../../components/ui/gate';
import { ACTION_BUTTON } from '../(workspace)/space/[space]/components/action-button';
import { safeRenewTarget } from '../../lib/server/routes.mjs';
import { RenewSession } from './renew-session';

export const dynamic = 'force-dynamic';

export default async function RenewPage({ searchParams }: { searchParams: Promise<{ returnTo?: string }> }) {
  const returnTo = safeRenewTarget((await searchParams).returnTo);
  return (
    <Gate>
      <div role="status"><h1 className="font-heading">Renewing your sign-in.</h1></div>
      <a href={`/sign-in?returnTo=${encodeURIComponent(returnTo)}`} className={`${ACTION_BUTTON} self-start`}>
        Sign in again
      </a>
      <ClerkLoaded>
        <RenewSession returnTo={returnTo} />
      </ClerkLoaded>
    </Gate>
  );
}
