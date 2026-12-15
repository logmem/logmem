// /api/agent-note: a flat-body note route for voice agents whose console hides MCP write tools.
// Spec: job bentley-logmem-write-route (Polar, Nov 29).
import { test } from "node:test";
import assert from "node:assert/strict";
import { createAgentNoteHandler, noteArgs, noteChannel, underHourlyLimit, NOTES_PER_HOUR } from "../api/agent-note.mjs";
import { createMemoryRedis } from "../src/lib/memory-redis.mjs";
import { createLogmem } from "../src/server.mjs";
import { mockReq, mockRes } from "./oauth-helpers.mjs";

const COORD = "channel:agent-coordination";
const AGENT_AUTH = { source: "agent-key", agent: "bentley", keyId: "ak_aaaaaaaaaaaa", space: "madez", backend: { url: "x", token: "y" } };
const authAs = (a) => async () => a;
const allow = async () => true;
const quiet = () => {};
const req = (body, headers = {}) => mockReq({ method: "POST", url: "/api/agent-note", body, headers: { authorization: "Bearer lmk_test", ...headers } });
const json = (res) => (typeof res.body === "string" ? JSON.parse(res.body) : res.body);
const handler = (o = {}) => createAgentNoteHandler({ auth: authAs(AGENT_AUTH), limiter: allow, log: quiet, env: {}, ...o });

/** A stand-in for /api/mcp that runs the real logmem_note tool against an in-memory store. */
function realNoteMcp(redis, calls = []) {
  return async (fwd, res) => {
    calls.push(fwd);
    const lm = createLogmem({ redis, space: "madez", surface: fwd.headers["x-logmem-surface"], sessionId: "s1", defaultAgent: "bentley", compat: false });
    const { name, arguments: args } = fwd.body.params;
    const result = await lm.callTool(name, args);
    res.status(200).setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ jsonrpc: "2.0", id: fwd.body.id, result }));
  };
}

test("noteArgs: fixed place and kind, optional lead and callType, nothing else", () => {
  assert.deepEqual(noteArgs({ summary: " Booked a demo with a roofing company. " }, {}).args, { where: COORD, summary: "Booked a demo with a roofing company.", kind: "memo" });
  assert.deepEqual(noteArgs({ summary: "Left a voicemail.", lead: "warm", callType: "voicemail" }, {}).args.payload, { lead: "warm", callType: "voicemail" });
  assert.equal(noteArgs({ summary: "x" }, { AGENT_NOTE_CHANNEL: "channel:voice-calls" }).args.where, "channel:voice-calls");
  assert.equal(noteChannel({ AGENT_NOTE_CHANNEL: "job:launch" }), COORD, "only a channel can be configured");

  assert.equal(noteArgs({ summary: "x", where: "agent:muse" }, {}).reason, "unknown_field");
  assert.equal(noteArgs({ summary: "x", kind: "decided" }, {}).reason, "unknown_field");
  assert.equal(noteArgs({}, {}).reason, "no_summary");
  assert.equal(noteArgs(null, {}).reason, "not_object");
  assert.equal(noteArgs({ summary: "x".repeat(851) }, {}).reason, "too_long");
  assert.ok(noteArgs({ summary: "x".repeat(850) }, {}).args);
  assert.equal(noteArgs({ summary: "x", lead: "lukewarm" }, {}).reason, "bad_lead");
  assert.equal(noteArgs({ summary: "x", callType: "sms" }, {}).reason, "bad_call_type");
});

test("noteArgs: refuses agent keys, email addresses and phone numbers in the summary", () => {
  assert.equal(noteArgs({ summary: "key is lmk_abcdefghijk123" }, {}).reason, "sensitive");
  assert.equal(noteArgs({ summary: "write to pat@example.com" }, {}).reason, "sensitive");
  assert.equal(noteArgs({ summary: "call back at (980) 533-9730" }, {}).reason, "sensitive");
  assert.equal(noteArgs({ summary: "call back at +1 980 533 9730" }, {}).reason, "sensitive");
  assert.ok(noteArgs({ summary: "Talked for 12 minutes about 3 trucks in 2026." }, {}).args, "short numbers are fine");
});

