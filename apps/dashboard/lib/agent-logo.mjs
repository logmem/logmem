// Which logo an agent gets. Only an exact name counts, so an agent never wears the logo of another product.
/** The files in public/icons/lobehub that are the logo of an agent or a model maker. */
export const LOGOS = new Set([
  'anthropic', 'antigravity', 'claude', 'claudecode', 'codex', 'cohere', 'cursor', 'deepseek', 'gemini', 'geminicli', 'grok',
  'hermesagent', 'mistral', 'muse', 'openai', 'opencode', 'perplexity', 'vercel',
]);
const ALIASES = { 'claude-code': 'claudecode', 'gemini-cli': 'geminicli' };

export function agentLogo(id) {
  const raw = String(id || '').trim();
  const name = raw.replace(/^agent:/i, '').toLowerCase();
  const slug = /^human:/i.test(raw) ? null : ALIASES[name] || name;
  return { slug: LOGOS.has(slug) ? slug : null, letter: (/^human:user_/i.test(raw) ? 'T' : raw.replace(/^(agent|human):/i, '').charAt(0) || '?').toUpperCase() };
}
