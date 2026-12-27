// Accepts the invitation held in the invitation cookie. The browser never sends the token itself.
import { cookies } from 'next/headers';
import { customerRedis } from '../../../../../src/http/jail.mjs';
import { requireIntent } from '../../../../../src/http/customer-http.mjs';
import { sendServerError } from '../../../../../src/http/log.mjs';
import { WorkspaceError } from '../../../../../src/http/workspaces.mjs';
import { requireSession, spacePath } from '../../../lib/server/auth';
import { guarded } from '../../../lib/server/guarded';
import { joinWithInvitation } from '../../../lib/server/invitation.mjs';
import { INVITE_COOKIE, INVITE_PATH } from '../../../lib/server/routes.mjs';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const answer = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

function failed(error: unknown) {
  if (error instanceof WorkspaceError) return answer({ error: error.code }, error.status);
  // Logs the detail with a reference, and returns only the reference.
  const out = { body: {} as unknown };
  sendServerError(
    { status: () => ({ json: (body: unknown) => { out.body = body; } }) } as any,
    'dashboard-invitations',
    error,
  );
  return answer(out.body, 500);
}

export const POST = guarded(async (req: Request) => {
  try {
    requireIntent({ url: '/', headers: Object.fromEntries(req.headers) }, 'memberships');
  } catch (error) {
    return failed(error);
  }
  // Not caught: a sign-in redirect must reach the browser.
  const { session } = await requireSession(INVITE_PATH);
  const jar = await cookies();
  try {
    const joined = await joinWithInvitation(session, jar.get(INVITE_COOKIE)?.value, { redis: customerRedis(process.env) } as any);
    jar.delete(INVITE_COOKIE);
    const space = joined.selected.spaceId;
    return answer({ ok: true, open: spacePath(space, 'today'), connect: spacePath(space, 'access') });
  } catch (error) {
    return failed(error);
  }
});
