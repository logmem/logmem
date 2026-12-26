'use client';

import Link from 'next/link';
import { useRef, useState } from 'react';
import { SignOutButton } from '@clerk/nextjs';

const FOCUS =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]';
const BUTTON = `inline-flex min-h-[44px] items-center justify-center rounded-[var(--radius-md)] px-4 text-sm font-semibold disabled:opacity-50 ${FOCUS}`;
const PRIMARY_BUTTON = `${BUTTON} bg-[var(--action)] text-[var(--on-action)] hover:bg-[var(--action-hover)]`;
const PLAIN_BUTTON = `${BUTTON} border border-[var(--border)] bg-[var(--surface)] text-[var(--text)]`;

// The invitation stays open in this browser, so the next account returns to it.
const SIGN_IN_AGAIN = '/sign-in?returnTo=%2Finvite';

function SwitchAccount({ className }: { className: string }) {
  return (
    <SignOutButton redirectUrl={SIGN_IN_AGAIN}>
      <button type="button" className={className}>Use another account</button>
    </SignOutButton>
  );
}

export function InviteProblem({ email }: { email: string }) {
  return (
    <>
      <h1 className="font-heading text-xl font-bold">This invitation does not open for your account.</h1>
      <p role="alert" className="text-sm text-[var(--text-muted)]">
        You are signed in as <strong className="break-all text-[var(--text)]">{email}</strong>. An invitation works only for the
        email address it was sent to. It stops working after one use, after 7 days, or when it is withdrawn.
      </p>
      <div className="flex flex-wrap gap-2">
        <SwitchAccount className={PRIMARY_BUTTON} />
        <Link href="/select-space" className={PLAIN_BUTTON}>Go to my spaces</Link>
      </div>
      <p className="text-xs text-[var(--text-muted)]">Still stuck? Ask the person who invited you to send a new invitation.</p>
    </>
  );
}

export function NoInvitation() {
  return (
    <>
      <h1 className="font-heading text-xl font-bold">No invitation is open here.</h1>
      <p className="text-sm text-[var(--text-muted)]">
        Open the link in your invitation email again. If it still does not work, ask the person who invited you to send a new one.
      </p>
      <Link href="/select-space" className={PRIMARY_BUTTON}>Go to my spaces</Link>
    </>
  );
}

/** spaces null: every space in the workspace. */
export function InviteCard({ email, workspaceName, role, spaces }: {
  email: string;
  workspaceName: string;
  role: string;
  spaces: string[] | null;
}) {
  const [state, setState] = useState<'open' | 'saving' | 'refused'>('open');
  const [error, setError] = useState('');
  const [joined, setJoined] = useState<{ open: string; connect: string } | null>(null);
  const saving = useRef(false);

  async function accept() {
    if (saving.current) return;
    saving.current = true;
    setState('saving');
    setError('');
    try {
      const res = await fetch('/api/invitations', {
        method: 'POST',
        redirect: 'manual',
        headers: { 'x-logmem-intent': 'memberships' },
      });
      // The sign-in ended before anything was saved. This page renews it, or asks for it, and comes back.
      if (res.type === 'opaqueredirect') return window.location.assign('/invite');
      const data = await res.json().catch(() => null);
      if (res.ok && data?.ok) return setJoined(data);
      if (data?.error === 'not_found') return setState('refused');
      setError(
        data?.error === 'member_limit'
          ? 'This workspace has no room for another member. Tell the person who invited you.'
          : 'The invitation was not accepted. Try again in a moment.',
      );
      setState('open');
    } catch {
      setError('LogMem did not answer. Check your connection and try again.');
      setState('open');
    } finally {
      saving.current = false;
    }
  }

  if (state === 'refused') return <InviteProblem email={email} />;
  if (joined) {
    return (
      <>
        {/* The button that had the focus is gone, so the result takes it and is read aloud. */}
        <h1 ref={(el) => el?.focus()} tabIndex={-1} className="font-heading text-xl font-bold outline-none">You joined {workspaceName}.</h1>
        <p className="text-sm text-[var(--text-muted)]">Open your space, or connect your AI to it first.</p>
        <div className="flex flex-wrap gap-2">
          <Link href={joined.open} className={PRIMARY_BUTTON}>Open the space</Link>
          <Link href={joined.connect} className={PLAIN_BUTTON}>Connect your AI</Link>
        </div>
      </>
    );
  }
  return (
    <>
      <h1 className="font-heading text-xl font-bold">Join {workspaceName}</h1>
      <dl className="space-y-2 text-sm">
        <div><dt className="inline text-[var(--text-muted)]">Your role: </dt><dd className="inline font-semibold">{role}</dd></div>
        <div>
          <dt className="inline text-[var(--text-muted)]">Spaces: </dt>
          <dd className="inline font-semibold">{spaces ? spaces.join(', ') : 'All spaces in this workspace'}</dd>
        </div>
        <div><dt className="inline text-[var(--text-muted)]">Signed in as: </dt><dd className="inline break-all font-semibold">{email}</dd></div>
      </dl>
      {error ? <p role="alert" className="text-sm text-[var(--danger)]">{error}</p> : null}
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={accept} disabled={state === 'saving'} className={PRIMARY_BUTTON}>
          {state === 'saving' ? 'Joining…' : 'Accept invitation'}
        </button>
        <Link href="/select-space" className={PLAIN_BUTTON}>Not now</Link>
      </div>
      <SwitchAccount className={`min-h-[44px] text-sm text-[var(--link)] underline ${FOCUS}`} />
    </>
  );
}
