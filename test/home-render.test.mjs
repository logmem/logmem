// Step 1 of moving the homepage to the Next.js app: src/site/home renders the page
// and the dashboard serves it at /home. public/index.html still serves logmem.si
// until step 2, so this test keeps the two identical until then.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { renderHomePage, SHOTS, DEFAULT_SHOT, FILM } from "../src/site/home/index.mjs";
import { html, raw, escape } from "../src/site/home/html.mjs";

const url = (p) => new URL("../" + p, import.meta.url);
const read = (p) => readFileSync(url(p), "utf8");
const squash = (s) => s.replace(/\s+/g, " ").replace(/> </g, "><");

test("home render: the rendered page equals public/index.html, whitespace aside", { skip: !existsSync(url("public/index.html")) }, () => {
  assert.equal(squash(renderHomePage()), squash(read("public/index.html")));
});

test("home render: the dashboard serves it statically, outside Clerk", () => {
  const route = read("apps/dashboard/app/home/route.ts");
  assert.match(route, /from '\.\.\/\.\.\/\.\.\/\.\.\/src\/site\/home\/index\.mjs'/);
  assert.match(route, /export const dynamic = 'force-static'/);
  assert.match(route, /text\/html; charset=utf-8/);
  const proxy = read("apps/dashboard/proxy.ts");
  assert.match(proxy, /const HOME_PATH = '\/home'/);
  assert.match(proxy, /pathname === HOME_PATH\) return NextResponse\.next\(\)/);
});

test("home render: every asset the page names is in public/, which logmem.si serves", () => {
  const page = renderHomePage();
  const paths = new Set([...page.matchAll(/(?:src|href|poster|srcset)="(\/[^"#?]*)"/g)].map((m) => m[1]));
  assert.ok(paths.size > 20, "the page names its assets");
  for (const p of paths) {
    if (p === "/" || p.startsWith("/_vercel/")) continue; // the page itself and Vercel's own script
    if (!/\.[a-z0-9]+$/i.test(p)) continue; // links to other pages
    assert.ok(existsSync(url("public" + p)), `${p} exists in public/`);
  }
});

test("home render: the screenshot and the film come from their data files", () => {
  const page = renderHomePage();
  assert.equal(SHOTS.length, 5);
  for (const s of SHOTS) assert.ok(existsSync(url("public" + s.src)), s.src);
  assert.ok(page.includes(`id="dashboard-shot" src="${DEFAULT_SHOT.src}"`));
  assert.ok(page.includes(`data-film="${FILM.id}"`));
  assert.ok(page.includes(`<source src="${FILM.src}" type="video/mp4">`));
  // home.js swaps the screenshot by view id, so every id it uses must exist.
  const views = [...read("public/home.js").matchAll(/\["([a-z]+)", "/g)].map((m) => m[1]);
  for (const v of new Set(views)) assert.ok(SHOTS.some((s) => s.id === v), `home.js view ${v}`);
});

test("home render: one document with the canonical and structured data", () => {
  const page = renderHomePage();
  assert.ok(page.startsWith("<!doctype html>\n<html lang=\"en\""));
  assert.equal((page.match(/<html\b/g) || []).length, 1);
  assert.match(page, /<link rel="canonical" href="https:\/\/logmem\.si\/">/);
  const ld = /<script type="application\/ld\+json">\s*([\s\S]*?)\s*<\/script>/.exec(page);
  assert.equal(JSON.parse(ld[1])["@graph"].length, 3);
});

test("html tag: keeps literal markup and escapes values", () => {
  assert.equal(String(html`<p class="a">${'<b>"x" & y</b>'}</p>`), "<p class=\"a\">&lt;b&gt;&quot;x&quot; &amp; y&lt;/b&gt;</p>");
  assert.equal(String(html`<i>${raw("<b>ok</b>")}${[html`1`, "2", null, false]}</i>`), "<i><b>ok</b>12</i>");
  assert.equal(escape("'"), "&#39;");
});
