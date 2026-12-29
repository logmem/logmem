import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { renderHomePage } from "./helpers/site-page.mjs";

const config = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8"));
const PUBLIC_DIR = new URL("../public/", import.meta.url).pathname;

function cspFor(source) {
  const rule = config.headers.find((h) => h.source === source);
  return rule?.headers.find((h) => h.key.toLowerCase() === "content-security-policy")?.value || "";
}

function directive(csp, name) {
  const part = csp
    .split(";")
    .map((d) => d.trim())
    .find((d) => d.startsWith(`${name} `));
  return part ? part.split(/\s+/).slice(1) : [];
}

function walkHtml(dir, base = "") {
  const files = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const rel = base ? `${base}/${name}` : name;
    if (statSync(full).isDirectory()) {
      files.push(...walkHtml(full, rel));
    } else if (name.endsWith(".html")) {
      files.push(rel);
    }
  }
  return files;
}

test("csp: every public marketing page loading /gtm.js allows GTM and GA origins", () => {
  const rootCsp = cspFor("/");
  assert.ok(rootCsp, "/ route must define a Content-Security-Policy");

  const gtmPages = walkHtml(PUBLIC_DIR).filter((rel) =>
    readFileSync(join(PUBLIC_DIR, rel), "utf8").includes("/gtm.js")
  );
  // The homepage has no file: the Next.js app serves it at / (see src/site/home).
  if (renderHomePage().includes("/gtm.js")) gtmPages.push("index.html");
  assert.ok(gtmPages.includes("pricing.html"), "pricing.html loads /gtm.js");

  for (const rel of gtmPages) {
    const cleanRoute = rel === "index.html" ? "/" : `/${rel.replace(/\.html$/, "")}`;
    const htmlRoute = `/${rel}`;
    for (const route of [cleanRoute, htmlRoute]) {
      const csp = cspFor(route);
      assert.ok(csp, `${route} has an explicit CSP rule in vercel.json`);
      assert.equal(csp, rootCsp, `${route} matches / GTM/GA CSP policy`);
      assert.ok(directive(csp, "script-src").includes("https://www.googletagmanager.com"), `${route} script-src allows GTM`);
      assert.ok(directive(csp, "frame-src").includes("https://www.googletagmanager.com"), `${route} frame-src allows GTM`);
      assert.ok(directive(csp, "img-src").includes("https://www.googletagmanager.com"), `${route} img-src allows GTM`);
      assert.ok(directive(csp, "img-src").includes("https://*.google-analytics.com"), `${route} img-src allows GA`);
      const connect = directive(csp, "connect-src");
      assert.ok(connect.includes("https://www.googletagmanager.com"), `${route} connect-src allows GTM`);
      assert.ok(connect.includes("https://*.google-analytics.com"), `${route} connect-src allows GA`);
      assert.ok(connect.includes("https://*.analytics.google.com"), `${route} connect-src allows analytics.google.com`);
    }
  }
});

test("csp: private and auth routes stay free of /gtm.js and GTM/GA CSP origins", () => {
  for (const rel of ["app.html", "keys.html", "connections.html"]) {
    const full = join(PUBLIC_DIR, rel);
    if (existsSync(full)) {
      const html = readFileSync(full, "utf8");
      assert.ok(!html.includes("/gtm.js") && !html.includes("googletagmanager.com"), `${rel} does not load GTM`);
    }
    for (const route of [`/${rel.replace(/\.html$/, "")}`, `/${rel}`]) {
      const csp = cspFor(route);
      assert.ok(csp, `${route} keeps an explicit CSP rule`);
      assert.ok(!csp.includes("googletagmanager.com"), `${route} CSP excludes googletagmanager.com`);
      assert.ok(!csp.includes("google-analytics.com"), `${route} CSP excludes google-analytics.com`);
    }
  }
});
