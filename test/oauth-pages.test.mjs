// The sign-in approval pages may change their look, never what they send or say.
// The fixture was recorded from the pages before their restyle (main at df20eee). Classes, stylesheets and
// the wrapper around the card are the only things it leaves out.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as authorize from "../api/oauth/authorize.mjs";
import { collectPages, contract, outline } from "./oauth-pages.mjs";

const fixture = JSON.parse(readFileSync(new URL("./fixtures/oauth-pages.json", import.meta.url), "utf8"));
const pages = await collectPages(authorize);

test("oauth pages: every form, value, header, script, redirect and word matches the recorded pages", () => {
  const now = JSON.parse(JSON.stringify(contract(pages)));
  assert.deepEqual(Object.keys(now), Object.keys(fixture));
  for (const name of Object.keys(fixture)) assert.deepEqual(now[name], fixture[name], name);
});

test("oauth pages: the wrapper around the card adds no script, link, field or second form", () => {
  for (const [name, p] of Object.entries(pages)) {
    if (!p.html) continue;
    const around = p.html.replace(/<form[\s\S]*<\/form>|<h1[\s\S]*<\/p>|<p data-callback[\s\S]*<\/p>/, "");
    assert.ok(!/<(script|a|form|input|button|iframe|object|embed)\b/i.test(around), name);
    for (const m of around.matchAll(/(?:href|src)="([^"]*)"/g)) assert.match(m[1], /^\/(?!\/)/, `${name}: only this site's own files`);
    assert.ok(outline(p.html).length, name);
  }
});

test("oauth pages: the callback hop loads nothing, because its policy allows nothing", () => {
  assert.match(pages.denied.headers["content-security-policy"], /^default-src 'none'; style-src 'unsafe-inline'/);
  assert.doesNotMatch(pages.denied.html, /<link|<img|<script|url\(/);
});

test("oauth pages: Allow and Cancel are both full buttons", () => {
  for (const name of ["own redis", "managed", "workspace", "fleet"]) {
    assert.match(pages[name].html, /<button[^>]*value="approve"[^>]*>/);
    for (const [value, look] of [["approve", "primary"], ["deny", "secondary"]]) {
      const tag = pages[name].html.match(new RegExp(`<button[^>]*value="${value}"[^>]*>`))[0];
      assert.match(tag, new RegExp(`class="lm-btn lm-btn--${look}"`), `${name} ${value}`);
    }
  }
});
