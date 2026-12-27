// Every API route that changes, exports or sends data accepts requests from this site only. The same rule
// as the rest of LogMem: our own Origin, and the X-LogMem-Intent header that names what the request does.
import { requireIntent } from '../../../../src/http/customer-http.mjs';
import { WorkspaceError } from '../../../../src/http/workspaces.mjs';

/** The 403 answer for a request from elsewhere, or null when the request may go on. */
export function refuseOtherSite(req: Request, intent: string): Response | null {
  try {
    requireIntent({ url: '/', headers: Object.fromEntries(req.headers) }, intent);
    return null;
  } catch (error) {
    if (!(error instanceof WorkspaceError)) throw error;
    return Response.json({ error: error.code }, { status: error.status, headers: { 'cache-control': 'no-store' } });
  }
}
