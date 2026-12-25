import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PREVIEW_PLANS } from "../public/plans-preview.js";
import { planFor } from "../cloud/tenants/index.mjs";

test("plans-preview: matches cloud/tenants plan definitions and the homepage shows the same limits", () => {
  assert.deepEqual(PREVIEW_PLANS.map((p) => p.id), ["free", "dev", "pro"]);
  for (const p of PREVIEW_PLANS) {
    const canonical = planFor(p.id);
    assert.equal(p.spaces, canonical.spaces, `${p.id} spaces`);
    assert.equal(p.agents, canonical.agents, `${p.id} agents`);
  }
  const html = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
  const [free, dev] = PREVIEW_PLANS;
  assert.ok(html.includes(`data-free="${free.agents}" data-dev="${dev.agents}"`));
  assert.ok(html.includes(`Free holds ${free.agents} agents and ${free.adds.split(" ")[0]} entries a month.`));
  assert.ok(html.includes(`Dev holds ${dev.agents} for $${dev.monthly} a month.`));
  assert.ok(html.includes(`One space and ${free.agents} agents.`));
  assert.match(html, /Illustration with sample data/);
});
