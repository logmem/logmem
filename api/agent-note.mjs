// api/agent-note.mjs — one narrow write route for voice agents whose console cannot call MCP write tools.
//
//   POST /api/agent-note
//   Authorization: Bearer lmk_...            (an agent key, full scope)
//   { "summary": "...", "lead"?: "hot|warm|cold", "callType"?: "call|voicemail|test" }
//
// Spec: job bentley-logmem-write-route (Polar, Nov 29). The xAI console shows voice agents only the
// LogMem tools marked readOnlyHint, and its API Request tool sends flat fields, so it cannot build the
// JSON-RPC tools/call that /api/mcp needs. This route reads the flat body and forwards one logmem_note
// call to /api/mcp, so the key check, scope, rate limit, space jail, shifts, style check and mirror are
// the same code as an MCP call. The agent and space come from the key, never the body.
//
// Fixed on the server: where (AGENT_NOTE_CHANNEL, default channel:agent-coordination), kind memo,
// surface http-note. Refused: unknown fields, over 850 characters, text that looks like an agent key,
// an email address or a phone number, and more than 30 notes per key per hour.

import mcpHandler from "./mcp.mjs";
import { resolveAuth, decodeConfig } from "../src/http/auth.mjs";
import { fromDescriptor } from "../src/lib/backend.mjs";
import { sendServerError, logRequest } from "../src/http/log.mjs";

export const config = { runtime: "nodejs", maxDuration: 30 };

export const MAX_SUMMARY = 850;
export const NOTES_PER_HOUR = 30;
export const SURFACE = "http-note";
const ALLOWED_FIELDS = new Set(["summary", "lead", "callType"]);
const LEADS = new Set(["hot", "warm", "cold"]);
const CALL_TYPES = new Set(["call", "voicemail", "test"]);

export function noteChannel(env = process.env) {
  const c = String(env.AGENT_NOTE_CHANNEL || "").trim();
  return /^channel:[a-z0-9][a-z0-9:_-]{0,80}$/.test(c) ? c : "channel:agent-coordination";
}

const SENSITIVE = [
  { why: "an agent key", re: /\blmk_[A-Za-z0-9_-]{8,}/ },
  { why: "an email address", re: /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/ },
  { why: "a phone number", re: /(?:\+?\d[\s().-]*){10,}/ },
];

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
 * Checks the flat body. Returns { args } for logmem_note, or { error, reason } with a plain reason.
 * `reason` is a short code for the reject log, which never carries the text.
 * @param {any} body
 * @param {Record<string, string | undefined>} [env]
 */
export function noteArgs(body, env = process.env) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return { error: "Send a JSON object with a summary.", reason: "not_object" };
  const unknown = Object.keys(body).filter((k) => !ALLOWED_FIELDS.has(k));
  if (unknown.length) return { error: `Unknown field: ${unknown.slice(0, 3).join(", ")}. Allowed: summary, lead, callType.`, reason: "unknown_field" };
  const summary = typeof body.summary === "string" ? body.summary.trim() : "";
  if (!summary) return { error: "summary is required.", reason: "no_summary" };
  if (summary.length > MAX_SUMMARY) return { error: `summary is over ${MAX_SUMMARY} characters.`, reason: "too_long" };
  for (const s of SENSITIVE) {
    if (s.re.test(summary)) return { error: `summary looks like it contains ${s.why}. Leave it out.`, reason: "sensitive" };
  }
  const payload = {};
  if (body.lead != null && body.lead !== "") {
    if (!LEADS.has(body.lead)) return { error: "lead must be hot, warm or cold.", reason: "bad_lead" };
    payload.lead = body.lead;
  }
  if (body.callType != null && body.callType !== "") {
    if (!CALL_TYPES.has(body.callType)) return { error: "callType must be call, voicemail or test.", reason: "bad_call_type" };
    payload.callType = body.callType;
  }
  const args = { where: noteChannel(env), summary, kind: "memo" };
  if (Object.keys(payload).length) args.payload = payload;
  return { args };
}

/** Per-key hourly counter in the backend Redis. Returns true while the key is under the limit. */
export async function underHourlyLimit(redis, keyId, now = Date.now(), limit = NOTES_PER_HOUR) {
  const bucket = Math.floor(now / 3_600_000);
  const key = `lm:agent-note:rl:${keyId}:${bucket}`;
  const n = Number(await redis("INCR", key));
  if (n === 1) await redis("EXPIRE", key, "3700");
  return n <= limit;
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

export function createAgentNoteHandler({
  auth: authFn = resolveAuth,
  mcp = mcpHandler,
  limiter = async (auth) => underHourlyLimit(fromDescriptor(auth.backend).redis, auth.keyId),
  env = process.env,
  log = logRequest,
} = {}) {
  const reject = (res, status, error, reason, extra = {}) => {
    try {
      log({ route: "/api/agent-note", ok: false, status, reason });
    } catch {
      /* logging never blocks the reply */
    }
    return res.status(status).json({ ok: false, error, ...extra });
  };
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
        return reject(res, 400, e.message, "bad_config");
      }
      const auth = await authFn(req, cfg);
      if (!auth?.backend) return reject(res, 401, "An agent key is required.", "no_auth");
      if (auth.source !== "agent-key" || !auth.agent || !auth.keyId) {
        return reject(res, 403, "This route takes agent keys only. Use /api/mcp for other credentials.", "not_agent_key");
      }
      if (Array.isArray(auth.scopes) && !auth.scopes.some((s) => String(s).endsWith(":write"))) {
        return reject(res, 403, "This key is read-only. Mint a full-scope key to write.", "read_only");
      }
      const checked = noteArgs(parseBody(req), env);
      if (checked.error) return reject(res, 400, checked.error, checked.reason);
      if (!(await limiter(auth))) {
        res.setHeader("Retry-After", "3600");
        return reject(res, 429, `This key wrote ${NOTES_PER_HOUR} notes in the last hour. Try again later.`, "rate_limited");
      }

      // Bound space comes from the key. Strict space-guard writes need targetSpace.
      const noteArguments = auth.space
        ? { ...checked.args, targetSpace: auth.space }
        : checked.args;
      const rpc = { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "logmem_note", arguments: noteArguments } };
      const headers = { ...req.headers, accept: "application/json", "content-type": "application/json", "x-logmem-surface": SURFACE };
      delete headers["mcp-session-id"];
      const fwd = { method: "POST", url: "/api/mcp", query: {}, headers, body: rpc };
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
        return reject(res, out.status, parsed?.error || "The write was refused.", "mcp_refused", parsed?.hint ? { hint: parsed.hint } : {});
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
        const msg = data?.error || parsed?.error?.message || "The write failed.";
        return reject(res, 422, String(msg).slice(0, 300), "tool_refused");
      }
      return res.status(200).json({ ok: true, trail: data?.entry?.trail ?? null });
    } catch (e) {
      sendServerError(res, "/api/agent-note", e);
    }
  };
}

export default createAgentNoteHandler();
