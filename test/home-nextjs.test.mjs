// logmem.si/ is served by the Next.js app (app.logmem.si/home, rendered from
// src/site/home). These checks keep the switch in place.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const url = (p) => new URL("../" + p, import.meta.url);
const read = (p) => readFileSync(url(p), "utf8");
const vercel = JSON.parse(read("vercel.json"));

test("home move: no public/index.html, because a static file would win over the rewrite", () => {
  assert.equal(existsSync(url("public/index.html")), false);
});

test("home move: logmem.si rewrites / to the Next.js route and redirects the old file name", () => {
  const first = vercel.rewrites.find((r) => r.source === "/");
  assert.deepEqual(first, { source: "/", destination: "https://app.logmem.si/home" });
  assert.ok(vercel.redirects.some((r) => r.source === "/index.html" && r.destination === "/" && r.permanent));
});

test("home move: connectors that POST to the bare origin still reach MCP before the rewrite", () => {
  const mw = read("middleware.js");
  assert.match(mw, /matcher:\s*"\/"/);
  assert.match(mw, /request\.method !== "POST"/);
  assert.match(mw, /\/api\/mcp/);
});
