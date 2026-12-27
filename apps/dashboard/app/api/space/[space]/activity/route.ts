// One older page of the activity log. The same access check as every page.
import { requireSpace } from '../../../../../lib/server/auth';
import { guarded } from '../../../../../lib/server/guarded';
import { getActivityData } from '../../../../../lib/server/activity';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export const GET = guarded(async (req: Request, { params }: { params: Promise<{ space: string }> }) => {
  const { space } = await params;
  // Not caught: a sign-in or access-denied redirect must reach the browser.
  await requireSpace(space, 'read');
  const headers = { 'cache-control': 'no-store' };
  const before = new URL(req.url).searchParams.get('before') ?? '';
  if (!/^\d{1,16}$/.test(before)) return Response.json({ error: 'bad_cursor' }, { status: 400, headers });
  const { entries, nextCursor, coverageNote, unavailable } = await getActivityData(space, before);
  if (unavailable) return Response.json({ error: 'unavailable' }, { status: 503, headers });
  return Response.json({ entries, nextCursor, coverageNote }, { headers });
});
