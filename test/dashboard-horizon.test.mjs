import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const APP = join(import.meta.dirname, "../apps/dashboard");
const read = (f) => readFileSync(join(APP, f), "utf8");
const tsx = (dir) => readdirSync(join(APP, dir), { recursive: true }).filter((f) => f.endsWith(".tsx")).map((f) => join(dir, f));
const SPACE = "app/(workspace)/space/[space]";

test("every page of a space opens with the shared band, and no page draws its own title", () => {
  // The person who does a walkthrough sees one step on a full screen, without the band.
  const own = tsx(SPACE).filter((f) => /<h1\b/.test(read(f)) && !f.endsWith("task-walk-view.tsx"));
  assert.deepEqual(own, []);
  assert.equal(read("components/ui/page-header.tsx").match(/<h1\b/g).length, 1);
});

test("no page shows the space id as its subtitle", () => {
  assert.deepEqual(tsx(SPACE).filter((f) => /subtitle=\{`[^`]*space:\$\{space\}/.test(read(f))), []);
});

test("a card has no outline, and only the shared stylesheet holds the look values", () => {
  const files = [...tsx("app"), ...tsx("components")];
  const outlined = files.filter((f) => [...read(f).matchAll(/["'`]([^"'`\n]*\blm-soft\b[^"'`\n]*)["'`]/g)].some(([, c]) => /\bborder border-/.test(c)));
  assert.deepEqual(outlined, []);
  assert.deepEqual(files.filter((f) => /ridges-|--band-|--shadow-card/.test(read(f))), []);
});

test("both themes have a still picture, and the loading screen has the band", () => {
  const css = read("app/horizon.css");
  assert.equal(css.match(/--band-picture: url\([^)]*ridges-night\.svg/g).length, 2, "system dark and chosen dark");
  assert.match(css, /--band-picture: url\([^)]*ridges-morning\.svg/);
  assert.doesNotMatch(read("assets/ridges-night.svg"), /<script|<foreignObject|href=|<animate/i);
  assert.match(read("components/ui/state-panel.tsx"), /className="lm-band"/);
});

test("a jump to an Inbox section leaves room for the sticky bar", () => {
  // The bar ends 76px from the top. On a phone it does not stick.
  const margins = [...read(`${SPACE}/components/inbox-view.tsx`).matchAll(/scroll-mt-(\d+)/g)].map((m) => Number(m[1]) * 4);
  assert.equal(margins.length, 6);
  assert.ok(margins.every((px) => px >= 80), String(margins));
});

test("a title in a plain span keeps the title font", () => {
  const css = read("app/horizon.css");
  assert.match(css, /main h2\.font-heading > span\[class\]/);
  assert.doesNotMatch(css, /main h2\.font-heading > span \{/);
});
