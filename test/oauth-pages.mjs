// Collects every page and header api/oauth/authorize.mjs can send, in a form that ignores styling.
// Not a test file itself. test/oauth-pages.test.mjs compares the result with test/fixtures/oauth-pages.json.
import { oauthRedis, withEnv, mockReq, mockRes, TEST_KEK_HEX } from "./oauth-helpers.mjs";
import { __setRedisForTests, registerClient } from "../api/oauth/_lib/storage.mjs";
import { createWorkspace, createSpace, archiveSpace, setMembership } from "../src/http/workspaces.mjs";
import { issueCookie } from "../src/http/admin-auth.mjs";
import { inviteMany } from "../src/http/invites.mjs";
import { createMemoryRedis } from "../src/lib/memory-redis.mjs";

const CB = "https://app.example/cb?keep=1&x=2";
const NAME = `Odd <b>"App"</b> & 'Co'`;
const BASE = {
  LOGMEM_OAUTH_KEK: TEST_KEK_HEX, VERCEL_ENV: undefined, LOGMEM_MANAGED: undefined, LOGMEM_CUSTOMER_DASHBOARD: undefined, LOGMEM_ISSUER: "https://logmem.test",
  LOGMEM_ADMIN_PASSWORD: "test-only-admin-password", LOGMEM_ADMIN_SECRET: undefined, LOGMEM_SPACES: "madez,fieldnotes",
  LOGMEM_REST_URL: "https://bridge.example.com/exec", LOGMEM_REST_TOKEN: "env-token", LOGMEM_REDIS_URI: undefined, ACMI_REDIS_URI: undefined,
};
const owner = "user_owner00000001", viewer = "user_viewer0000001";

