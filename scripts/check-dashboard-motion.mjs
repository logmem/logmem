#!/usr/bin/env node
// Checks the page changes of the dashboard in a real browser: outline, Back, scroll place, redirects and presses.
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
  const copy = (from, to) => cpSync(from, to, { recursive: true, mode: constants.COPYFILE_FICLONE, verbatimSymlinks: true, filter: (p) => !p.endsWith("/.next") && !/\/\.env[^/]*$/.test(p) });
  for (const f of ["api", "cloud", "content", "docs", "packages", "plugins", "public", "scripts", "skills", "src", "apps", "package.json", "server.json"]) copy(join(ROOT, f), join(dir, f));
  // A git worktree has no packages of its own, so look in the folders above too.
  let at = ROOT;
  while (!existsSync(join(at, "node_modules/redis"))) {
    if (dirname(at) === at) throw new Error("Run `npm ci` in the root folder first.");
    at = dirname(at);
  }
  copy(realpathSync(join(at, "node_modules")), join(dir, "node_modules"));
  const app = join(dir, "apps/dashboard");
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
const redis = async (...a: any[]) => { G.__sample ??= import(/* turbopackIgnore: true */ ${JSON.stringify(seed)}).then((m) => m.seed()); return (await G.__sample)(...a); };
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
  return { workspaceId: 'w1', spaceId: space, namespace: 'fieldnotes', person: 'human:admin', userId: 'u1', role: 'owner', isFleetAdmin: false, permissions, redis, space: { id: space, name: 'Field Notes', status: 'active' }, workspace: { id: 'w1', name: 'Demo' } };
});
`);
  const built = spawnSync(process.execPath, ["node_modules/next/dist/bin/next", "build"], { cwd: app, encoding: "utf8" });
  if (built.status !== 0) throw new Error(`The copy does not build.\n${(built.stdout + built.stderr).slice(-3000)}`);
  return app;
}

async function check(browser) {
  let failed = 0;
  const say = (name, ok, more = "") => { if (!ok) failed += 1; console.log(ok ? "ok  " : "FAIL", name, more); };
  const open = async (page, { wait = 0, mode, size = { width: 1440, height: 900 }, reduced = false } = {}) => {
    const context = await browser.newContext({ viewport: size, reducedMotion: reduced ? "reduce" : "no-preference" });
    // Notes each movement that a page starts. `from` is where the element comes from.
    await context.addInitScript(() => {
      window.moves = [];
      const animate = Element.prototype.animate;
      Element.prototype.animate = function (frames, options) {
        const a = animate.call(this, frames, options);
        const from = frames?.[0] ?? {};
        const kind = from.transformOrigin ? "title" : from.backgroundPosition ? "picture" : options.delay !== undefined ? "row" : from.transform ? "content" : "fade";
        const note = { kind, text: this.textContent.trim().slice(0, 80), from: from.transform ?? "", at: performance.now(), outline: Boolean(this.closest('[tabindex="-1"]')) };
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
    await p.goto(BASE + SPACE + page);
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
    p.rest = () => p.evaluate(() => [...document.querySelectorAll("main *")].filter((el) => el.getAnimations().some((a) => !(a instanceof CSSAnimation) && !(a instanceof CSSTransition))).length);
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
  const next = cases.values();
  await Promise.all(Array.from({ length: 5 }, async () => {
    for (const run of next) await run().catch((e) => say("a check stopped", false, e.message.split("\n")[0]));
  }));
  return failed;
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
