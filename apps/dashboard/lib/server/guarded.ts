// Every API route of the dashboard is wrapped in guarded(). It turns the two answers of the front door
// (lib/server/auth.ts) into JSON: a suspended account, and a suspension record that cannot be read.
// Every other error passes through, so a sign-in or access-denied redirect still reaches the browser.
import { accountRefusal } from './routes.mjs';

export function guarded<A extends unknown[]>(handler: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    try {
      return await handler(...args);
    } catch (error) {
      const refusal = accountRefusal(error);
      if (!refusal) throw error;
      return Response.json({ error: refusal.error }, { status: refusal.status, headers: { 'cache-control': 'no-store' } });
    }
  };
}
