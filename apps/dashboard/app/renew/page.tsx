// Renews an expired sign-in token, then returns to the screen the person asked for.
import { ClerkLoaded } from '@clerk/nextjs';
import { safeRenewTarget } from '../../lib/server/routes.mjs';
import { RenewSession } from './renew-session';

export const dynamic = 'force-dynamic';

export default async function RenewPage({ searchParams }: { searchParams: Promise<{ returnTo?: string }> }) {
  const returnTo = safeRenewTarget((await searchParams).returnTo);
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[var(--bg)] p-4 font-sans text-[var(--text)]">
      <p role="status" className="text-sm">Renewing your sign-in.</p>
      <a href={`/sign-in?returnTo=${encodeURIComponent(returnTo)}`} className="inline-flex min-h-[44px] items-center text-sm text-[var(--link)] underline">
        Sign in again
      </a>
      <ClerkLoaded>
        <RenewSession returnTo={returnTo} />
      </ClerkLoaded>
    </main>
  );
}
