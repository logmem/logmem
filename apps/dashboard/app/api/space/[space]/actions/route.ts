// Writes a person makes from the Inbox and Work screens. The rules and the write functions are the
// vanilla dashboard's own (src/http/space-actions.mjs). This route only adds the Next.js access check.
import { customerRedis } from '../../../../../../../src/http/jail.mjs';
import { jsonBody, requireIntent } from '../../../../../../../src/http/customer-http.mjs';
import { sendServerError } from '../../../../../../../src/http/log.mjs';
import { actionRefusal, actionRule, runSpaceAction } from '../../../../../../../src/http/space-actions.mjs';
import { requireSpace, type SpaceAction } from '../../../../../lib/server/auth';
import { guarded } from '../../../../../lib/server/guarded';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const answer = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

function failed(error: unknown) {
  const refusal = actionRefusal(error);
  if (refusal) return answer(refusal.body, refusal.status);
  // Logs the detail with a reference, and returns only the reference.
  const out = { body: {} as unknown };
  sendServerError(
    { status: () => ({ json: (body: unknown) => { out.body = body; } }) } as any,
    'dashboard-actions',
    error,
  );
  return answer(out.body, 500);
}

export const POST = guarded(async (req: Request, { params }: { params: Promise<{ space: string }> }) => {
  const { space } = await params;

  let body: Record<string, any>;
  let permission: SpaceAction;
  try {
    body = jsonBody({ body: await req.text() });
    const rule = actionRule(body.op);
    permission = rule.permission as SpaceAction;
    requireIntent({ url: '/', headers: Object.fromEntries(req.headers) }, rule.intent);
  } catch (error) {
    return failed(error);
  }

  // Not caught: a sign-in or access-denied redirect must reach the browser.
  const viewer = await requireSpace(space, permission);
  try {
    return answer(await runSpaceAction(viewer, body, { redis: customerRedis(process.env) }));
  } catch (error) {
    return failed(error);
  }
});
