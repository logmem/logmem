'use client';

import Link from 'next/link';
import { useRef, useState } from 'react';
import { SignOutButton } from '@clerk/nextjs';
import { ACTION_BUTTON, MAIN_BUTTON } from '../space/[space]/components/action-button';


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
      <h1 className="font-heading">This invitation does not open for your account.</h1>
      <p role="alert" className="lm-gate-text">
        You are signed in as <strong className="break-all text-[var(--text)]">{email}</strong>. An invitation works only for the
        email address it was sent to. It stops working after one use, after 7 days, or when it is withdrawn.
      </p>
      <div className="flex flex-wrap gap-2">
        <SwitchAccount className={MAIN_BUTTON} />
        <Link href="/select-space" className={ACTION_BUTTON}>Go to my spaces</Link>
      </div>
      <p className="text-[13px] text-[var(--text-muted)]">Still stuck? Ask the person who invited you to send a new invitation.</p>
    </>
  );
}

export function NoInvitation() {
  return (
    <>
      <h1 className="font-heading">No invitation is open here.</h1>
      <p className="lm-gate-text">
        Open the link in your invitation email again. If it still does not work, ask the person who invited you to send a new one.
      </p>
      <Link href="/select-space" className={`${MAIN_BUTTON} self-start`}>Go to my spaces</Link>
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
        <h1 ref={(el) => el?.focus()} tabIndex={-1} className="font-heading outline-none">You joined {workspaceName}.</h1>
        <p className="lm-gate-text">Open your space, or connect your AI to it first.</p>
        <div className="flex flex-wrap gap-2">
          <Link href={joined.open} className={MAIN_BUTTON}>Open the space</Link>
          <Link href={joined.connect} className={ACTION_BUTTON}>Connect your AI</Link>
        </div>
      </>
    );
  }
  return (
    <>
      <h1 className="font-heading">Join {workspaceName}</h1>
      <dl className="lm-tint space-y-2">
        <div><dt className="inline text-[var(--text-muted)]">Your role: </dt><dd className="inline font-semibold">{role}</dd></div>
        <div>
          <dt className="inline text-[var(--text-muted)]">Spaces: </dt>
          <dd className="inline font-semibold">{spaces ? spaces.join(', ') : 'All spaces in this workspace'}</dd>
        </div>
        <div><dt className="inline text-[var(--text-muted)]">Signed in as: </dt><dd className="inline break-all font-semibold">{email}</dd></div>
      </dl>
      {error ? <p role="alert" className="lm-note" data-tone="danger">{error}</p> : null}
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={accept} disabled={state === 'saving'} className={MAIN_BUTTON}>
          {state === 'saving' ? 'Joining…' : 'Accept invitation'}
        </button>
        <Link href="/select-space" className={ACTION_BUTTON}>Not now</Link>
      </div>
      <SwitchAccount className="min-h-[44px] self-start rounded-[var(--radius-sm)] text-sm text-[var(--link)] underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]" />
    </>
  );
}
