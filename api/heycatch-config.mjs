// Browser ingestion configuration only. The HeyCatch project key is publishable.
import { getSecret } from '../src/lib/secrets.mjs';

export function createHandler(env = process.env) {
  return function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    if (req.method && req.method !== 'GET') {
      res.setHeader('Allow', 'GET');
      return res.status(405).json({ error: 'method not allowed' });
    }
    const key = String(getSecret('HEYCATCH_PROJECT_KEY', env) || '').trim();
    return res.status(200).json(/^hck_[A-Za-z0-9_-]+$/.test(key) ? { projectKey: key } : { enabled: false });
  };
}

export default createHandler();
