// site-page.mjs: read a marketing page the way a browser gets it.
//
// The homepage has no public/index.html any more: the Next.js app serves the
// markup from src/site/home. Tests that used to read that file get the rendered
// string instead, so they keep checking what visitors receive.
import { readFileSync } from "node:fs";
import { renderHomePage } from "../../src/site/home/index.mjs";

const HOME = new Set(["public/index.html", "index.html", "/"]);

/** True for any of the names the tests use for the homepage. */
export const isHome = (rel) => HOME.has(rel);

/** The page at rel, relative to the repo root, or "index.html" relative to public/. */
export function readSitePage(rel, base = new URL("../../", import.meta.url)) {
  if (isHome(rel)) return renderHomePage();
  return readFileSync(new URL(rel, base), "utf8");
}

export { renderHomePage };
