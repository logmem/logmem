// Opens a Square checkout page for the workspace of this space. It charges nothing itself.
import { customerRedis } from '../../../../../../../src/http/jail.mjs';
import { jsonBody, requireIntent } from '../../../../../../../src/http/customer-http.mjs';
import { sendServerError } from '../../../../../../../src/http/log.mjs';
import { requireSession, requireSpace } from '../../../../../lib/server/auth';
import { guarded } from '../../../../../lib/server/guarded';
import { checkoutRefusal, openCheckout } from '../../../../../lib/server/checkout.mjs';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const answer = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

function failed(error: unknown) {
  const refusal = checkoutRefusal(error);
  if (refusal) return answer(refusal.body, refusal.status);
  // Logs the detail with a reference, and returns only the reference.
  const out = { body: {} as unknown };
  sendServerError(
    { status: () => ({ json: (body: unknown) => { out.body = body; } }) } as any,
    'dashboard-checkout',
    error,
  );
  return answer(out.body, 500);
}

export const POST = guarded(async (req: Request, { params }: { params: Promise<{ space: string }> }) => {
  let body: Record<string, any>;
  try {
    requireIntent({ url: '/', headers: Object.fromEntries(req.headers) }, 'checkout');
    body = jsonBody({ body: await req.text() });
  } catch (error) {
    return failed(error);
  }
  // Not caught: a sign-in redirect must reach the browser.
  const { space } = await params;
  const viewer = await requireSpace(space, 'manage-members');
  const { session } = await requireSession(`/space/${space}/settings`);
  try {
    // requireIntent checked that this origin is our own.
    return answer(await openCheckout(viewer, session, body, String(req.headers.get('origin')), { redis: customerRedis(process.env) }));
  } catch (error) {
    return failed(error);
  }
});
