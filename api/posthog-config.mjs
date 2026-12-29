// Browser ingestion configuration only. Never expose a PostHog personal API key.
import { getSecret } from '../src/lib/secrets.mjs';

export function createHandler(env = process.env) {
  return function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    if (req.method && req.method !== 'GET') {
      res.setHeader('Allow', 'GET');
      return res.status(405).json({ error: 'method not allowed' });
    }
    const token = String(getSecret('POSTHOG_PROJECT_TOKEN', env) || '').trim();
    return res.status(200).json(token.startsWith('phc_') ? {
      token,
      api_host: 'https://us.i.posthog.com',
    } : { enabled: false });
  };
}

export default createHandler();
