'use client';

import { useEffect, useRef } from 'react';
import Link from 'next/link';
import { Gate } from '../components/ui/gate';
import { ACTION_BUTTON, MAIN_BUTTON } from './(workspace)/space/[space]/components/action-button';

// Error boundary for the whole dashboard. lib/server/auth.ts throws on a Clerk,
// storage or configuration failure so that a failure is never shown as
// "signed out" or "no access". This screen is where those errors land.
// It shows no error detail: the message can name internal configuration.

export default function DashboardError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  // One retry by itself. A short failure during a live refresh then recovers with no click.
  const again = useRef(retry);
  useEffect(() => {
    const timer = setTimeout(() => again.current(), 5000);
    return () => clearTimeout(timer);
  }, []);
  return (
    <Gate alert>
      <h1 className="font-heading">LogMem could not load this page</h1>
      <p className="lm-gate-text">
        Your sign-in and your access did not change. The service did not answer. Try again in a moment.
        {error.digest ? ` Reference: ${error.digest}.` : ''}
      </p>
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => retry()}
          className={MAIN_BUTTON}
        >
          Try again
        </button>
        <Link href="/select-space" className={ACTION_BUTTON}>
          Back to your spaces
        </Link>
      </div>
    </Gate>
  );
}
