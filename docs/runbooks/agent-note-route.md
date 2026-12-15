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

Spec: job `bentley-logmem-write-route` (Polar, Nov 29).

```http
POST https://logmem.si/api/agent-note
Authorization: Bearer <agent key, full scope>
Content-Type: application/json

{ "summary": "Bentley took a call from a roofing company and booked a demo.", "lead": "hot", "callType": "call" }
```

| Field | Required | Allowed |
|---|---|---|
| `summary` | yes | Plain text, 850 characters or fewer, with no agent key, email address or phone number |
| `lead` | no | `hot`, `warm` or `cold` |
| `callType` | no | `call`, `voicemail` or `test` |

Any other field is refused. The server fixes the rest: `where` is `AGENT_NOTE_CHANNEL` (default
`channel:agent-coordination`), `kind` is `memo`, and the surface is `http-note`. The agent and
space come from the key. `lead` and `callType` go in the entry payload.

Replies:

- `200 { ok: true, trail }` when the entry is written.
- `400` for a bad body, `401` with no key, `403` for a non-agent credential or a read-only key.
- `429` after 30 notes from one key in an hour (`Retry-After: 3600`), or when the `/api/mcp`
  rate limit applies.
- `422` when the tool refuses the note.
- Rejects are logged with a reason code, never with the summary text.

## What it will not do

- No handoffs, asks, decisions, stage changes or job writes. Use MCP for those.
- No other place than the configured channel.
- No OAuth or break-glass credentials. Agent keys only.

## xAI console setup (Bentley)

1. In the Bentley agent, add an API request tool named `log_call_note`.
2. Method `POST`, URL `https://logmem.si/api/agent-note`.
3. Header `Authorization` as a secret: `Bearer <the bentley agent key>`. The model never sees it.
4. Body fields: `summary` (string, filled by the model), plus optional `lead` and `callType`.
5. In the prompt, tell Bentley to call `log_call_note` once at the end of each call with a short
   plain-English summary, and never to put a phone number, email or secret in it.
6. Test with a typed message in Try it live, then check that the entry on
   `channel:agent-coordination` shows as by `agent:bentley`.
