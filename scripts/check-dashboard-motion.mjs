#!/usr/bin/env node
// Checks the page changes of the dashboard in a real browser: outline, Back, scroll place, redirects and presses.
//   npm run check:motion -- live   runs only the checks of live changes, and `pages` only those of page changes
//   npm run check:motion          needs `npm ci` here and in apps/dashboard, and an installed Chrome
// The dashboard needs a sign-in, so this builds a copy in a temporary folder. In that copy only, sample data
// replaces the store and a fixed demo person replaces the sign-in. It listens on 127.0.0.1 and is removed at the end.
import { spawn, spawnSync } from "node:child_process";
import { constants, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const PORT = Number(process.env.PORT || 3191);
const BASE = `http://127.0.0.1:${PORT}`;
const SPACE = "/space/fieldnotes/";
const OUTLINE = '[tabindex="-1"] > [aria-busy="true"]';
const { chromium } = createRequire(join(ROOT, "package.json"))("playwright");

function buildCopy(dir) {
  const copy = (from, to) => {
    // Node copies every byte, which is over 500 MB of packages. A clone on a Mac shares them, and needs almost nothing.
    if (process.platform === "darwin" && spawnSync("cp", ["-Rc", from, to]).status === 0) return;
    cpSync(from, to, { recursive: true, mode: constants.COPYFILE_FICLONE, verbatimSymlinks: true });
  };
  for (const f of ["api", "cloud", "content", "docs", "packages", "plugins", "public", "scripts", "skills", "src", "apps", "package.json", "server.json"]) copy(join(ROOT, f), join(dir, f));
  // A git worktree has no packages of its own, so look in the folders above too.
  let at = ROOT;
  while (!existsSync(join(at, "node_modules/redis"))) {
    if (dirname(at) === at) throw new Error("Run `npm ci` in the root folder first.");
    at = dirname(at);
  }
  copy(realpathSync(join(at, "node_modules")), join(dir, "node_modules"));
  const app = join(dir, "apps/dashboard");
  // The copy never holds a build or a secret of this folder.
  rmSync(join(app, ".next"), { recursive: true, force: true });
  for (const at of [dir, app]) for (const f of readdirSync(at)) if (f.startsWith(".env")) rmSync(join(at, f));
  // The checks do not ask the chat anything, so an older install without its package gets a stand-in.
  if (!existsSync(join(dir, "node_modules/ai"))) {
    mkdirSync(join(dir, "node_modules/ai"));
    writeFileSync(join(dir, "node_modules/ai/package.json"), '{"name":"ai","version":"0.0.0","type":"module","main":"index.js"}');
    writeFileSync(join(dir, "node_modules/ai/index.js"), 'export const generateText = async () => ({ text: "" });\n');
  }

  // The sample day of scripts/dev-site.mjs.
  const site = readFileSync(join(ROOT, "scripts/dev-site.mjs"), "utf8");
  const start = site.indexOf('  const { createMemoryRedis } = await import("../src/lib/memory-redis.mjs");\n  const { runDay }');
  const end = site.indexOf('  const backend = await import("../src/lib/backend.mjs");', start);
  if (start < 0 || end < 0) throw new Error("scripts/dev-site.mjs changed: the sample data was not found.");
  const seed = join(dir, "scripts/motion-seed.mjs");
  writeFileSync(seed, `import { randomBytes } from "node:crypto";\nprocess.env.LOGMEM_DECIDE_SECRET = randomBytes(32).toString("hex");\nprocess.env.LOGMEM_ADMIN_ID ||= "admin";\nexport async function seed() {\n${site.slice(start, end)}  return redis;\n}\n`);

  writeFileSync(join(app, "lib/clerk-stub.tsx"), `'use client';
const P = ({ children }: any) => children ?? null;
export const ClerkProvider = P, ClerkLoaded = P, SignOutButton = P;
export const SignIn = (_: any) => null, UserButton = (_: any) => null;
const getToken = async (_?: any) => 't';
export const useAuth = () => ({ getToken });
`);
  for (const part of ["app", "components", "lib"]) {
    for (const f of readdirSync(join(app, part), { recursive: true })) {
      if (!/\.tsx?$/.test(f) || f.endsWith("clerk-stub.tsx")) continue;
      const src = readFileSync(join(app, part, f), "utf8");
      if (src.includes("'@clerk/nextjs'")) writeFileSync(join(app, part, f), src.replaceAll("'@clerk/nextjs'", "'@/lib/clerk-stub'"));
    }
  }
  writeFileSync(join(app, "proxy.ts"), `import { NextResponse, type NextRequest } from 'next/server';
import { PATH_HEADER } from './lib/server/routes.mjs';
export default function proxy(req: NextRequest) {
  const headers = new Headers(req.headers);
  headers.set(PATH_HEADER, req.nextUrl.pathname);
  return NextResponse.next({ request: { headers } });
}
export const config = { matcher: ['/space/(.*)', '/api/(.*)'] };
`);
  // Two cookies steer a page: \`wait\` is a delay in ms, \`mode\` is crash:<page> or go:<from>:<to>.
  writeFileSync(join(app, "lib/server/auth.ts"), `import 'server-only';
import { cache } from 'react';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { PATH_HEADER, safeReturnTo, spacePath, validSpaceId } from './routes.mjs';
export { safeReturnTo, spacePath, validSpaceId };
export type SpaceAction = string;
const G = globalThis as any;
// Each space has its own store, so a check that saves does not change the page of another check.
const redisOf = (space: string) => async (...a: any[]) => { const all = (G.__sample ??= {}); all[space] ??= import(/* turbopackIgnore: true */ ${JSON.stringify(seed)}).then((m) => m.seed()); return (await all[space])(...a); };
const permissions = Object.fromEntries(['canWrite', 'canApprove', 'canExport', 'canImport', 'canManageConnections', 'canManageMembers', 'canShareSnapshot', 'canTransfer', 'canCreateSpace'].map((k) => [k, true]));
export async function requireSession(_r?: string): Promise<any> { return { req: { headers: {} }, session: { userId: 'u1', status: 'signed-in' } }; }
export const requireSuspended = requireSession;
export async function listMySpaces(_r?: string): Promise<any[]> { return [{ id: 'w1', name: 'Demo', role: 'owner', spaces: [{ id: 'fieldnotes', name: 'Field Notes' }] }]; }
export const requireSpace = cache(async (space: string, _a: any = 'read'): Promise<any> => {
  const jar = await cookies(), path = (await headers()).get(PATH_HEADER) ?? '';
  if (!path.startsWith('/api/')) {
    await new Promise((r) => setTimeout(r, Number(jar.get('wait')?.value ?? 0)));
    const [what, on, to] = (jar.get('mode')?.value ?? '').split(':');
    if (what === 'crash' && path.endsWith(on)) throw new Error('check');
    if (what === 'go' && path.endsWith(on)) redirect('/space/' + space + '/' + to);
  }
  return { workspaceId: 'w1', spaceId: space, namespace: 'fieldnotes', person: 'human:admin', userId: 'u1', role: 'owner', isFleetAdmin: false, permissions, redis: redisOf(space), revalidate: async () => {}, space: { id: space, name: 'Field Notes', status: 'active' }, workspace: { id: 'w1', name: 'Demo' } };
});
`);
  // Saves go to the sample store too.
  const actions = join(app, "app/api/space/[space]/actions/route.ts");
  const route = readFileSync(actions, "utf8");
  if (!route.includes("customerRedis(process.env)")) throw new Error("The actions route changed: the store was not found.");
  writeFileSync(actions, route.replace("customerRedis(process.env)", "viewer.redis"));
  // Saves that only an agent can do, such as a new milestone.
  mkdirSync(join(app, "app/api/space/[space]/check-agent"));
  writeFileSync(join(app, "app/api/space/[space]/check-agent/route.ts"), `import { requireSpace } from '@/lib/server/auth';
export async function POST(req: Request, { params }: { params: Promise<{ space: string }> }) {
  const { redis } = await requireSpace((await params).space);
  const { createLogmem }: any = await import(/* turbopackIgnore: true */ ${JSON.stringify(join(dir, "src/server.mjs"))});
  const { tool, ...fields } = await req.json();
  await createLogmem({ redis, space: 'fieldnotes', sessionId: 'check', surface: 'dev', defaultAgent: 'quill' }).callTool(tool, { ...fields, targetSpace: 'fieldnotes' });
  return Response.json({ ok: true });
}
`);
  // The store and the routes load this file apart from each other, so its list of scripts is shared.
  const lua = join(dir, "src/lib/lua-scripts.mjs");
  const list = "const scripts = new Map();";
  const scripts = readFileSync(lua, "utf8");
  if (!scripts.includes(list)) throw new Error("src/lib/lua-scripts.mjs changed: the list of scripts was not found.");
  writeFileSync(lua, scripts.replace(list, "const scripts = (globalThis.__sampleScripts ??= new Map());"));
  const built = spawnSync(process.execPath, ["node_modules/next/dist/bin/next", "build"], { cwd: app, encoding: "utf8" });
  if (built.status !== 0) throw new Error(`The copy does not build.\n${(built.stdout + built.stderr).slice(-3000)}`);
  // The server does not need the build cache, and it is the largest part of the copy.
  rmSync(join(app, ".next/cache"), { recursive: true, force: true });
  return app;
}

async function check(browser) {
  let failed = 0;
  const say = (name, ok, more = "") => { if (!ok) failed += 1; console.log(ok ? "ok  " : "FAIL", name, more); };
  const open = async (page, { wait = 0, mode, size = { width: 1440, height: 900 }, reduced = false, space = "fieldnotes" } = {}) => {
    const context = await browser.newContext({ viewport: size, reducedMotion: reduced ? "reduce" : "no-preference" });
    // Notes each movement that a page starts. `from` is where the element comes from.
    await context.addInitScript(() => {
      window.moves = [];
      const animate = Element.prototype.animate;
      Element.prototype.animate = function (frames, options) {
        const a = animate.call(this, frames, options);
        const from = frames?.[0] ?? {};
        const kind = from.transformOrigin ? "title" : from.backgroundPosition ? "picture" : options.delay !== undefined ? "row" : from.transform ? "content" : "fade";
        const note = { kind, text: this.textContent.trim().slice(0, 80), from: from.transform ?? "", id: options.id ?? "", row: this.dataset.liveRow ?? "", list: this.hasAttribute("data-live-list"), at: performance.now(), outline: Boolean(this.closest('[tabindex="-1"]')) };
        window.moves.push(note);
        requestAnimationFrame(() => { note.wider = document.documentElement.scrollWidth - document.documentElement.clientWidth; });
        queueMicrotask(() => { note.start = a.currentTime; });
        // How solid a title is on its way, with all the parts around it.
        if (kind === "title") requestAnimationFrame(() => { note.solid = 1; for (let el = this; el; el = el.parentElement) note.solid *= Number(getComputedStyle(el).opacity); const b = this.getBoundingClientRect(); note.top = this.contains(document.elementFromPoint(b.x + 12, b.y + b.height / 2)); });
        return a;
      };
    });
    const set = (name, value) => context.addCookies([{ name, value: String(value), url: BASE }]);
    if (mode) await set("mode", mode);
    const p = await context.newPage();
    p.setDefaultTimeout(10000);
    await p.goto(`${BASE}/space/${space}/${page}`);
    await p.waitForSelector("main h1:visible");
    await p.waitForTimeout(500);
    await set("wait", wait);
    p.wait = (ms) => set("wait", ms);
    p.go = (to) => p.evaluate((href) => [...document.querySelectorAll("a[href]")].find((a) => a.getAttribute("href") === href).click(), SPACE + to);
    p.outline = () => p.$(OUTLINE).then(Boolean);
    p.done = () => p.waitForFunction((s) => !document.querySelector(s), OUTLINE);
    p.title = () => p.textContent("main h1:visible");
    p.y = () => p.evaluate(() => Math.round(window.scrollY));
    p.back = () => p.evaluate(() => window.history.back());
    p.moves = (kind) => p.evaluate((k) => window.moves.filter((m) => !k || m.kind === k), kind);
    p.forget = () => p.evaluate(() => { window.moves.length = 0; });
    p.rest = () => p.evaluate(() => [...document.querySelectorAll("main *")].filter((el) => el.getAnimations().some((a) => a.id !== "tint" && !(a instanceof CSSAnimation) && !(a instanceof CSSTransition))).length);
    p.head = () => p.evaluate(() => { const el = [...document.querySelectorAll("main h1")].find((h) => h.getClientRects().length); const r = el.getBoundingClientRect(); return { text: el.textContent, left: r.left, top: r.top }; });
    /** The first record on this page that opens at its top: the title in its row, and the link to it. */
    p.record = (kind) => p.evaluate((part) => {
      for (const el of document.querySelectorAll(`[data-title*="/${part}/"]`)) {
        const link = [...document.querySelectorAll("main a[href]")].find((a) => a.getAttribute("href") === el.dataset.title && a.getClientRects().length);
        if (link && el.getClientRects().length) return { path: el.dataset.title, text: el.textContent };
      }
      return null;
    }, kind);
    p.follow = (path) => p.evaluate((href) => [...document.querySelectorAll("main a[href]")].find((a) => a.getAttribute("href") === href && a.getClientRects().length).click(), path);
    return p;
  };
  const small = { width: 1000, height: 420 };
  const cases = [
    ...["activity", "inbox", "work"].flatMap((from) => [0, 800].map((wait) => async () => {
      const p = await open(from, { wait, size: small });
      await p.evaluate(() => window.scrollTo(0, 300));
      await p.waitForTimeout(300);
      const before = await p.y();
      await p.go("agents");
      await p.waitForURL("**/agents");
      await p.done();
      await p.waitForTimeout(400);
      const top = await p.y();
      await p.back();
      await p.waitForURL(`**/${from}`);
      await p.waitForTimeout(1200);
      say(`Back to ${from} (${wait} ms) returns to the same place`, before > 0 && top === 0 && (await p.y()) === before, `${before} -> ${top} -> ${await p.y()}`);
    })),
    async () => {
      const p = await open("today");
      await p.go("inbox");
      await p.waitForURL("**/inbox");
      await p.waitForTimeout(500);
      await p.wait(2500);
      await p.evaluate(() => window.scrollTo(0, 200));
      const before = await p.y();
      await p.go("work");
      await p.waitForSelector(OUTLINE);
      await p.back();
      await p.waitForTimeout(700);
      say("Back during a load returns the page that was left", p.url().endsWith("/inbox") && !(await p.outline()) && (await p.y()) === before);
      await p.waitForTimeout(2500);
      say("  and it stays", p.url().endsWith("/inbox"));
    },
    async () => {
      const p = await open("today", { wait: 1200 });
      await p.go("inbox");
      await p.waitForSelector(OUTLINE);
      await p.go("work");
      await p.waitForTimeout(150);
      const shown = await p.textContent(`${OUTLINE} h1`);
      await p.waitForURL("**/work");
      await p.done();
      say("the second click wins", shown === "Work" && (await p.title()) === "Work");
    },
    async () => {
      const p = await open("today", { wait: 600, mode: "go:work:today" });
      await p.go("work");
      await p.waitForSelector(OUTLINE);
      await p.waitForTimeout(2500);
      say("a redirect to the same address ends the outline", !(await p.outline()) && (await p.isVisible("main h1")));
    },
    async () => {
      const p = await open("today", { wait: 600, mode: "go:work:agents" });
      await p.go("work");
      await p.waitForURL("**/agents");
      await p.waitForTimeout(500);
      say("a redirect to another page ends the outline", !(await p.outline()) && (await p.title()) === "Agents");
    },
    async () => {
      const p = await open("today", { wait: 600, mode: "crash:work" });
      await p.go("work");
      await p.waitForSelector(OUTLINE);
      await p.waitForTimeout(2500);
      say("a page that fails shows the error page", !(await p.outline()) && /could not load/i.test(await p.evaluate(() => document.body.innerText)));
    },
    async () => {
      const p = await open("today", { wait: 9500 });
      await p.go("work");
      await p.waitForSelector('main a:has-text("Reload")');
      const slow = /Still loading/.test(await p.textContent("main"));
      await p.done();
      say("a slow page says so, and then opens", slow && (await p.title()) === "Work");
    },
    async () => {
      const p = await open("today", { wait: 800 });
      await p.locator(`nav a[href="${SPACE}inbox"]:visible`).first().click({ modifiers: ["ControlOrMeta"] });
      await p.waitForTimeout(300);
      say("a click for a new tab changes nothing here", !(await p.outline()) && p.url().endsWith("/today"));
    },
    async () => {
      const p = await open("today", { wait: 1200 });
      await p.keyboard.press("ControlOrMeta+k");
      await p.waitForSelector("dialog[open]");
      await p.keyboard.type("Work");
      await p.waitForTimeout(500);
      await p.keyboard.press("Enter");
      await p.waitForTimeout(400);
      say("quick search shows the outline", (await p.outline()) && !(await p.$("dialog[open]")));
    },
    async () => {
      const p = await open("today", { wait: 1200, size: { width: 390, height: 844 } });
      await p.click('button:has-text("More")');
      await p.click('#mobile-more-sheet a:has-text("Agents")');
      await p.waitForTimeout(350);
      say("the phone sheet closes and shows the outline", (await p.outline()) && !(await p.$("#mobile-more-sheet")));
    },
    ...[["activity", ".lm-log-row"], ["inbox", "button.lm-fold"], ["inbox", 'button:has-text("Request map")'], ["inbox", "button.lm-choice"], ["health", "a.lm-stat-tile"], ["health", "main summary"]].map(([page, sel]) => async () => {
      const p = await open(page);
      const el = p.locator(sel).filter({ visible: true }).first();
      await el.scrollIntoViewIfNeeded();
      const box = await el.boundingBox();
      let lost = 0;
      for (const x of [box.x + 3, box.x + 8, box.x + box.width - 3]) {
        await el.evaluate((node) => { window.hit = false; window.addEventListener("click", (e) => { window.hit = node.contains(e.target); e.preventDefault(); e.stopPropagation(); }, { capture: true, once: true }); });
        await p.mouse.move(x, box.y + box.height / 2);
        await p.mouse.down();
        await p.waitForTimeout(200);
        await p.mouse.up();
        await p.waitForTimeout(150);
        if (!(await p.evaluate(() => window.hit))) lost += 1;
      }
      say(`a press at the edge of ${sel} counts`, lost === 0, `${Math.round(box.width)} px wide, ${lost} of 3 lost`);
    }),
  ];
  const phone = { width: 390, height: 844 };
  const wide = { width: 1440, height: 900 };
  for (const [from, kind] of [["work", "work"], ["plans", "plans"], ["agents", "agents"], ["knowledge", "knowledge"], ["inbox", "tasks"], ["inbox", "agents"], ["today", "decisions"], ["today", "agents"]]) {
    for (const size of [wide, phone]) cases.push(async () => {
      const name = `${from} to ${kind} at ${size.width} px`;
      const p = await open(from, { wait: 900, size });
      const r = await p.record(kind);
      if (!r) return say(`${name}: a record to open`, false);
      await p.evaluate((k) => document.querySelector(`[data-title="${CSS.escape(k)}"]`).scrollIntoView({ block: "center" }), r.path);
      await p.waitForTimeout(200);
      await p.forget();
      await p.follow(r.path);
      await p.waitForSelector(OUTLINE);
      await p.waitForTimeout(450);
      const sketch = await p.head();
      await p.done();
      await p.waitForTimeout(500);
      const real = await p.head();
      const off = Math.max(Math.abs(sketch.left - real.left), Math.abs(sketch.top - real.top));
      say(`${name}: the page never gets wider than the screen`, (await p.moves()).every((m) => m.wider === 0), `${Math.max(...(await p.moves()).map((m) => m.wider))} px`);
      say(`${name}: the title is there at once and stays`, sketch.text === r.text && real.text === r.text && off <= 1, `${Math.round(off * 10) / 10} px`);
      if (size === wide) {
        const there = await p.moves("title");
        const travelled = there.length === 1 && there[0].top ? 1 : 0;
        await p.forget();
        await p.wait(2000);
        await p.back();
        await p.waitForTimeout(700);
        const [back] = await p.moves("title");
        const seen = await p.evaluate((k) => { const el = [...document.querySelectorAll(`[data-title="${CSS.escape(k)}"]`)].find((x) => x.getClientRects().length); const b = el?.getBoundingClientRect(); return Boolean(b && b.bottom > 0 && b.top < innerHeight); }, r.path);
        say(`${name}: the title travels there and back, above the cards`, travelled === 1 && (seen ? back?.text === r.text && back.solid === 1 && back.top : !back) && !(await p.moves("row")).length, `${travelled}, ${back ? back.from : "row out of view"}`);
      }
    });
  }
  cases.push(
    // Each marked title has the words of the page that it opens.
    ...["work", "plans", "agents", "knowledge", "decisions", "inbox", "today", "plans/issue-15"].map((page) => async () => {
      const p = await open(page);
      const marks = await p.evaluate(() => { const seen = new Map(); for (const el of document.querySelectorAll("[data-title]")) { const k = el.dataset.title.split("/")[3]; if (!seen.has(k)) seen.set(k, [el.dataset.title, el.textContent]); } return [...seen.values()]; });
      const wrong = [];
      for (const [path, text] of marks) { await p.goto(BASE + path); await p.waitForSelector("main h1:visible"); if ((await p.head()).text !== text) wrong.push(`${path}: ${text} / ${(await p.head()).text}`); }
      say(`titles on ${page} match their pages`, marks.length > 0 && !wrong.length, `${marks.length} kinds ${wrong.join(" ")}`);
    }),
    async () => {
      const p = await open("work", { wait: 60 });
      await p.forget();
      await p.go("plans");
      await p.waitForURL("**/plans");
      await p.waitForTimeout(700);
      const content = await p.moves("content");
      const own = content.filter((m) => !m.outline);
      say("a page that arrives early continues the movement", own.length > 0 && own.every((m) => m.start > 40 && m.start < 320) && content.every((m) => m.from === "translateY(8px)"), own.map((m) => Math.round(m.start)).join(" "));
      const rows = await p.moves("row");
      say("  and its rows arrive, and nothing stays moved", rows.length > 1 && (await p.rest()) === 0);
      await p.forget();
      await p.evaluate(() => window.dispatchEvent(new Event("online")));
      await p.waitForTimeout(5000);
      say("  and a live check moves nothing", !(await p.moves()).length);
    },
    async () => {
      const p = await open("work", { size: { width: 1000, height: 420 } });
      const r = await p.record("work");
      await p.follow(r.path);
      await p.waitForURL(`**${r.path}`);
      await p.waitForTimeout(500);
      await p.forget();
      // The place that the page was left at is the top, so this row is in view. A later one is not.
      await p.back();
      await p.waitForTimeout(600);
      const at = await p.y();
      const [t] = await p.moves("title");
      const box = await p.evaluate((k) => { const b = document.querySelector(`[data-title="${CSS.escape(k)}"]`).getBoundingClientRect(); return b.bottom > 0 && b.top < innerHeight; }, r.path);
      say("Back moves a title only to a row in view", at === 0 && Boolean(t) === box, `in view: ${box}`);
    },
    async () => {
      const p = await open("work");
      const r = await p.record("work");
      await p.follow(r.path);
      await p.waitForURL(`**${r.path}`);
      await p.waitForTimeout(600);
      await p.wait(0);
      await p.forget();
      // The travel needs a list within 300 ms, so this check gives the list more time on a busy computer.
      await p.evaluate(() => { const now = performance.now.bind(performance); performance.now = () => now() / 10; });
      await p.evaluate(() => [...document.querySelectorAll(".lm-band-back")].find((a) => a.href && a.getClientRects().length).click());
      await p.waitForURL("**/work");
      await p.waitForTimeout(600);
      const t = (await p.moves("title")).find((m) => !m.outline);
      say("a fast list after the Back link shows the title on its way", t?.solid === 1, t ? `solid ${t.solid}` : "no travel");
    },
    async () => {
      const p = await open("agents");
      await p.locator("main .lm-open-all").first().hover();
      say("a marked title keeps its underline", (await p.evaluate(() => getComputedStyle(document.querySelector("main .lm-open-all [data-title]")).textDecorationLine)) === "underline");
    },
    async () => {
      const p = await open("decisions", { wait: 600 });
      await p.forget();
      await p.evaluate(() => [...document.querySelectorAll('main a[href*="#comments"]')].find((a) => a.getClientRects().length).click());
      await p.waitForSelector(OUTLINE);
      await p.done();
      await p.waitForTimeout(600);
      const top = await p.evaluate(() => document.querySelector("#comments").getBoundingClientRect().top);
      say("a link to the comments moves no title and opens there", !(await p.moves("title")).length && top > -5 && top < 900, `${Math.round(top)}`);
    },
    async () => {
      const p = await open("work", { wait: 1500 });
      const r = await p.record("work");
      await p.follow(r.path);
      await p.waitForTimeout(100);
      await p.go("agents");
      await p.waitForTimeout(500);
      const shown = (await p.head()).text;
      say("a second click during a movement leaves nothing moved", shown === "Agents" && (await p.rest()) === 0);
      await p.waitForURL("**/agents");
      await p.waitForTimeout(700);
      say("  and the second page is clean", (await p.rest()) === 0 && (await p.head()).text === "Agents");
    },
    async () => {
      const p = await open("work", { wait: 300, reduced: true });
      const r = await p.record("work");
      await p.follow(r.path);
      await p.waitForSelector(OUTLINE);
      await p.done();
      await p.back();
      await p.waitForTimeout(500);
      say("reduced motion moves nothing", !(await p.moves()).length && p.url().endsWith("/work"));
    },
    async () => {
      const p = await open("today", { wait: 400 });
      await p.go("agents");
      await p.waitForSelector(OUTLINE);
      await p.done();
      const at = await p.evaluate(() => { const b = [...document.querySelectorAll("main [data-title]")].map((el) => el.getBoundingClientRect()).filter((r) => r.height && r.bottom < innerHeight).at(-1); return [b.x + 5, b.y + b.height / 2]; });
      await p.mouse.click(...at);
      await p.waitForTimeout(250);
      say("a click on a row that still arrives counts", await p.outline());
    },
    ...[wide, phone].map((size) => async () => {
      const p = await open("today", { wait: 300, size });
      const cdp = await p.context().newCDPSession(p);
      await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
      const answer = [];
      const frames = [];
      for (const to of ["work", "inbox", "activity"]) {
        const r = await p.evaluate(async ([href, sel]) => {
          const link = [...document.querySelectorAll("a[href]")].find((a) => a.getAttribute("href") === href);
          const t0 = performance.now();
          link.click();
          let first = 0;
          let was = t0;
          const gaps = [];
          while (performance.now() - t0 < 1100) {
            await new Promise(requestAnimationFrame);
            const now = performance.now();
            if (!first && document.querySelector(sel)) first = now - t0;
            gaps.push(now - was);
            was = now;
          }
          return { first, gaps };
        }, [SPACE + to, OUTLINE]);
        answer.push(Math.round(r.first));
        frames.push(...r.gaps);
      }
      frames.sort((a, b) => a - b);
      say(`speed at ${size.width} px with a CPU 4 times slower`, Math.max(...answer) < 100 && answer.every(Boolean), `answers ${answer.join(" ")} ms, middle frame ${Math.round(frames[frames.length >> 1])} ms, slowest ${frames.slice(-4).map(Math.round).join(" ")} ms`);
    }),
  );
  const only = process.argv[2];
  const next = (only === "live" ? [] : cases).concat(only === "pages" ? [] : liveCases(open, say)).values();
  await Promise.all(Array.from({ length: 5 }, async () => {
    for (const run of next) await run().catch((e) => say("a check stopped", false, e.message.split("\n")[0]));
  }));
  return failed;
}

/** What another person changes while the page is open. Each check has its own space. */
function liveCases(open, say) {
  const wide = { width: 1440, height: 900 };
  const phone = { width: 390, height: 844 };
  let spaces = 0;
  const start = async (page, options = {}) => {
    spaces += 1;
    const space = `live-${spaces}`;
    const p = await open(page, { ...options, space });
    p.space = space;
    // The first page of a space waits for its sample data.
    await p.waitForSelector("[data-page] h1:visible");
    await p.waitForTimeout(500);
    /** Saves as another browser does: this page does not know of it before its next live check. */
    p.write = (op, fields) => p.evaluate(async ([url, body]) => {
      const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", "X-LogMem-Intent": "work" }, body: JSON.stringify(body) });
      if (!res.ok) throw new Error(`save ${res.status} ${await res.text()}`);
    }, [`/api/space/${space}/actions`, { ...fields, op }]);
    p.add = (job) => p.write("create_job", { job, title: `Check ${job}` });
    p.finish = (job) => p.write("confirm_done", { job });
    p.list = () => p.click('button[aria-pressed]:has-text("List")');
    p.row = (job) => p.locator(`[data-live-row="${job}"]`);
    p.button = () => p.locator(".lm-new-items button");
    /** Marks each row, so a row that React builds again is found. */
    p.mark = (sel) => p.evaluate((q) => { const rows = [...document.querySelectorAll(q)]; for (const el of rows) el.marked = true; return rows.length; }, sel);
    p.marked = (sel) => p.evaluate((q) => [...document.querySelectorAll(q)].filter((el) => el.marked).length, sel);
    /** The first whole row on screen. */
    p.line = () => p.evaluate(() => { const el = [...document.querySelectorAll("main [data-live-row]")].find((x) => x.getBoundingClientRect().top >= 0 && x.getClientRects().length); window.line = el; return el.getBoundingClientRect().top; });
    p.moved = () => p.evaluate(() => (window.line.isConnected ? window.line.getBoundingClientRect().top : NaN));
    await p.evaluate(() => window.dispatchEvent(new WheelEvent("wheel")));
    return p;
  };
  const noChromePlace = (p) => p.addStyleTag({ content: "* { overflow-anchor: none !important; }" });
  const near = (a, b) => Math.abs(a - b) <= 1;

  return [
    ...[wide, phone].map((size) => async () => {
      const at = `at ${size.width} px`;
      const p = await start("work", { size });
      await p.list();
      const chip = () => p.locator('[aria-label="Filter jobs by state"] button').first().textContent();
      await p.add("zero");
      await p.row("zero").waitFor();
      await p.click('[aria-label="Filter jobs by state"] button:has-text("Open")');
      await p.waitForTimeout(300);
      const open = await p.mark("main [data-live-row]");
      const before = parseInt((await chip()).replace(/\D/g, ""), 10);
      await p.forget();
      await p.add("one");
      await p.row("one").waitFor();
      const moves = await p.moves();
      await p.waitForTimeout(500);
      say(`live ${at}: a new job slides in with a tint`, moves.some((m) => m.row === "one" && m.id === "tint") && moves.some((m) => m.row === "one" && m.kind === "content"), `${moves.length} movements`);
      say(`live ${at}: the other rows stay, and nothing stays moved`, open > 0 && (await p.marked("main [data-live-row]")) === open && (await p.rest()) === 0, `${open} rows`);
      say(`live ${at}: the count ticks to the new number`, parseInt((await chip()).replace(/\D/g, ""), 10) === before + 1 && moves.some((m) => m.from === "translateY(40%)"), `${before} to ${await chip()}`);
      await p.forget();
      await p.evaluate(() => { const el = document.querySelector('[data-live-row="one"]'); window.end = 0; new MutationObserver(() => { if (el.hasAttribute("data-gone") && !window.end) window.end = performance.now(); if (!el.isConnected && !window.out) window.out = performance.now() - window.end; }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-gone"] }); });
      await p.finish("one");
      await p.row("one").waitFor({ state: "detached" });
      const out = await p.evaluate(() => window.out);
      await p.waitForTimeout(400);
      say(`live ${at}: a finished job fades, and the gap closes`, out > 60 && out < 400 && (await p.rest()) === 0, `${Math.round(out)} ms`);
    }),
    async () => {
      const p = await start("today");
      // The sample day has no job update yet, and the list holds 6.
      for (const n of [1, 2, 3, 4, 5, 6]) await p.add(`old-${n}`);
      await p.waitForFunction(() => document.querySelectorAll(".lm-feed > li").length === 6);
      const rows = await p.mark(".lm-feed > li");
      await p.add("one");
      await p.locator('.lm-feed > li:has-text("Check one")').first().waitFor();
      await p.waitForTimeout(600);
      say("live Brief: a new entry replaces one Recent row", (await p.marked(".lm-feed > li")) === rows - 1 && (await p.locator(".lm-feed > li").count()) === rows, `${await p.marked(".lm-feed > li")} of ${rows} stay`);
    },
    async () => {
      const p = await start("work");
      await p.list();
      let go;
      const wait = new Promise((done) => { go = done; });
      await p.route("**/pulse", async (route) => { await wait; await route.continue(); });
      await p.forget();
      for (const n of [1, 2, 3, 4, 5, 6]) await p.add(`six-${n}`);
      go();
      await p.row("six-6").waitFor();
      const moves = await p.moves();
      say("live: six new jobs show together with one fade", moves.filter((m) => m.list).length === 1 && !moves.some((m) => m.row) && (await p.locator('[data-live-row^="six-"]').count()) === 6, `${moves.length} movements`);
    },
    ...["activity", "work"].flatMap((page) => [wide, phone].flatMap((size) => [true, false].map((chrome) => async () => {
      const name = `live ${page} at ${size.width} px${chrome ? "" : ", no scroll correction in the browser"}`;
      const p = await start(page, { size });
      if (page === "work") await p.list();
      if (!chrome) await noChromePlace(p);
      await p.evaluate(() => window.scrollTo(0, 500));
      await p.waitForTimeout(200);
      const line = await p.line();
      await p.add("one");
      await p.button().waitFor();
      const label = (await p.button().textContent()).trim();
      await p.waitForTimeout(300);
      say(`${name}: the line that a person reads stays`, near(await p.moved(), line) && (await p.y()) > 200, `${line} to ${await p.moved()}`);
      say(`${name}: the button says 1 new`, label === "1 new" && !(await p.locator('main [data-live-row]:has-text("Check one")').count()), label);
      if (process.env.SHOTS && chrome) await p.screenshot({ path: join(process.env.SHOTS, `${page}-${size.width}.png`) });
      await p.button().click();
      await p.waitForTimeout(500);
      const seen = await p.evaluate(() => { const b = document.activeElement.getBoundingClientRect(); return { text: document.activeElement.textContent, inside: b.top >= 0 && b.bottom <= innerHeight }; });
      say(`${name}: a click shows the new row, with the focus`, /Check one/.test(seen.text) && seen.inside && !(await p.button().count()), seen.text.slice(0, 40));
    }))),
    async () => {
      const p = await start("work");
      await p.list();
      await p.evaluate(() => window.scrollTo(0, 500));
      await p.add("one");
      await p.button().waitFor();
      await p.add("two");
      await p.locator('.lm-new-items button:has-text("2 new")').waitFor();
      await p.finish("one");
      await p.waitForTimeout(3500);
      const still = (await p.button().textContent()).trim();
      await p.evaluate(() => window.scrollTo(0, 0));
      await p.row("two").waitFor();
      say("live: the number follows, and the rows come back at the top", /^[12] new$/.test(still) && !(await p.button().count()), still);
    },
    async () => {
      const p = await start("work");
      await p.list();
      await p.focus("#next-work-search");
      await p.add("one");
      await p.button().waitFor();
      const typing = await p.evaluate(() => document.activeElement.id === "next-work-search");
      say("live: new rows wait while a person is in a field", typing && !(await p.row("one").count()));
      await p.evaluate(() => document.activeElement.blur());
      await p.row("one").waitFor();
      say("  and show when the person leaves it", !(await p.button().count()));
      await p.click('button:has-text("New task")');
      await p.waitForSelector("dialog[open]");
      await p.keyboard.type("Half a title");
      await p.add("two");
      await p.button().waitFor();
      const kept = await p.evaluate(() => document.querySelector("dialog[open]").querySelector("input, textarea").value);
      say("live: an open dialog keeps its text", kept === "Half a title" && !(await p.row("two").count()), kept);
    },
    async () => {
      const p = await start("work");
      await p.list();
      const box = await p.locator("main [data-live-row]").nth(1).boundingBox();
      const over = () => p.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest("[data-live-row]")?.dataset.liveRow, [box.x + 300, box.y + box.height / 2]);
      const was = await over();
      const count = () => p.locator('[aria-label="Filter jobs by state"] button').first().textContent();
      const total = await count();
      await p.add("one");
      let same = true;
      let after = 0;
      for (let i = 0; after < 8 && i < 60; i += 1) {
        await p.mouse.move(box.x + 300 + (i % 2), box.y + box.height / 2);
        await p.waitForTimeout(150);
        if ((await count()) !== total) after += 1;
        same &&= (await over()) === was;
      }
      say("live: the row under the pointer stays", same && after === 8 && !(await p.row("one").count()) && !(await p.button().count()), was);
      await p.row("one").waitFor({ timeout: 4000 });
      say("  and the new row shows when the pointer rests", true);
    },
    async () => {
      const p = await start("work");
      await p.list();
      await p.add("zero");
      await p.add("one");
      await p.row("one").waitFor();
      await p.click('[aria-label="Filter jobs by state"] button:has-text("Open")');
      await p.row("one").locator("a").first().focus();
      await p.finish("one");
      await p.waitForSelector('[data-live-row="one"][data-gone]');
      await p.waitForTimeout(2500);
      const kept = await p.evaluate(() => document.activeElement.closest("[data-live-row]")?.dataset.liveRow === "one");
      await p.evaluate(() => document.activeElement.blur());
      await p.row("one").waitFor({ state: "detached" });
      say("live: a finished row stays while it has the focus", kept);
    },
    async () => {
      const p = await start("work");
      await p.add("one");
      await p.row("one").waitFor();
      const moves = await p.moves();
      say("live board: a new card gets the tint", moves.some((m) => m.id === "tint"), `${moves.length} movements`);
      await p.evaluate(() => window.scrollTo(0, 400));
      await p.waitForTimeout(200);
      const line = await p.line();
      await p.add("two");
      await p.button().waitFor();
      await p.waitForTimeout(600);
      say("live board: the card that a person reads stays", near(await p.moved(), line), `${line} to ${await p.moved()}`);
    },
    async () => {
      const p = await start("work/i15-photos", { size: { width: 1000, height: 420 } });
      const field = p.locator("#comment-text");
      await field.fill("My own comment");
      const sent = await p.evaluate(() => window.scrollY);
      await p.click('button:has-text("Add comment")');
      await p.locator('#comments li:has-text("My own comment")').waitFor({ timeout: 4000 });
      say("live: the person's own comment never waits", sent > 200 && !(await p.button().count()), `scrolled ${sent} px`);
    },
    async () => {
      const p = await start("plans/issue-15", { size: { width: 390, height: 2400 } });
      await p.row("i15-photos").waitFor();
      await p.forget();
      // The first milestone pushes the others down, with the jobs in them.
      await p.evaluate((url) => fetch(url, { method: "POST", body: JSON.stringify({ tool: "logmem_assign", job: "i15-start", title: "Work starts", details: { plan: "issue-15", milestone: true, date: "2026-10-20" } }) }), `/api/space/${p.space}/check-agent`);
      await p.row("i15-start").waitFor();
      const moves = await p.moves();
      say("live plan: a job moves with its milestone, and not two times", moves.some((m) => m.row === "i15-draft-done") && !moves.some((m) => m.row === "i15-photos"), moves.map((m) => m.row).join(" "));
    },
    async () => {
      const p = await start("work", { reduced: true });
      await p.list();
      await p.forget();
      await p.add("one");
      await p.row("one").waitFor();
      await p.evaluate(() => window.scrollTo(0, 500));
      await p.add("two");
      await p.button().click();
      await p.row("two").waitFor();
      say("live: with reduced motion the rows change and nothing moves", !(await p.moves()).length);
    },
    async () => {
      const p = await start("activity");
      await (await p.context().newCDPSession(p)).send("Emulation.setCPUThrottlingRate", { rate: 4 });
      await p.evaluate(() => { window.gaps = []; let was = performance.now(); const loop = (now) => { window.gaps.push([now, now - was]); was = now; requestAnimationFrame(loop); }; requestAnimationFrame(loop); });
      await p.forget();
      await p.add("one");
      await p.locator('main [data-live-row]:has-text("Check one")').waitFor();
      await p.waitForTimeout(600);
      const slow = await p.evaluate(() => { const from = window.moves[0]?.at ?? 0; return window.gaps.filter(([at]) => at > from + 20 && at < from + 500).map(([, gap]) => Math.round(gap)).sort((a, b) => b - a).slice(0, 3); });
      say("live: the movement is smooth with a CPU 4 times slower", slow[0] <= 50, `slowest ${slow.join(" ")} ms`);
    },
  ];
}

const dir = realpathSync(mkdtempSync(join(tmpdir(), "logmem-motion-")));
let server;
let browser;
let failed = 1;
try {
  const app = buildCopy(dir);
  server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORT), "-H", "127.0.0.1"], { cwd: app, stdio: "ignore" });
  for (let i = 0; ; i += 1) {
    if (await fetch(`${BASE}${SPACE}today`).then((r) => r.ok, () => false)) break;
    if (i === 40 || server.exitCode !== null) throw new Error("The copy does not start.");
    await new Promise((r) => setTimeout(r, 500));
  }
  browser = await chromium.launch({ channel: process.env.PW_CHANNEL || "chrome" });
  failed = await check(browser);
  console.log(failed ? `${failed} checks failed.` : "All checks passed.");
} finally {
  await browser?.close();
  server?.kill();
  rmSync(dir, { recursive: true, force: true });
}
process.exitCode = failed ? 1 : 0;
