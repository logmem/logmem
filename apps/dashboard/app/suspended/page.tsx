// Where a suspended account lands. It shows no workspace, and signing out is the only action.
import { SignOutButton } from '@clerk/nextjs';
import { Gate } from '../../components/ui/gate';
import { requireSuspended } from '../../lib/server/auth';
import { MAIN_BUTTON } from '../(workspace)/space/[space]/components/action-button';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Account suspended · LogMem' };

export default async function SuspendedPage() {
  const { email } = await requireSuspended();
  return (
    <Gate>
      <h1 className="font-heading">This account is suspended</h1>
      <p className="lm-gate-text">
        {email ? <>You are signed in as <strong className="break-all text-[var(--text)]">{email}</strong>. </> : null}
        You cannot open your spaces now. Your history is kept. Ask your workspace owner to restore access.
      </p>
      <SignOutButton redirectUrl="/sign-in">
        <button type="button" className={`${MAIN_BUTTON} self-start`}>Sign out</button>
      </SignOutButton>
    </Gate>
  );
}
