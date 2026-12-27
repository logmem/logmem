// Creates a first workspace, or opens the personal space of an earlier one-click connection.
import { after } from 'next/server';
import { customerRedis } from '../../../../../src/http/jail.mjs';
import { jsonBody, requireIntent } from '../../../../../src/http/customer-http.mjs';
import { sendServerError } from '../../../../../src/http/log.mjs';
import { WorkspaceError } from '../../../../../src/http/workspaces.mjs';
import { requireSession, spacePath } from '../../../lib/server/auth';
import { guarded } from '../../../lib/server/guarded';
import { SELECT_SPACE_PATH } from '../../../lib/server/routes.mjs';
import { runStartAction } from '../../../lib/server/workspace-start.mjs';

export const dynamic = 'force-dynamic';
// The sample is written after the answer, and it is slow.
export const maxDuration = 300;

const answer = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

function failed(error: any) {
  if (error instanceof WorkspaceError) return answer({ error: error.code }, error.status);
  if (error?.name === 'SuspensionStoreError') return answer({ error: 'backend_unavailable' }, 503);
  // Logs the detail with a reference, and returns only the reference.
  const out = { body: {} as unknown };
  sendServerError(
    { status: () => ({ json: (body: unknown) => { out.body = body; } }) } as any,
    'dashboard-workspaces',
    error,
  );
  return answer(out.body, 500);
}

export const POST = guarded(async (req: Request) => {
  let body: Record<string, any>;
  try {
    requireIntent({ url: '/', headers: Object.fromEntries(req.headers) }, 'workspace');
    body = jsonBody({ body: await req.text() });
  } catch (error) {
    return failed(error);
  }
  // Not caught: a sign-in redirect must reach the browser.
  const { session } = await requireSession(SELECT_SPACE_PATH);
  try {
    const { spaceId, sample } = await runStartAction(session, body, { redis: customerRedis(process.env) });
    if (sample) {
      after(async () => {
        const status = await sample().catch((error: any) => error?.code || error?.name || 'failed');
        if (status !== 'complete' && status !== 'running') console.error(`dashboard-workspaces: sample ${status} in space ${spaceId}`);
      });
    }
    return answer({ ok: true, open: spacePath(spaceId, 'today') });
  } catch (error) {
    return failed(error);
  }
});
