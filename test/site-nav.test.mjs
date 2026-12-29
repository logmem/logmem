import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { MENU, HOME_MENU, CTA, SECONDARY_CTA, WIDE_AFTER } from "../public/site-nav-model.js";
import { AGENT_CLIENTS } from "../public/app/agent-clients.js";
import { isHome, renderHomePage } from "./helpers/site-page.mjs";

const read = p => isHome(p) ? renderHomePage() : readFileSync(new URL("../" + p, import.meta.url), "utf8");
const HEADER_PAGES = ["index", "docs", "scorecard", "connect", "how-to", "privacy", "pricing", "terms", "agents", "skills", "onboarding", "start", ...Object.keys(AGENT_CLIENTS).map(id => "agents/" + id)];
const links = [...HOME_MENU, ...MENU.flatMap(i => [i, ...(i.sub || [])]), CTA, SECONDARY_CTA];

function resolves(href) {
  const path = href.split("#")[0] || "/";
  if (path === "/") return renderHomePage().startsWith("<!doctype html>"); // served by the Next.js app
  const rel = "public" + path;
  return existsSync(new URL("../" + rel, import.meta.url)) || existsSync(new URL("../" + rel + ".html", import.meta.url));
}

test("site menu: every link points at a real page, and anchors exist on the home page", () => {
  for (const l of links) {
    assert.ok(resolves(l.href), l.href);
    const hash = l.href.split("#")[1];
    if (hash) assert.match(read("public/index.html"), new RegExp(`id="${hash}"`), l.href);
  }
});

test("site menu: every agent client has a sub menu entry, and sub menus have unique labels", () => {
  const agents = MENU.find(i => i.id === "agents").sub.map(s => s.href);
  for (const id of Object.keys(AGENT_CLIENTS)) assert.ok(agents.includes("/agents/" + id), id);
  for (const item of MENU) if (item.sub) assert.equal(new Set(item.sub.map(s => s.label)).size, item.sub.length, item.id);
  assert.equal(new Set(MENU.map(i => i.id)).size, MENU.length);
  assert.ok(MENU.find(i => i.id === "agents").sub.length > WIDE_AFTER);
});

test("site menu: every header page carries the one header, the script and a valid current item", () => {
  const ids = new Set(MENU.map(i => i.id));
  for (const page of HEADER_PAGES) {
    const html = read(`public/${page}.html`);
    const home = html.includes('data-look="landscape"'); // Pages with the new look share the homepage's short menu.
    assert.match(html, home ? /<header class="nav" data-site-nav data-menu="home" data-current="[a-z]*">/ : /<header class="nav" data-site-nav data-current="[a-z]*">/, page);
    const cur = html.match(/data-current="([a-z]*)"/)[1];
    assert.ok(cur === "" || (home ? HOME_MENU.some(i => i.id === cur) : ids.has(cur)), page);
    assert.ok(html.includes('<script type="module" src="/site-nav.js"></script>'), page);
    assert.ok(!html.includes("agent-nav") && !html.includes("ob-header"), page);
    for (const l of home ? HOME_MENU : MENU) assert.ok(html.includes(`href="${l.href}"`), page + " fallback link " + l.href);
  }
});

test("site menu: agent pages use the fun layer, and no page keeps its own copy of the nav rules", () => {
  for (const id of ["agents", ...Object.keys(AGENT_CLIENTS).map(i => "agents/" + i)]) {
    const html = read(`public/${id}.html`);
    assert.ok(html.includes('href="/pages.css"') && html.includes("page-wrap"), id);
  }
  assert.match(read("public/pages.css"), /^@import url\("\/site-nav.css"\);/);
  assert.doesNotMatch(read("public/pages.css"), /\n\.nav\{/);
  assert.match(read("public/onboarding.html"), /href="\/site-nav.css"/);
  assert.ok(readdirSync(new URL("../public", import.meta.url)).includes("site-nav.js"));
});

test("look: one shared file owns the accent colours, canvas and shadow, and every header page can reach it", () => {
  const look = read("public/look.css");
  for (const v of ["--fun-teal", "--fun-amber", "--app-canvas", "--app-shadow"]) assert.ok(look.includes(v + ":"), v);
  assert.match(read("public/site-nav.css"), /^@import url\("\/look.css"\);/);
  assert.match(read("public/app.css"), /^@import url\("\/look.css"\);/);
  assert.doesNotMatch(read("public/app.css"), /\n:root\[data-app-theme="white"\]\{--app-canvas/);
  assert.doesNotMatch(read("public/home.css"), /\n\.nav nav \{/);
  assert.ok(read("src/http/sign-in-page.mjs").includes("data-site-nav"));
  for (const page of [...HEADER_PAGES]) {
    const html = read(`public/${page}.html`);
    if (html.includes('data-look="landscape"')) {
      assert.match(html, /<html[^>]*data-theme="light"/, page + " is light only");
      assert.ok(!html.includes("/theme-boot.js") && !html.includes("/setup-theme.css"), page + " does not load the old palettes");
    } else assert.ok(html.includes("/theme-boot.js") && html.includes("/setup-theme.css"), page + " loads the theme");
  }
});

test("site menu: the homepage has one action, Start free, and How to use and Skills live in the footer", () => {
  const index = read("public/index.html");
  const links = [...index.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a\s*>/g)];
  const startFreeLinks = links
    .filter(m => /Start free/.test(m[2]))
    .map(m => m[1].match(/\bhref="([^"]+)"/)?.[1]);
  const selfHostLinks = links
    .filter(m => /Self-host free/.test(m[2]))
    .map(m => m[1].match(/\bhref="([^"]+)"/)?.[1]);
  assert.doesNotMatch(index, /Get early access/);
  assert.ok(startFreeLinks.length >= 3, "header, hero and plans say Start free");
  assert.ok(startFreeLinks.every(href => /^\/?#early-access$/.test(href)), "Start free opens the same access form");
  assert.equal(selfHostLinks.length, 1, "self-hosting stays reachable from the form");
  assert.ok(selfHostLinks.every(href => href === "/start"));
  assert.doesNotMatch(index, /Open your workspace|href="\/onboarding"/);
  assert.match(index, /id="early-access-form"/);
  const menuIds = new Set(MENU.map(i => i.id));
  assert.equal(menuIds.has("howto"), false, "howto should not be in top nav MENU");
  assert.equal(menuIds.has("skills"), false, "skills should not be in top nav MENU");
  assert.match(index, /<footer id="lm-meadow-footer" class="mrf-root"><\/footer>/);
  const footerJs = read("public/meadow-footer.js");
  assert.match(footerJs, /href="\/how-to"/, "footer should link to /how-to");
  assert.match(footerJs, /href="\/skills"/, "footer should link to /skills");
  assert.match(footerJs, /href="\/#early-access"/);
  assert.match(footerJs, /href="\/start"/);
  const redirects = JSON.parse(read("vercel.json")).redirects;
  assert.ok(redirects.some(r => r.source === "/onboarding" && r.destination === "/start" && r.permanent));
  assert.ok(redirects.some(r => r.source === "/onboarding.html" && r.destination === "/start" && r.permanent));
});
