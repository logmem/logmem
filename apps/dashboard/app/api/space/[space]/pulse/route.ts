// The version number of one space, and the build of this server. The open screen reads it every few seconds and refreshes when
// it changes. It uses the same access check as every page, so a revoked member stops at once.
import { requireSpace } from '../../../../../lib/server/auth';
import { guarded } from '../../../../../lib/server/guarded';
import { readRev } from '../../../../../lib/server/live';

export const dynamic = 'force-dynamic';

export const GET = guarded(async (_req: Request, { params }: { params: Promise<{ space: string }> }) => {
  const { space } = await params;
  // Not caught: a sign-in or access-denied redirect must reach the browser.
  const viewer = await requireSpace(space, 'read');
  const answer = { rev: await readRev(viewer), build: process.env.NEXT_PUBLIC_LOGMEM_BUILD };
  return Response.json(answer, { headers: { 'cache-control': 'no-store' } });
});
