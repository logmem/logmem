import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");

test("blog: generated HTML and RSS match Markdown sources", () => {
  const out = execFileSync(process.execPath, ["scripts/build-blog.mjs", "--check"], {
    cwd: new URL("..", import.meta.url).pathname,
    encoding: "utf8",
  });
  assert.match(out, /blog:check passed/);
});

test("blog: index, starter posts, Article JSON-LD, RSS, and sitemap are wired", () => {
  const indexHtml = read("public/blog.html");
  assert.match(indexHtml, /"@type":"Blog"/);
  assert.match(indexHtml, /application\/rss\+xml/);
  assert.match(indexHtml, /href="\/blog\/who-now-log-shared-memory-for-agent-teams"/);
  assert.match(indexHtml, /href="\/blog\/handoffs-and-human-approval-gates-over-mcp"/);

  for (const slug of [
    "who-now-log-shared-memory-for-agent-teams",
    "handoffs-and-human-approval-gates-over-mcp",
  ]) {
    const html = read(`public/blog/${slug}.html`);
    assert.match(html, /"@type":"Article"/, `${slug} has Article JSON-LD`);
    assert.match(html, /"@type":"BreadcrumbList"/, `${slug} has BreadcrumbList JSON-LD`);
    assert.match(html, /property="og:type" content="article"/, `${slug} has og:type=article`);
    assert.match(html, new RegExp(`href="https://logmem\\.si/blog/${slug}"`), `${slug} has canonical`);
  }

  const rss = read("public/rss.xml");
  assert.match(rss, /<rss version="2\.0"/);
  assert.match(rss, /https:\/\/logmem\.si\/blog\/who-now-log-shared-memory-for-agent-teams/);
  assert.match(rss, /https:\/\/logmem\.si\/blog\/handoffs-and-human-approval-gates-over-mcp/);

  const sitemap = read("public/sitemap.xml");
  assert.match(sitemap, /https:\/\/logmem\.si\/blog<\/loc>/);
  assert.match(sitemap, /https:\/\/logmem\.si\/blog\/who-now-log-shared-memory-for-agent-teams<\/loc>/);
  assert.match(sitemap, /https:\/\/logmem\.si\/blog\/handoffs-and-human-approval-gates-over-mcp<\/loc>/);
});
