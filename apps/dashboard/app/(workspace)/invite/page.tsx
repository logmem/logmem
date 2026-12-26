// Accepts a workspace invitation. proxy.ts moved the token from the emailed link into a cookie.
import { cookies } from 'next/headers';
import { customerRedis } from '../../../../../src/http/jail.mjs';
import { requireSession } from '../../../lib/server/auth';
import { readInvitation } from '../../../lib/server/invitation.mjs';
import { INVITE_COOKIE, INVITE_PATH } from '../../../lib/server/routes.mjs';
import { Gate } from '../../../components/ui/gate';
import { InviteCard, InviteProblem, NoInvitation } from './invite-client';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Your invitation · LogMem' };

export default async function InvitePage() {
  const token = (await cookies()).get(INVITE_COOKIE)?.value;
  return (
    <Gate>
      {token ? <OpenInvitation token={token} /> : <NoInvitation />}
    </Gate>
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
