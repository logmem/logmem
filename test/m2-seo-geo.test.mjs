import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { isHome, renderHomePage } from "./helpers/site-page.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (rel) => isHome(rel) ? renderHomePage() : readFileSync(join(root, rel), "utf8");

test("privacy and terms carry Twitter Cards and WebPage JSON-LD", () => {
  for (const [rel, url, modified] of [
    ["public/privacy.html", "https://logmem.si/privacy", "2026-12-29"],
    ["public/terms.html", "https://logmem.si/terms", "2026-12-15"],
  ]) {
    const html = read(rel);
    assert.match(html, /name="twitter:card" content="summary_large_image"/, rel);
    assert.match(html, /name="twitter:image" content="https:\/\/logmem\.si\/og\/logmem-launch-og\.png"/, rel);
    const ldMatch = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
    assert.ok(ldMatch, `${rel} JSON-LD present`);
    const schema = JSON.parse(ldMatch[1]);
    assert.equal(schema["@type"], "WebPage");
    assert.equal(schema.url, url);
    assert.equal(schema.dateModified, modified);
    assert.equal(schema.publisher?.["@id"], "https://logmem.si/#organization");
  }
});

test("homepage Organization includes 4 verified sameAs URLs and WebP picture wrappers", () => {
  const html = read("public/index.html");
  const ldMatch = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(ldMatch, "homepage JSON-LD present");
  const graph = JSON.parse(ldMatch[1])["@graph"];
  const org = graph.find((node) => node["@type"] === "Organization");
  assert.ok(org, "Organization node exists");
  assert.ok(Array.isArray(org.sameAs) && org.sameAs.length >= 4);
  assert.ok(org.sameAs.includes("https://x.com/madezmedia"));
  assert.match(html, /<picture><source srcset="\/home-assets\/agents\/claude\.webp" type="image\/webp"><img[^>]*claude\.png/);
  assert.match(html, /<picture><source srcset="\/home-assets\/agents\/gemini\.webp" type="image\/webp"><img[^>]*gemini\.png/);
});

test("sitemap carries lastmod on every URL and 2026-12-15 on updated pages", () => {
  const sm = read("public/sitemap.xml");
  const urls = [...sm.matchAll(/<url>([\s\S]*?)<\/url>/g)].map((m) => m[1]);
  assert.ok(urls.length >= 26);
  for (const u of urls) {
    assert.match(u, /<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/);
  }
  for (const loc of [
    "https://logmem.si/",
    "https://logmem.si/pricing",
    "https://logmem.si/vs/koalafix",
    "https://logmem.si/privacy",
    "https://logmem.si/terms",
  ]) {
    assert.ok(sm.includes(`<loc>${loc}</loc><lastmod>2026-12-15</lastmod>`), loc);
  }
});
