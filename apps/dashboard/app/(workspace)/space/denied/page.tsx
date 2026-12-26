import { requireSession } from '../../../../lib/server/auth';

export const dynamic = 'force-dynamic';

export default async function SpaceDeniedPage() {
  await requireSession('/select-space');
  return (
    <main className="min-h-screen flex items-center justify-center bg-[var(--bg)] text-[var(--text)] p-4">
      <div className="w-full max-w-lg p-8 border border-[var(--border)] rounded-lg bg-[var(--surface)] shadow-sm">
        <h1 className="text-xl mb-2">You don&apos;t have access to this space</h1>
        <p className="text-sm text-[var(--text-muted)] mb-6">
          Your account is signed in. This space is not one you can open. Ask a workspace admin if you need an invitation.
        </p>
        <a
          href="/select-space"
          className="inline-flex min-h-[44px] items-center px-3 text-xs font-medium rounded bg-[var(--action)] text-[var(--on-action)] hover:bg-[var(--action-hover)]"
        >
          Back to your spaces
        </a>
      </div>
    </main>
  );
}
