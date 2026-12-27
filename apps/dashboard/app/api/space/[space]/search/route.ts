// The jobs, agents and plans that the quick search can open. The same access check as every page.
import { requireSpace } from '../../../../../lib/server/auth';
import { guarded } from '../../../../../lib/server/guarded';
import { webStore } from '../../../../../../../src/http/web-store.mjs';
import { readSearchItems } from '../../../../../lib/server/search-items.mjs';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export const GET = guarded(async (_req: Request, { params }: { params: Promise<{ space: string }> }) => {
  const { space } = await params;
  // Not caught: a sign-in or access-denied redirect must reach the browser.
  const viewer = await requireSpace(space, 'read');
  const headers = { 'cache-control': 'no-store' };
  try {
    const store = webStore(viewer.redis, viewer.namespace, { ...process.env, LOGMEM_MIRROR_ACMI: '' });
    return Response.json(await readSearchItems(store, space), { headers });
  } catch {
    return Response.json({ error: 'unavailable' }, { status: 503, headers });
  }
});
