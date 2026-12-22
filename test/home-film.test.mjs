import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";

const url = (p) => new URL("../" + p, import.meta.url);
const read = (p) => readFileSync(url(p), "utf8");
const html = read("public/index.html");
const film = html.match(/<section class="section film"[\s\S]*?<\/section>/)?.[0] || "";

test("home film: loads on demand, never plays by itself, and has captions", () => {
  assert.match(film, /<video[^>]*\bcontrols\b/);
  assert.match(film, /preload="none"/);
  assert.doesNotMatch(film, /autoplay/);
  assert.match(film, /<track kind="captions"/);
});

test("home film: every file it names is self-hosted and present, and the video stays small", () => {
  const files = [...film.matchAll(/(?:src|poster)="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(files.length, 3);
  for (const f of files) {
    assert.match(f, /^\/home-assets\/film\//);
    assert.ok(existsSync(url("public" + f)), f);
  }
  assert.ok(statSync(url("public" + files.find((f) => f.endsWith(".mp4")))).size < 4_000_000);
});

test("home film: play, halfway and complete are tracked", () => {
  assert.match(html, /src="\/home-film\.js"/);
  const js = read("public/home-film.js");
  for (const step of ["play", "halfway", "complete"]) assert.match(js, new RegExp(`track\\('${step}'\\)`));
});
