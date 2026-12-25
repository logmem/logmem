// signup-gate.test.mjs — one voice on public pages: invite-only while hosted
// signup is closed, live beta while it is open.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  CLOSED_PHRASE,
  OPEN_PHRASE,
  openCopy,
  swapInviteCopy,
  fetchSignupOpen,
  applyStateBlocks,
  applySignupGate,
} from "../public/app/signup-gate.js";

const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");

const text = (nodeValue) => ({ nodeType: 3, nodeValue });
const el = (tagName, ...childNodes) => ({ nodeType: 1, tagName, childNodes });

test("openCopy: only an open answer rewrites the phrase", () => {
  assert.equal(openCopy("Hosted: easiest, invite only", false), "Hosted: easiest, invite only");
  assert.equal(openCopy("Hosted: easiest, invite only", null), "Hosted: easiest, invite only");
  assert.equal(openCopy("Hosted: easiest, invite only", true), `Hosted: easiest, ${OPEN_PHRASE}`);
  assert.equal(openCopy("Managed access is invite only.", true), "Managed access is open in the live beta.");
  assert.equal(openCopy("invite-only during the beta", true), "invite-only during the beta", "hyphens are a different phrase");
  assert.equal(openCopy(null, true), null);
  assert.equal(CLOSED_PHRASE, "invite only");
});

test("swapInviteCopy: rewrites text nodes, skips script and style, counts the change", () => {
  const script = el("SCRIPT", text("const note = 'invite only';"));
  const page = el("MAIN", el("H3", text("Hosted: easiest, invite only")), script, el("P", text("Managed access is invite only.")));
  assert.equal(swapInviteCopy(page, true), 2);
  assert.equal(page.childNodes[0].childNodes[0].nodeValue, `Hosted: easiest, ${OPEN_PHRASE}`);
  assert.equal(page.childNodes[2].childNodes[0].nodeValue, "Managed access is open in the live beta.");
  assert.equal(script.childNodes[0].nodeValue, "const note = 'invite only';", "scripts are untouched");
});

test("swapInviteCopy: closed changes nothing and a missing root is safe", () => {
  const page = el("MAIN", el("P", text("Managed access is invite only.")));
  assert.equal(swapInviteCopy(page, false), 0);
  assert.equal(page.childNodes[0].childNodes[0].nodeValue, "Managed access is invite only.");
  assert.equal(swapInviteCopy(null, true), 0);
});

test("fetchSignupOpen: open, closed, refused and broken all give a definite answer", async () => {
  const ok = (open) => async () => ({ ok: true, json: async () => ({ open }) });
  assert.equal(await fetchSignupOpen(ok(true)), true);
  assert.equal(await fetchSignupOpen(ok(false)), false);
  assert.equal(await fetchSignupOpen(async () => ({ ok: false, status: 401 })), null, "a refusal is not an answer");
  assert.equal(await fetchSignupOpen(async () => { throw new Error("offline"); }), null);
  assert.equal(await fetchSignupOpen(async () => ({ ok: true, json: async () => ({ invites: [] }) })), null, "no flag, no answer");
  assert.equal(await fetchSignupOpen(undefined), null);
});

function stateBlocks() {
  const closed = { hidden: false, getAttribute: () => "closed" };
  const open = { hidden: true, getAttribute: () => "open" };
  return { closed, open, root: { querySelectorAll: () => [closed, open] } };
}

test("applyStateBlocks: the open variant only shows on an open answer", () => {
  const a = stateBlocks();
  assert.equal(applyStateBlocks(a.root, true), 2);
  assert.equal(a.closed.hidden, true);
  assert.equal(a.open.hidden, false);

  const b = stateBlocks();
  assert.equal(applyStateBlocks(b.root, false), 0, "the static page already shows the closed copy");
  assert.equal(b.closed.hidden, false);

  assert.equal(applyStateBlocks(null, true), 0);
  assert.equal(applyStateBlocks(stateBlocks().root, null), 0, "no answer, no change");
});

test("applySignupGate: rewrites only on a positive answer", async () => {
  const page = el("MAIN", el("P", text("Managed access is invite only.")));
  assert.equal(await applySignupGate({ root: page, fetchFn: async () => ({ ok: true, json: async () => ({ open: true }) }) }), true);
  assert.equal(page.childNodes[0].childNodes[0].nodeValue, "Managed access is open in the live beta.");

  const closed = el("MAIN", el("P", text("Managed access is invite only.")));
  assert.equal(await applySignupGate({ root: closed, fetchFn: async () => ({ ok: true, json: async () => ({ open: false }) }) }), false);
  assert.equal(closed.childNodes[0].childNodes[0].nodeValue, "Managed access is invite only.");

  const unknown = el("MAIN", el("P", text("Managed access is invite only.")));
  assert.equal(await applySignupGate({ root: unknown, fetchFn: async () => { throw new Error("no"); } }), false);
  assert.equal(unknown.childNodes[0].childNodes[0].nodeValue, "Managed access is invite only.");
});

test("applySignupGate: works the way the pages call it, with a document and the browser's own fetch", async () => {
  const page = el("HTML", el("P", text("Managed access is invite only.")));
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ open: true }) });
  try {
    assert.equal(await applySignupGate({ root: { nodeType: 9, childNodes: [page] } }), true);
  } finally {
    globalThis.fetch = realFetch;
  }
  assert.equal(page.childNodes[0].childNodes[0].nodeValue, "Managed access is open in the live beta.");
});

test("the public pages load the gate and the server gates the sign-in line", () => {
  assert.match(read("public/setup-public.js"), /applySignupGate\(/, "agent pages run the gate");
  assert.match(read("public/signup-gate-page.js"), /applySignupGate\(/, "marketing pages run the gate");
  assert.match(read("public/pricing.html"), /data-signup-state="closed"/);
  assert.match(read("public/pricing.html"), /data-signup-state="open" hidden/);
  assert.match(read("public/pricing.html"), /src="\/signup-gate-page\.js"/);

  const invites = read("api/invites.mjs");
  assert.match(invites, /if \(req\.method === "GET"\) return res\.status\(200\)\.json\(\{ open: signupOpen\(env\) \}\)/, "anonymous readers get the flag only");

  const page = read("src/http/sign-in-page.mjs");
  assert.match(page, /Managed access is invite only\./, "closed copy stays");
  assert.match(page, /Hosted signup is open\./, "open copy exists");
  assert.match(page, /const access = open\s*\?/);
  assert.match(read("api/sign-in.mjs"), /open:signupOpen\(env\)/);
});