/** Tags in order, with every attribute except class. Text is kept word for word, scripts byte for byte. */
export function outline(html) {
  const out = [];
  for (const m of String(html).matchAll(/<style>[\s\S]*?<\/style>|<script>([\s\S]*?)<\/script>|<!doctype html>|<(\/?[a-z][a-z0-9]*)((?:[^>"]|"[^"]*")*)>|([^<]+)/gi)) {
    if (/^<style/i.test(m[0])) continue;
    if (m[1] !== undefined) out.push(`<script>${m[1]}</script>`);
    else if (m[2]) {
      const attrs = [...m[3].matchAll(/([^\s=]+)(?:="([^"]*)")?/g)].filter((a) => a[1] !== "class").map((a) => (a[2] === undefined ? a[1] : `${a[1]}="${a[2]}"`));
      out.push(`<${[m[2], ...attrs].join(" ")}>`);
    } else if (m[4]) { const t = m[4].replace(/\s+/g, " ").trim(); if (t) out.push(t); } else out.push(m[0]);
  }
  return out;
}

export async function collectPages(mod) {
  const authorize = mod.default, pages = {};
  let swaps = [];
  const clean = (s) => swaps.reduce((t, [from, to]) => (from ? t.split(from).join(to) : t), String(s))
    .replace(/\b\d{10}\.[0-9a-f]{64}\b/g, "CSRF").replace(/lm_oauth_csrf=[0-9a-f]{32}/g, "lm_oauth_csrf=NONCE").replace(/code=[^&"]+/g, "code=CODE");
  const save = (name, res) => {
    const html = typeof res.body === "string" && /^<!doctype/i.test(res.body) ? clean(res.body) : null;
    pages[name] = { status: res.statusCode, headers: JSON.parse(clean(JSON.stringify(res.headers))), html };
  };
  const client = async (redis, client_name = NAME) => {
    __setRedisForTests(redis);
    const c = await registerClient({ client_name, redirect_uris: [CB], token_endpoint_auth_method: "none" });
    swaps.push([c.client_id, "CLIENT"]);
    return { response_type: "code", client_id: c.client_id, redirect_uri: CB, code_challenge: "x".repeat(43), code_challenge_method: "S256", state: `s"<1>&`, scope: "mcp" };
  };
  const get = async (name, query, cookie) => {
    const res = mockRes();
    await authorize(mockReq({ url: "/api/oauth/authorize?" + new URLSearchParams(query), headers: cookie ? { cookie } : {} }), res);
    save(name, res);
    return { cookie: [String(res.getHeader("set-cookie") || "").split(";")[0], cookie].filter(Boolean).join("; "), csrf_token: (String(res.body).match(/name="csrf_token" value="([^"]+)"/) || [])[1] };
  };
  const post = async (name, query, page, extra) => {
    const res = mockRes();
    await authorize(mockReq({ method: "POST", url: "/api/oauth/authorize", headers: { cookie: page.cookie }, body: { ...query, csrf_token: page.csrf_token, action: "approve", ...extra } }), res);
    save(name, res);
  };
  try {
    await withEnv(BASE, async () => {
      const q = await client(oauthRedis());
      const page = await get("own redis", q);
      await get("own redis, read only", { ...q, scope: "logmem:read" });
      await post("own redis, bad space", q, page, { space: `Bad "space"`, backend: "redis" });
      await post("own redis, bridge fields missing", q, page, { space: "notes", backend: "upstash", upstash_url: "https://x.example/exec" });
      await post("denied", q, page, { action: "deny" });
      await post("expired form", q, { ...page, csrf_token: "nope" });
      await get("unknown app", { ...q, client_id: "nobody" });
      await get("bad address", { ...q, redirect_uri: "https://evil.example/" });
      await get("sent back with an error", { ...q, response_type: "token" });
      const fleet = await get("fleet", q, issueCookie(process.env).split(";")[0]);
      await post("fleet, bad space", q, fleet, { fleet: "1", space: "other", agent: `a"b` });
      await post("fleet, approved", q, fleet, { fleet: "1", space: "madez", agent: "gemini" });
      const put = mockRes();
      await authorize(mockReq({ method: "PUT", url: "/api/oauth/authorize" }), put);
      save("wrong method", put);
    });
    await withEnv({ ...BASE, LOGMEM_MANAGED: "1" }, async () => {
      const redis = oauthRedis(), wait = createMemoryRedis();
      let session = { status: "signed-in", userId: "user_2abcDEF123ghiJKL", email: "ada+clerk_test@example.com" };
      mod.__setManagedDepsForTests({ ready: () => true, session: async () => session, redis: () => redis, waitlistRedis: () => wait });
      const q = await client(redis);
      await get("managed, not invited", q);
      await inviteMany([session.email], { redis });
      const page = await get("managed", q);
      await post("managed, bad agent name", q, page, { agent: "Not A Name!" });
      await post("managed, approved", q, page, {});
      session = { status: "signed-out", signInUrl: "https://accounts.example/sign-in" };
      await get("managed, signed out", q);
      await post("managed, sign-in expired", q, page, {});
      mod.__setManagedDepsForTests({ ready: () => false });
      await get("managed, not set up", q);
    });
    await withEnv({ ...BASE, LOGMEM_MANAGED: "1", LOGMEM_CUSTOMER_DASHBOARD: "1" }, async () => {
      const redis = oauthRedis(), deps = { redis };
      const { workspace: w, space: s } = await createWorkspace({ userId: owner, name: `Home & "Gauge"`, firstSpaceName: "Ops", requestId: "create-001" }, deps);
      const { space: o } = await createSpace({ userId: owner, workspaceId: w.id, name: "Old notes", requestId: "space-002" }, deps);
      swaps.push([w.id, "WORKSPACE"], [s.id, "SPACE-1"], [o.id, "SPACE-2"]);
      await setMembership({ actorId: owner, workspaceId: w.id, userId: viewer, role: "viewer", spaces: { [s.id]: { role: "viewer", canApprove: false } }, allSpaces: false, requestId: "viewer-001" }, deps);
      let userId = owner;
      mod.__setManagedDepsForTests({ ready: () => true, redis: () => redis, session: async () => ({ status: "signed-in", userId, email: "member@example.com" }) });
      const q = await client(redis, "Codex");
      const page = await get("workspace", q);
      await post("workspace, no space picked", q, page, { spaceChoice: "" });
      await archiveSpace({ userId: owner, workspaceId: w.id, spaceId: o.id, requestId: "archive-001" }, deps);
      await get("workspace, one space blocked", q);
      await post("workspace, blocked space picked", q, page, { spaceChoice: `${w.id}/${o.id}` });
      userId = viewer;
      await get("workspace, view only", q);
      userId = owner;
      await archiveSpace({ userId: owner, workspaceId: w.id, spaceId: s.id, requestId: "archive-002" }, deps);
      await get("workspace, every space blocked", q);
      userId = "user_stranger0001";
      await get("workspace, none", q);
    });
  } finally {
    mod.__setManagedDepsForTests(null);
    __setRedisForTests(null);
  }
  return pages;
}

/** What the fixture holds: the form (or the message) with its order, fields, values, scripts and words. */
export function contract(pages) {
  return Object.fromEntries(Object.entries(pages).map(([name, p]) => {
    const html = p.html, form = html && html.match(/<form[\s\S]*<\/form>/);
    const body = html && (form ? form[0] : (html.match(/<h1[\s\S]*<\/p>/) || html.match(/<p data-callback[\s\S]*<\/p>/))[0]);
    return [name, { status: p.status, headers: p.headers, head: html && outline(html.match(/<head>[\s\S]*<\/head>/)[0]).filter((t) => !/^<link /.test(t)), body: body && outline(body) }];
  }));
}
