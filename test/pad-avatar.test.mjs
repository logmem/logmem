import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PAD_STATES } from "../public/pad-avatar.js";
import { isHome, renderHomePage } from "./helpers/site-page.mjs";

const read = (p) => isHome(p) ? renderHomePage() : readFileSync(new URL("../" + p, import.meta.url), "utf8");

test("pad-avatar: exposes expected states, reduced-motion CSS, and mounts on index.html and app.html", () => {
  assert.deepEqual(PAD_STATES, ["idle", "listening", "thinking", "speaking", "blocked", "paused"]);
  const css = read("public/pad-avatar.css");
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
  assert.match(css, /\.lm-pad-avatar/);

  const home = read("public/index.html");
  assert.match(home, /pad-avatar\.css/);
  assert.match(home, /pad-avatar\.js/);
  assert.match(home, /data-pad-avatar/);

  const app = read("public/app.html");
  assert.match(app, /pad-avatar\.css/);
  assert.match(app, /pad-avatar\.js/);
});
