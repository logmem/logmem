import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";
import { savedTheme, storedValue, THEME_BOOT, THEME_KEY } from "../apps/dashboard/lib/theme.mjs";

const APP = join(import.meta.dirname, "../apps/dashboard");
const files = ["app", "components"].flatMap((d) => readdirSync(join(APP, d), { recursive: true }).filter((f) => /\.tsx?$/.test(f)).map((f) => join(APP, d, f)));
const boot = (stored) => {
  const dataset = {};
  const localStorage = { getItem: (k) => { if (stored instanceof Error) throw stored; return k === THEME_KEY ? stored : null; } };
  vm.runInNewContext(THEME_BOOT, { localStorage, document: { documentElement: { dataset } } });
  return dataset.theme;
};

test("the saved theme of the old dashboard carries over, and no choice leaves it to the system", () => {
  assert.deepEqual(["midnight", "white", "sage", "sand"].map(boot), ["dark", "light", "light", "light"]);
  assert.equal(boot(null), undefined);
  assert.equal(boot(new Error("blocked")), undefined);
  for (const theme of ["light", "dark"]) assert.equal(savedTheme(storedValue(theme)), theme);
  assert.equal(savedTheme(null), null);
});

test("main buttons are near-black, colours are tokens, and the smallest text is 12px", () => {
  const wrong = [];
  for (const file of files) {
    const text = readFileSync(file, "utf8");
    for (const [why, re] of [
      ["teal button", /bg-\[var\(--brand\)\][^"`\n]*(hover:opacity|hover:bg-\[var\(--brand-hover)/],
      ["fixed dark class", /\bdark:/],
      ["fixed palette", /\b(bg|text|border|ring|stroke|fill)-(slate|gray|zinc|neutral|red|green|blue|amber|emerald|teal|purple|violet|rose)-\d/],
      ["small text", /text-\[(\d|1[01])(\.\d+)?px\]/],
      ["undefined token", /--color-(fg|muted|button)/],
    ]) if (re.test(text)) wrong.push(`${file.slice(APP.length + 1)}: ${why}`);
  }
  assert.deepEqual(wrong, []);
});

test("every page opts in to the look, and none loads the old palettes", () => {
  const layout = readFileSync(join(APP, "app/layout.tsx"), "utf8");
  assert.match(layout, /data-look="landscape"/);
  assert.doesNotMatch(layout + readFileSync(join(APP, "app/globals.css"), "utf8"), /setup-theme/);
});
