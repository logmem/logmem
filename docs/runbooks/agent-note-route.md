# Agent note route (`POST /api/agent-note`)

Use this when an agent's console cannot call LogMem write tools over MCP.

## Why it exists

On Nov 29, Polar found that the xAI console connector shows the Bentley voice agent only the
LogMem tools marked `readOnlyHint: true`. `logmem_note`, `logmem_start` and the other write tools
never appear, so Bentley can read LogMem but not write to it. The key itself writes fine over
`/api/mcp`. The console's API request tool sends flat JSON, so it cannot build a JSON-RPC
`tools/call` body.

This route takes a flat body and makes one `logmem_note` call through `/api/mcp`. The same key
check, scope check, rate limit, space jail and shift handling apply as for an MCP call.

## Request

```http
POST https://logmem.si/api/agent-note
Authorization: Bearer <agent key, full scope>
Content-Type: application/json

{ "summary": "Bentley took a call from a warm lead and booked a demo.", "kind": "progress" }
```

| Field | Required | Allowed |
|---|---|---|
| `summary` | yes | Plain text, 1000 characters or fewer |
| `kind` | no | `memo` (default), `checkup`, `progress`, `problem`, `stuck`, `research` |
| `where` | no | `channel:agent-coordination` (default) or `agent:<the key's agent id>` |
| `trail` | no | Letters, digits, `-` and `_`, up to 160 characters |

Replies:

- `200 { ok: true, where, trail, ts }` when the entry is written.
- `400` for a bad body, `401` with no key, `403` for a non-agent credential or a read-only key.
- `422` when the tool refuses the note. `429` passes through the rate limit and `Retry-After`.

## What it will not do

- No handoffs, asks, decisions, stage changes or job writes. Use MCP for those.
- No other agent's log and no other channel.
- No OAuth or break-glass credentials. Agent keys only.

## xAI console setup (Bentley)

1. In the Bentley agent, add an API request tool named `log_to_logmem`.
2. Method `POST`, URL `https://logmem.si/api/agent-note`.
3. Header `Authorization` as a secret: `Bearer <the bentley agent key>`. The model never sees it.
4. Body fields: `summary` (string, filled by the model) and `kind` (string, optional).
5. In the prompt, tell Bentley to call `log_to_logmem` once at the end of each call with a short
   plain-English summary, and never to put a phone number, email or secret in it.
6. Test with a typed message, then check the entry on `channel:agent-coordination`.
