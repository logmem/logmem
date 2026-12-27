// Runs the real API routes and lib/server/auth.ts of the Next dashboard, with no build and no network.
// Only the edges are stand-ins: Next.js, React cache, the Clerk session and the Redis connection.
import { existsSync, globSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createMemoryRedis } from "../src/lib/memory-redis.mjs";
import { createWorkspace } from "../src/http/workspaces.mjs";

export const APP = "apps/dashboard/app";
export const OWNER = "user_owner0000000001";
const HOST = "app.logmem.test", ORIGIN = `https://${HOST}`;

/** What the stand-ins answer with. A test changes these fields. */
export const world = globalThis.__dashboardWorld = { redis: null, session: null, headers: new Headers(), calls: [] };

const js = (code) => "data:text/javascript," + encodeURIComponent(code);
const STANDINS = {
  "server-only": js(""),
  react: js("export const cache = (fn) => fn;"),
  "next/headers": js("const w = globalThis.__dashboardWorld; export const headers = async () => w.headers; export const cookies = async () => ({ get: () => undefined, delete() {} });"),
  "next/navigation": js("export const redirect = (to) => { throw Object.assign(new Error('NEXT_REDIRECT'), { redirect: to }); };"),
  "next/server": js("export const NextResponse = Response; export const after = () => {};"),
};
const CLERK = js("export const customerSession = async () => globalThis.__dashboardWorld.session;");
const REDIS = js("export const nativeRedisCall = async (uri, ...cmd) => { const w = globalThis.__dashboardWorld; w.calls.push(cmd); return w.redis(...cmd); };");

registerHooks({
  resolve(name, context, next) {
    const fromApp = context.parentURL?.includes("/apps/dashboard/");
    if (fromApp && STANDINS[name]) return { url: STANDINS[name], shortCircuit: true };
    if (name.endsWith("/clerk.mjs")) return { url: CLERK, shortCircuit: true };
    if (name.endsWith("/redis-native.mjs")) return { url: REDIS, shortCircuit: true };
    // The bundler finds './auth' as auth.ts. Node needs the ending.
    if (fromApp && name.startsWith(".") && !/\.\w+$/.test(name)) {
      const url = new URL(`${name}.ts`, context.parentURL);
      if (existsSync(fileURLToPath(url))) return { url: url.href, shortCircuit: true };
    }
    return next(name, context);
  },
});
// Never a real backend from the shell that runs the tests.
for (const name of Object.keys(process.env)) if (/^(LOGMEM|ACMI|UPSTASH|SQUARE|RESEND|AI_GATEWAY)_/.test(name)) delete process.env[name];
process.env.NODE_ENV = "test";
process.env.LOGMEM_CUSTOMER_DASHBOARD = "1";
process.env.LOGMEM_CUSTOMER_REDIS_URI = "redis://stand-in:6379";

const load = (path) => import(pathToFileURL(path).href);
export const loadAuth = () => load("apps/dashboard/lib/server/auth.ts");

/** Every method of every API route in the app folder, so a new route joins the tests by itself. */
export async function apiRoutes() {
  const out = [];
  for (const file of globSync(`${APP}/api/**/route.ts`).sort()) {
    const mod = await load(file);
    const path = file.slice(APP.length, -"/route.ts".length);
    for (const method of ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"]) if (mod[method]) out.push({ file, path, method, handler: mod[method] });
  }
  return out;
}

/** The body and the X-LogMem-Intent of a request that is valid for the route. */
export const VALID = {
  "/api/admin/billing": { intent: "admin-billing", body: { workspaceId: "w", plan: "pro", requestId: "request-0003" } },
  "/api/claims": { intent: "space-claims", body: { action: "inspect", token: "x" } },
  "/api/invitations": { intent: "memberships" },
  "/api/space/[space]/actions": { intent: "work", body: { op: "create_job", job: "job-new", title: "New", request_id: "request-0001" } },
  "/api/space/[space]/billing": { intent: "billing", body: { action: "update_contact", billingEmail: "a@example.test", requestId: "request-0004" } },
  "/api/space/[space]/chat": { intent: "chat", body: { history: [{ role: "user", text: "What needs me?" }] } },
  "/api/space/[space]/checkout": { intent: "checkout", body: { plan: "pro", interval: "monthly", requestId: "request-0002" } },
  "/api/space/[space]/claims": { intent: "space-claims", body: { action: "list" } },
  "/api/space/[space]/members": { intent: "memberships", body: { action: "invite", email: "b@example.test", role: "viewer", spaces: {}, allSpaces: true, requestId: "request-0005" } },
  "/api/space/[space]/portability": { intent: "space-io", body: { action: "export-space", mode: "full" } },
  "/api/workspaces": { intent: "workspace", body: { action: "open-personal-space" } },
  "/api/workspaces/import": { intent: "space-io", body: { workspaceId: "w", action: "import-plan" } },
};

/** Calls a route the way Next.js does. A redirect comes back as { redirect }. */
export async function call(route, { space, body = {}, headers = {} } = {}) {
  const path = route.path.replace("[space]", space);
  world.headers = new Headers({ host: HOST, cookie: "__session=x", "x-logmem-path": path, "content-type": "application/json", origin: ORIGIN, ...headers });
  for (const [k, v] of [...world.headers]) if (v === "none") world.headers.delete(k);
  const req = new Request(ORIGIN + path, { method: route.method, headers: world.headers, body: route.method === "GET" ? undefined : JSON.stringify(body) });
  try {
    const res = await route.handler(req, { params: Promise.resolve({ space }) });
    const text = await res.text();
    return { status: res.status, text, json: () => JSON.parse(text) };
  } catch (error) {
    if (error.redirect) return { redirect: error.redirect };
    throw error;
  }
}

export async function newSpace() {
  world.redis = createMemoryRedis();
  world.session = { status: "signed-in", userId: OWNER, email: "owner@example.test", sessionId: "sess_1" };
  world.calls.length = 0;
  const { workspace, space } = await createWorkspace({ userId: OWNER, name: "Acme", firstSpaceName: "Ops", requestId: "req-front-01" }, { redis: world.redis });
  return { redis: world.redis, workspace, space: space.id };
}
