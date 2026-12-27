// Every dashboard route that changes, exports or sends data accepts requests from this site only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";
import { APP, VALID, apiRoutes, call, newSpace, world } from "./dashboard-route-helpers.mjs";

const posts = (await apiRoutes()).filter((r) => r.method !== "GET");
const READS = /^(GET|MGET|EXISTS|HGET|HGETALL|HMGET|SMEMBERS|SCAN|ZRANGE|ZREVRANGE|ZCARD|TTL)$/i;

test("the list holds every route that is not a read", () => {
  assert.ok(posts.length >= 12);
  assert.deepEqual(posts.filter((r) => !VALID[r.path]?.intent).map((r) => r.path), [], "add the route to VALID with its intent");
});

for (const route of posts) {
  const { intent = "missing", body } = VALID[route.path] ?? {};
  test(`${route.method} ${route.path}: only our own site, with the ${intent} header`, async () => {
    const { space } = await newSpace();
    const refused = {
      "another site": { origin: "https://elsewhere.test" },
      "another host of ours": { origin: "https://logmem.test" },
      "the same host without TLS": { origin: "http://app.logmem.test" },
      "no origin": { origin: "none" },
      "a null origin": { origin: "null" },
      "no header": { "x-logmem-intent": "none" },
      "the header of another action": { "x-logmem-intent": "something-else" },
    };
    for (const [name, headers] of Object.entries(refused)) {
      world.calls.length = 0;
      const answer = await call(route, { space, body, headers: { "x-logmem-intent": intent, ...headers } });
      assert.equal(answer.status, 403, name);
      assert.equal(answer.json().error, "request_not_allowed", name);
      assert.deepEqual(world.calls.filter(([c]) => !READS.test(c)), [], `${name}: nothing is written`);
    }
    // A request from our own screen goes on to the route itself.
    const own = await call(route, { space, body, headers: { "x-logmem-intent": intent } });
    assert.doesNotMatch(own.text ?? "", /request_not_allowed/);
  });
}

test("every screen sends the header that its route asks for", () => {
  const intents = Object.values(VALID).map((v) => v.intent).filter(Boolean);
  let seen = 0;
  for (const file of globSync(`${APP}/**/*.tsx`)) {
    for (const part of readFileSync(file, "utf8").split(/(?=\bfetch\()/).slice(1)) {
      const head = part.slice(0, 400);
      if (!/method: 'POST'/.test(head)) continue;
      seen++;
      const intent = head.match(/'x-logmem-intent': '([a-z-]+)'/i)?.[1];
      assert.ok(intents.includes(intent), `${file}: ${head.slice(0, 80)}`);
      const path = head.match(/^fetch\([`']([^`']+)/)?.[1].replace(/\$\{[^}]*\}/, "[space]");
      if (path) assert.equal(intent, VALID[path]?.intent, `${file}: ${path}`);
    }
  }
  assert.ok(seen >= 20, `${seen} requests found`);
});
