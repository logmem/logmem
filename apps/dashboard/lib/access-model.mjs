// Pure view model for the Next.js Agent Access route (/space/[space]/access).
// Strictly read-only flags and redacted client setup snippets — never prints secrets or tokens.

export function buildAccessFlags(settings, space) {
  if (!settings || typeof settings !== 'object') return [];
  const pingOk = Number.isFinite(Number(settings.ping_ms));
  return [
    {
      id: 'space',
      label: 'Space identifier',
      hint: 'Pinned in every agent connection.',
      envVar: 'LOGMEM_SPACE',
      value: String(settings.space || space),
      tone: 'neutral',
    },
    {
      id: 'storage',
      label: 'Storage health',
      hint: pingOk ? `Redis PING responded in ${settings.ping_ms} ms (${Number(settings.keys || 0)} keys).` : 'Storage probe unavailable.',
      envVar: 'LOGMEM_REST_URL',
      value: pingOk ? 'Healthy' : 'Unknown',
      tone: pingOk ? 'ok' : 'warn',
    },
    {
      id: 'compat',
      label: 'ACMI compatibility',
      hint: 'Change in the deploy environment:',
      envVar: 'LOGMEM_ACMI_COMPAT',
      value: settings.compat ? 'On' : 'Off',
      tone: settings.compat ? 'ok' : 'neutral',
    },
    {
      id: 'mirror',
      label: 'Mirror to ACMI',
      hint: 'Change in the deploy environment:',
      envVar: 'LOGMEM_MIRROR_ACMI',
      value: settings.mirror ? 'On' : 'Off',
      tone: settings.mirror ? 'ok' : 'neutral',
    },
  ];
}

export function buildConnectSnippets(space) {
  const safeSpace = String(space || 'your-space').replace(/[^a-zA-Z0-9._-]/g, '');
  return [
    {
      id: 'claude-code',
      label: 'Claude Code',
      command: `claude mcp add logmem -e LOGMEM_SPACE=${safeSpace} -e LOGMEM_AGENT=claude-code -e LOGMEM_REST_URL=<YOUR_REST_URL> -e LOGMEM_REST_TOKEN=<YOUR_SPACE_TOKEN> -- npx -y @logmem/mcp`,
      note: 'Token stays scoped to one space. Never commit credentials to git.',
    },
    {
      id: 'codex',
      label: 'Codex',
      command: `codex mcp add logmem --env LOGMEM_SPACE=${safeSpace} --env LOGMEM_AGENT=codex --env LOGMEM_REST_URL=<YOUR_REST_URL> --env LOGMEM_REST_TOKEN=<YOUR_SPACE_TOKEN> -- npx -y @logmem/mcp`,
      note: 'Restart Codex after adding the MCP server.',
    },
    {
      id: 'cursor',
      label: 'Cursor',
      command: `LOGMEM_SPACE=${safeSpace} LOGMEM_AGENT=cursor LOGMEM_REST_URL=<YOUR_REST_URL> LOGMEM_REST_TOKEN=<YOUR_SPACE_TOKEN> npx -y @logmem/mcp`,
      note: 'Add under Cursor Settings -> MCP Servers as a stdio command.',
    },
    {
      id: 'hosted',
      label: 'Claude Web / Hosted',
      command: `https://logmem.si/mcp`,
      note: 'Add as a custom connector and sign in to authorize this space.',
    },
  ];
}

const APP_ICONS = [
  ['claude code', 'claudecode'], ['claude', 'claude'], ['chatgpt', 'openai'], ['openai', 'openai'], ['codex', 'codex'],
  ['gemini', 'gemini'], ['cursor', 'cursor'], ['opencode', 'opencode'], ['grok', 'grok'], ['muse', 'muse'], ['hermes', 'hermesagent'],
];

/** A local icon for a client we know by name, or null. */
export function appIcon(name) {
  const text = String(name || '').trim().toLowerCase();
  const hit = APP_ICONS.find(([start]) => text === start || text.startsWith(start + ' ') || text.startsWith(start + '-'));
  return hit ? `/icons/lobehub/${hit[1]}.svg` : null;
}

// The sign-in records hold seconds.
const time = (x) => (typeof x === 'number' && x > 0 ? x * 1000 : null);

/** Rows for the agent-keys list, newest first. The key itself is never part of a list. */
export function buildKeyRows(keys) {
  return keys
    // These records hold milliseconds.
    .map((k) => ({ id: String(k.id), agent: String(k.agent), label: String(k.label || ''), createdAt: Number(k.created_at) || null, state: k.state }))
    .sort((x, y) => (y.createdAt || 0) - (x.createdAt || 0));
}

/** Rows for the connected-apps list, newest use first. Only these fields reach the browser. */
export function buildAppRows(apps) {
  return apps
    .map((a) => {
      const name = String(a.client_name || 'App').slice(0, 120);
      return {
        id: String(a.fid),
        name,
        icon: appIcon(name),
        state: a.state,
        agent: String(a.last_call_agent || a.agent || ''),
        connectedAt: time(a.created_at),
        // A token refresh sets last_used, so only a real tool call counts as use.
        usedAt: time(a.last_call_at),
      };
    })
    .sort((x, y) => (y.usedAt || y.connectedAt || 0) - (x.usedAt || x.connectedAt || 0));
}
