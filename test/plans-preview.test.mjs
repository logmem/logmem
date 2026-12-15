import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PREVIEW_PLANS } from "../public/plans-preview.js";
import { planFor } from "../cloud/tenants/index.mjs";

test("plans-preview: matches cloud/tenants plan definitions and mounts on index.html", () => {
  assert.deepEqual(PREVIEW_PLANS.map((p) => p.id), ["free", "dev", "pro"]);
  for (const p of PREVIEW_PLANS) {
    const canonical = planFor(p.id);
    assert.equal(p.spaces, canonical.spaces, `${p.id} spaces`);
    assert.equal(p.agents, canonical.agents, `${p.id} agents`);
  }
  const html = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
  assert.match(html, /id="pricing-preview-grid"/);
  assert.match(html, /src="\/plans-preview\.js"/);
});
