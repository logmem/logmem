// /api/agent-note: a flat-body write route for agent consoles that hide MCP write tools (Bentley, Nov 29).
import { test } from "node:test";
import assert from "node:assert/strict";
import { createAgentNoteHandler, noteArgs, DEFAULT_WHERE } from "../api/agent-note.mjs";
import { createMemoryRedis } from "../src/lib/memory-redis.mjs";
import { createLogmem } from "../src/server.mjs";
import { mockReq, mockRes } from "./oauth-helpers.mjs";

const AGENT_AUTH = { source: "agent-key", agent: "bentley", keyId: "ak_aaaaaaaaaaaa", space: "madez", backend: { url: "x", token: "y" } };
const authAs = (a) => async () => a;
const req = (body, headers = {}) => mockReq({ method: "POST", url: "/api/agent-note", body, headers: { authorization: "Bearer lmk_test", ...headers } });

/** A stand-in for /api/mcp that runs the real logmem_note tool against an in-memory store. */
function realNoteMcp(redis, calls = []) {
  return async (fwd, res) => {
    calls.push(fwd);
    const lm = createLogmem({ redis, space: "madez", surface: "agent-note", sessionId: "s1", defaultAgent: "bentley", compat: false });
    const { name, arguments: args } = fwd.body.params;
    const result = await lm.callTool(name, args);
    res.status(200).setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ jsonrpc: "2.0", id: fwd.body.id, result }));
  };
}

test("noteArgs: defaults, allowed places and kinds, and plain refusals", () => {
  assert.deepEqual(noteArgs({ summary: " Called back the lead. " }, "bentley").args, { where: DEFAULT_WHERE, summary: "Called back the lead.", kind: "memo" });
  assert.equal(noteArgs({ summary: "x", where: "agent:bentley", kind: "problem" }, "bentley").args.where, "agent:bentley");
  assert.equal(noteArgs({ summary: "x", trail: "bentleyCall-20261129" }, "bentley").args.trail, "bentleyCall-20261129");
  assert.equal(noteArgs({ summary: "x", trail: "bad trail!" }, "bentley").args.trail, undefined);
  assert.match(noteArgs({}, "bentley").error, /summary is required/);
  assert.match(noteArgs(null, "bentley").error, /JSON object/);
  assert.match(noteArgs({ summary: "x".repeat(1001) }, "bentley").error, /over 1000/);
  assert.match(noteArgs({ summary: "x", kind: "decided" }, "bentley").error, /kind must be/);
  assert.match(noteArgs({ summary: "x", kind: "handoff" }, "bentley").error, /kind must be/);
  assert.match(noteArgs({ summary: "x", where: "agent:muse" }, "bentley").error, /where must be/);
  assert.match(noteArgs({ summary: "x", where: "job:launch" }, "bentley").error, /where must be/);
});

test("agent-note: only POST, only an agent key with write scope", async () => {
  const mcp = async () => assert.fail("mcp must not run");
  let res = mockRes();
  await createAgentNoteHandler({ auth: authAs(AGENT_AUTH), mcp })(mockReq({ method: "GET" }), res);
  assert.equal(res.statusCode, 405);

  res = mockRes();
  await createAgentNoteHandler({ auth: authAs({ source: "none" }), mcp })(req({ summary: "x" }), res);
  assert.equal(res.statusCode, 401);

  res = mockRes();
  await createAgentNoteHandler({ auth: authAs({ ...AGENT_AUTH, source: "oauth" }), mcp })(req({ summary: "x" }), res);
  assert.equal(res.statusCode, 403);

  res = mockRes();
  await createAgentNoteHandler({ auth: authAs({ ...AGENT_AUTH, scopes: ["logmem:read"] }), mcp })(req({ summary: "x" }), res);
  assert.equal(res.statusCode, 403);

  res = mockRes();
  await createAgentNoteHandler({ auth: authAs(AGENT_AUTH), mcp })(req({ summary: "x", where: "channel:secrets" }), res);
  assert.equal(res.statusCode, 400);
});

test("agent-note: forwards one logmem_note call and the real tool writes the entry", async () => {
  const redis = createMemoryRedis();
  const calls = [];
  const res = mockRes();
  await createAgentNoteHandler({ auth: authAs(AGENT_AUTH), mcp: realNoteMcp(redis, calls) })(
    req({ summary: "Bentley took a call from a warm lead and booked a demo.", kind: "progress" }, { "mcp-session-id": "spoof.1" }),
    res,
  );
  assert.equal(res.statusCode, 200, JSON.stringify(res.body));
  const body = typeof res.body === "string" ? JSON.parse(res.body) : res.body;
  assert.equal(body.ok, true);
  assert.equal(body.where, DEFAULT_WHERE);
  assert.ok(body.trail);

  assert.equal(calls.length, 1);
  const fwd = calls[0];
  assert.deepEqual(fwd.body.params, {
    name: "logmem_note",
    arguments: { where: DEFAULT_WHERE, summary: "Bentley took a call from a warm lead and booked a demo.", kind: "progress" },
  });
  assert.equal(fwd.headers.authorization, "Bearer lmk_test", "the key is passed through for /api/mcp to check");
  assert.equal(fwd.headers["mcp-session-id"], undefined, "a caller cannot pick a session");
  assert.equal(fwd.headers.accept, "application/json");

  const lm = createLogmem({ redis, space: "madez", surface: "test", sessionId: "s2", defaultAgent: "reader", compat: false });
  const feed = (await lm.callTool("logmem_feed", { refs: [DEFAULT_WHERE], since: "1h" })).structuredContent;
  assert.ok(feed.entries.some((e) => e.summary.startsWith("Bentley took a call") && e.by === "agent:bentley"));
});

test("agent-note: passes MCP refusals and rate limits through", async () => {
  const limited = async (_fwd, res) => {
    res.setHeader("Retry-After", "30");
    res.status(429).json({ error: "rate limited" });
  };
  let res = mockRes();
  await createAgentNoteHandler({ auth: authAs(AGENT_AUTH), mcp: limited })(req({ summary: "x" }), res);
  assert.equal(res.statusCode, 429);
  assert.equal(res.headers["retry-after"], "30");

  const toolFails = async (fwd, res) => {
    res.status(200).end(JSON.stringify({ jsonrpc: "2.0", id: 1, result: { isError: true, content: [{ type: "text", text: JSON.stringify({ ok: false, error: "summary too long" }) }] } }));
  };
  res = mockRes();
  await createAgentNoteHandler({ auth: authAs(AGENT_AUTH), mcp: toolFails })(req({ summary: "x" }), res);
  assert.equal(res.statusCode, 422);
  const body = typeof res.body === "string" ? JSON.parse(res.body) : res.body;
  assert.equal(body.error, "summary too long");
});
