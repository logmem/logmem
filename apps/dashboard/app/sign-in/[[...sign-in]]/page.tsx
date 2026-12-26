// Sign-in uses Clerk's prebuilt component, styled by the provider in app/layout.tsx.
// Access is invite-only, so no sign-up link is shown.
import { Suspense } from 'react';
import { SignIn } from '@clerk/nextjs';
import { AfterStart } from '../../../components/after-start';
import { Logo } from '../../../components/logo';
import { INVITE_PATH, safeRenewTarget } from '../../../lib/server/routes.mjs';

export const dynamic = 'force-dynamic';

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ returnTo?: string }>;
}) {
  const returnTo = safeRenewTarget((await searchParams).returnTo || '/select-space');
  return (
    <main className="min-h-screen flex flex-col items-center justify-center gap-6 bg-[var(--bg)] text-[var(--text)] p-4">
      <div className="text-center">
        <h1 className="flex justify-center"><Logo className="h-8 w-auto" /></h1>
        <p className="text-sm text-[var(--text-muted)]">Shared memory for autonomous agent teams</p>
      </div>
      {/* Catch-all Clerk pages read the URL, so they sit in a Suspense boundary. */}
      <Suspense>
        <AfterStart>
          <SignIn routing="path" path="/sign-in" forceRedirectUrl={returnTo} signUpForceRedirectUrl={returnTo} />
        </AfterStart>
      </Suspense>
      <p className="text-xs text-[var(--text-muted)]">
        {returnTo === INVITE_PATH
          ? 'To accept your invitation, use the email address it was sent to.'
          : 'Need an invitation? Contact your workspace administrator.'}
      </p>
    </main>
  );
}
