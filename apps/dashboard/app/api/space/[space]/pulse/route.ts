// The version number of one space. The open screen reads it every few seconds and refreshes when
// it changes. It uses the same access check as every page, so a revoked member stops at once.
import { requireSpace } from '../../../../../lib/server/auth';
import { readRev } from '../../../../../lib/server/live';

export const dynamic = 'force-dynamic';

export async function GET(_req: Request, { params }: { params: Promise<{ space: string }> }) {
  const { space } = await params;
  // Not caught: a sign-in or access-denied redirect must reach the browser.
  const viewer = await requireSpace(space, 'read');
  return Response.json({ rev: await readRev(viewer) }, { headers: { 'cache-control': 'no-store' } });
}
