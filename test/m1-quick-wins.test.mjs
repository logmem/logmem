import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { isHome, renderHomePage } from "./helpers/site-page.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (rel) => isHome(rel) ? renderHomePage() : readFileSync(join(root, rel), "utf8");

test("homepage carries M1 objections, verified signals, and dev-fleet meta description", () => {
  const html = read("public/index.html");
  assert.match(html, /id="objections"/);
  assert.match(html, /What happens if LogMem disappears\?/);
  assert.match(html, /What if two agents disagree\?/);
  assert.match(html, /How do approval gates work today\?/);
  assert.match(html, /class="founder-signals"/);
  assert.match(html, /https:\/\/github\.com\/logmem\/logmem/);
  assert.match(html, /https:\/\/www\.npmjs\.com\/package\/@logmem\/mcp/);
  assert.match(html, /href="\/changelog"/);
  assert.doesNotMatch(html, /href="\/scorecard"/, "the footer no longer links the sign-in-only scorecard");
  assert.doesNotMatch(html, /Open your business workspace\./);
  assert.doesNotMatch(html, /server-side enforcement/i);
  assert.doesNotMatch(html, /\[Add/);
});

test("pricing page discloses hosted monthly Recalls allowance without contradiction", () => {
  const html = read("public/pricing.html");
  assert.doesNotMatch(html, /recall, and the console are not metered on any plan/i);
  assert.match(html, /separate monthly Recalls allowance \(100 on Free up to 50,000 on Scale/);
  const ldMatch = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(ldMatch, "FAQPage JSON-LD present");
  const faq = JSON.parse(ldMatch[1]);
  const readsQ = faq.mainEntity.find((item) => item.name === "Are reads charged?");
  assert.ok(readsQ, "Are reads charged question exists");
  assert.match(readsQ.acceptedAnswer.text, /monthly Recalls allowance/);
});

test("koalafix comparison avoids single-workflow phrasing and aligns pricing claim", () => {
  const html = read("public/vs/koalafix.html");
  assert.doesNotMatch(html, /single-workflow/i);
  assert.doesNotMatch(html, /single automated fix/i);
  assert.match(html, /monthly entry and recall allowances/);
});
