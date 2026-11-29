// api/agent-note.mjs — one narrow write route for agents whose client cannot call MCP write tools.
//
//   POST /api/agent-note
//   Authorization: Bearer lmk_...            (an agent key, full scope)
//   { "summary": "...", "kind"?: "memo", "where"?: "channel:agent-coordination" }
//
// Why: some hosted agent consoles (the xAI console for Bentley, Nov 29) show only the tools
// marked readOnlyHint, so logmem_note never appears. Their HTTP request tools send flat JSON,
// which cannot build a JSON-RPC tools/call body. This route takes the flat body and forwards
// one logmem_note call to /api/mcp, so auth, scope, rate limits, the space jail and shifts all
// stay the same as an MCP call.
//
// Limits, on purpose: agent keys only; logmem_note only; where is the coordination channel or the
// caller's own agent log; a small set of kinds. Anything else is refused before /api/mcp runs.

import mcpHandler from "./mcp.mjs";
import { resolveAuth, decodeConfig } from "../src/http/auth.mjs";
import { sendServerError } from "../src/http/log.mjs";

export const config = { runtime: "nodejs", maxDuration: 30 };

export const ALLOWED_KINDS = new Set(["memo", "checkup", "progress", "problem", "stuck", "research"]);
export const DEFAULT_WHERE = "channel:agent-coordination";
export const MAX_SUMMARY = 1000;

function parseBody(req) {
  const b = req.body;
  if (b && typeof b === "object") return b;
  if (typeof b === "string") {
    try {
      return JSON.parse(b);
    } catch {
      return null;
    }
  }
  return null;
}

/**
 * Checks the flat body. Returns { args } for logmem_note, or { error } with a plain reason.
 * @param {any} body
 * @param {string} agent the agent id bound to the key
 */
export function noteArgs(body, agent) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return { error: "Send a JSON object with a summary." };
  const summary = typeof body.summary === "string" ? body.summary.trim() : "";
  if (!summary) return { error: "summary is required." };
  if (summary.length > MAX_SUMMARY) return { error: `summary is over ${MAX_SUMMARY} characters.` };
  const kind = body.kind == null || body.kind === "" ? "memo" : String(body.kind);
  if (!ALLOWED_KINDS.has(kind)) return { error: `kind must be one of: ${[...ALLOWED_KINDS].join(", ")}.` };
  const where = body.where == null || body.where === "" ? DEFAULT_WHERE : String(body.where);
  if (where !== DEFAULT_WHERE && where !== `agent:${agent}`) {
    return { error: `where must be ${DEFAULT_WHERE} or agent:${agent}.` };
  }
  const args = { where, summary, kind };
  if (typeof body.trail === "string" && /^[A-Za-z0-9][A-Za-z0-9_-]{0,159}$/.test(body.trail)) args.trail = body.trail;
  return { args };
}

/** Collects what the MCP handler writes, so this route can answer in plain JSON. */
function captureRes() {
  const out = { status: 200, headers: {}, body: "" };
  const res = {
    setHeader(k, v) {
      out.headers[String(k).toLowerCase()] = v;
      return res;
    },
    status(code) {
      out.status = code;
      return res;
    },
    json(obj) {
      out.body = JSON.stringify(obj);
      return res;
    },
    end(s) {
      if (s != null) out.body = String(s);
      return res;
    },
  };
  return { res, out };
}

export function createAgentNoteHandler({ auth: authFn = resolveAuth, mcp = mcpHandler } = {}) {
  return async function handler(req, res) {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
    if (req.method === "OPTIONS") return res.status(204).end();
    if (req.method !== "POST") return res.status(405).json({ ok: false, error: "Use POST." });
    try {
      let cfg;
      try {
        cfg = decodeConfig(req);
      } catch (e) {
        return res.status(400).json({ ok: false, error: e.message });
      }
      const auth = await authFn(req, cfg);
      if (!auth?.backend) return res.status(401).json({ ok: false, error: "An agent key is required." });
      if (auth.source !== "agent-key" || !auth.agent) {
        return res.status(403).json({ ok: false, error: "This route takes agent keys only. Use /api/mcp for other credentials." });
      }
      if (Array.isArray(auth.scopes) && !auth.scopes.some((s) => String(s).endsWith(":write"))) {
        return res.status(403).json({ ok: false, error: "This key is read-only. Mint a full-scope key to write." });
      }
      const checked = noteArgs(parseBody(req), auth.agent);
      if (checked.error) return res.status(400).json({ ok: false, error: checked.error });

      const rpc = { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "logmem_note", arguments: checked.args } };
      const fwd = {
        method: "POST",
        url: "/api/mcp",
        query: {},
        headers: {
          ...req.headers,
          accept: "application/json",
          "content-type": "application/json",
          "x-logmem-surface": req.headers?.["x-logmem-surface"] || "agent-note",
        },
        body: rpc,
      };
      delete fwd.headers["mcp-session-id"];
      const { res: cap, out } = captureRes();
      await mcp(fwd, cap);

      for (const h of ["x-ratelimit-limit", "x-ratelimit-remaining", "x-ratelimit-reset", "retry-after"]) {
        if (out.headers[h] != null) res.setHeader(h, out.headers[h]);
      }
      let parsed = null;
      try {
        parsed = out.body ? JSON.parse(out.body) : null;
      } catch {
        parsed = null;
      }
      if (out.status !== 200) {
        return res.status(out.status).json({ ok: false, error: parsed?.error || "The write was refused.", hint: parsed?.hint });
      }
      const result = parsed?.result;
      const text = result?.content?.find?.((c) => c?.type === "text")?.text;
      let data = null;
      try {
        data = text ? JSON.parse(text) : null;
      } catch {
        data = null;
      }
      if (parsed?.error || result?.isError || data?.ok === false) {
        const msg = data?.error || parsed?.error?.message || text || "The write failed.";
        return res.status(422).json({ ok: false, error: String(msg).slice(0, 500) });
      }
      return res.status(200).json({
        ok: true,
        where: checked.args.where,
        trail: data?.entry?.trail ?? null,
        ts: data?.entry?.ts ?? null,
      });
    } catch (e) {
      sendServerError(res, "/api/agent-note", e);
    }
  };
}

export default createAgentNoteHandler();