test("agent-note: 405, 401, 403 for other credentials and read-only keys, 400 for bad bodies", async () => {
  const mcp = async () => assert.fail("mcp must not run");
  const logged = [];
  const log = (f) => logged.push(f);
  let res = mockRes();
  await handler({ mcp })(mockReq({ method: "GET" }), res);
  assert.equal(res.statusCode, 405);

  res = mockRes();
  await handler({ mcp, auth: authAs({ source: "none" }) })(req({ summary: "x" }), res);
  assert.equal(res.statusCode, 401);

  res = mockRes();
  await handler({ mcp, auth: authAs({ ...AGENT_AUTH, source: "oauth" }) })(req({ summary: "x" }), res);
  assert.equal(res.statusCode, 403);

  res = mockRes();
  await handler({ mcp, auth: authAs({ ...AGENT_AUTH, scopes: ["logmem:read"] }) })(req({ summary: "x" }), res);
  assert.equal(res.statusCode, 403);
  assert.match(json(res).error, /read-only/);

  res = mockRes();
  await handler({ mcp, log })(req({ summary: "reach me at pat@example.com" }), res);
  assert.equal(res.statusCode, 400);
  assert.equal(logged.at(-1).reason, "sensitive");
  assert.ok(!JSON.stringify(logged).includes("pat@example.com"), "rejects are logged without the text");

  res = mockRes();
  await handler({ mcp })(req({ summary: "x", extra: 1 }), res);
  assert.equal(res.statusCode, 400);
});

test("agent-note: 429 after the per-key hourly limit, counted in Redis", async () => {
  const redis = createMemoryRedis();
  const now = Date.UTC(2026, 10, 29, 15, 10);
  for (let i = 0; i < NOTES_PER_HOUR; i += 1) assert.equal(await underHourlyLimit(redis, "ak_x", now), true);
  assert.equal(await underHourlyLimit(redis, "ak_x", now), false);
  assert.equal(await underHourlyLimit(redis, "ak_y", now), true, "each key has its own count");
  assert.equal(await underHourlyLimit(redis, "ak_x", now + 3_600_000), true, "the next hour starts fresh");

  const res = mockRes();
  await handler({ mcp: async () => assert.fail("mcp must not run"), limiter: async () => false })(req({ summary: "x" }), res);
  assert.equal(res.statusCode, 429);
  assert.equal(res.headers["retry-after"], "3600");
});

test("agent-note: forwards one logmem_note and the real tool writes it as the key's agent", async () => {
  const redis = createMemoryRedis();
  const calls = [];
  const res = mockRes();
  await handler({ mcp: realNoteMcp(redis, calls) })(
    req({ summary: "Bentley took a call from a roofing company and booked a demo.", lead: "hot", callType: "call" }, { "mcp-session-id": "spoof.1" }),
    res,
  );
  assert.equal(res.statusCode, 200, JSON.stringify(res.body));
  const body = json(res);
  assert.equal(body.ok, true);
  assert.ok(body.trail);
  assert.deepEqual(Object.keys(body).sort(), ["ok", "trail"]);

  assert.equal(calls.length, 1);
  const fwd = calls[0];
  assert.deepEqual(fwd.body.params, {
    name: "logmem_note",
    arguments: { where: COORD, summary: "Bentley took a call from a roofing company and booked a demo.", kind: "memo", payload: { lead: "hot", callType: "call" }, targetSpace: "madez" },
  });
  assert.equal(fwd.headers.authorization, "Bearer lmk_test", "the key goes to /api/mcp to be checked there too");
  assert.equal(fwd.headers["mcp-session-id"], undefined, "a caller cannot pick a session");
  assert.equal(fwd.headers["x-logmem-surface"], "http-note");

  const lm = createLogmem({ redis, space: "madez", surface: "test", sessionId: "s2", defaultAgent: "reader", compat: false });
  const feed = (await lm.callTool("logmem_feed", { refs: [COORD], since: "1h" })).structuredContent;
  const entry = feed.entries.find((e) => e.summary.startsWith("Bentley took a call"));
  assert.ok(entry);
  assert.equal(entry.by, "agent:bentley");
  assert.equal(entry.kind, "memo");
});

test("agent-note: passes MCP refusals and its rate limit through", async () => {
  const limited = async (_fwd, res) => {
    res.setHeader("Retry-After", "30");
    res.status(429).json({ error: "rate limited" });
  };
  let res = mockRes();
  await handler({ mcp: limited })(req({ summary: "x" }), res);
  assert.equal(res.statusCode, 429);
  assert.equal(res.headers["retry-after"], "30");

  const toolFails = async (_fwd, res) => {
    res.status(200).end(JSON.stringify({ jsonrpc: "2.0", id: 1, result: { isError: true, content: [{ type: "text", text: JSON.stringify({ ok: false, error: "space is read only" }) }] } }));
  };
  res = mockRes();
  await handler({ mcp: toolFails })(req({ summary: "x" }), res);
  assert.equal(res.statusCode, 422);
  assert.equal(json(res).error, "space is read only");
});
