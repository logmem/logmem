'use client';

import { useEffect, useRef } from 'react';
import Link from 'next/link';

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
    <main className="min-h-screen flex items-center justify-center bg-[var(--bg)] text-[var(--text)] p-4">
      <div role="alert" className="w-full max-w-lg p-8 border border-[var(--border)] rounded-lg bg-[var(--surface)] shadow-sm">
        <h1 className="text-xl mb-2">LogMem could not load this page</h1>
        <p className="text-sm text-[var(--text-muted)] mb-6">
          Your sign-in and your access did not change. The service did not answer. Try again in a moment.
          {error.digest ? ` Reference: ${error.digest}.` : ''}
        </p>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => retry()}
            className="inline-flex min-h-[44px] items-center px-3 text-xs font-medium rounded bg-[var(--action)] text-[var(--on-action)] hover:bg-[var(--action-hover)]"
          >
            Try again
          </button>
          <Link href="/select-space" className="inline-flex min-h-[44px] items-center px-3 text-xs font-medium underline">
            Back to your spaces
          </Link>
        </div>
      </div>
    </main>
  );
}
