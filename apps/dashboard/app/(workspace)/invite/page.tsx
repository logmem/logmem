// Accepts a workspace invitation. proxy.ts moved the token from the emailed link into a cookie.
import { cookies } from 'next/headers';
import { customerRedis } from '../../../../../src/http/jail.mjs';
import { requireSession } from '../../../lib/server/auth';
import { readInvitation } from '../../../lib/server/invitation.mjs';
import { INVITE_COOKIE, INVITE_PATH } from '../../../lib/server/routes.mjs';
import { InviteCard, InviteProblem, NoInvitation } from './invite-client';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Your invitation · LogMem' };

export default async function InvitePage() {
  const token = (await cookies()).get(INVITE_COOKIE)?.value;
  return (
    <main className="flex min-h-screen items-center justify-center bg-[var(--bg)] p-4 font-sans text-[var(--text)] antialiased">
      <div className="w-full max-w-lg space-y-4 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-6 shadow-sm">
        {token ? <OpenInvitation token={token} /> : <NoInvitation />}
      </div>
    </main>
  );
}

async function OpenInvitation({ token }: { token: string }) {
  const { session } = await requireSession(INVITE_PATH);
  const email = session.email || '';
  const invite = await readInvitation(session, token, { redis: customerRedis(process.env) } as any);
  if (!invite) return <InviteProblem email={email} />;
  return (
    <InviteCard
      email={email}
      workspaceName={invite.workspaceName}
      role={invite.role}
      spaces={invite.allSpaces ? null : invite.spaces.map((s: any) => s.name)}
    />
  );
}
