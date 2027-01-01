import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isHome, renderHomePage } from "./helpers/site-page.mjs";

const read = (p) => isHome(p) ? renderHomePage() : readFileSync(new URL("../" + p, import.meta.url), "utf8");

test("funnel: analytics.js exposes lmTrack and key pages load it", () => {
  const js = read("public/analytics.js");
  assert.match(js, /window\.lmTrack\s*=/);
  for (const page of ["public/index.html", "public/onboarding.html", "public/pricing.html", "public/app.html"]) {
    assert.match(read(page), /src="\/analytics\.js"/, page);
  }
});

test("funnel: cta_click, onboarding_step, and workspace_created events are wired", () => {
  assert.match(read("public/home.js"), /lmTrack\(["']cta_click["']/);
  assert.match(read("public/onboarding.js"), /lmTrack\(['"]onboarding_step['"]/);
  assert.match(read("public/app/account.js"), /lmTrack\(['"]workspace_created['"]/);
});
