// logmem.si/app sends people to the new dashboard. Every old address must reach the page with the same job.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { NEW, stays, target } from "../public/app/forward.js";
import { upgradeChoice } from "../apps/dashboard/lib/server/routes.mjs";

const at = (hostname, search = "") => ({ hostname, search });
const ctx = { spaceId: "B", spaces: [{ id: "A", namespace: "first" }, { id: "B", namespace: "second" }] };

test("the app page starts the forward script, and nothing else starts the old dashboard", () => {
  const html = readFileSync(new URL("../public/app.html", import.meta.url), "utf8");
  assert.match(html, /<script type="module" src="\/app\/forward\.js"><\/script>/);
  assert.doesNotMatch(html, /main\.js/);
  assert.equal(NEW, "https://app.logmem.si");
});

test("only logmem.si forwards", () => {
  assert.equal(stays(at("logmem.si")), false);
  for (const host of ["app.logmem.si", "www.logmem.si", "localhost", "127.0.0.1", "logmem.example.com", "logmem.si.example.com", "logmem-git-main-x.vercel.app"]) {
    assert.equal(stays(at(host)), true, host);
  }
});

test("?old=1 and ?operator=1 keep the old dashboard", () => {
  for (const search of ["?old=1", "?operator=1", "?operator=1&x=2", "?setup=managed&old=1"]) assert.equal(stays(at("logmem.si", search)), true, search);
  for (const search of ["", "?old=0", "?old", "?operator=0"]) assert.equal(stays(at("logmem.si", search)), false, search);
});

test("an old bookmark opens the same page in the space the person used last", () => {
  const cases = {
    "": "/today", "#/home": "/today", "#/unknown": "/today",
    "#/needs": "/inbox", "#/decisions": "/decisions", "#/blockers": "/work", "#/jobs": "/work", "#/job/fix%2Flogin": "/work/fix%2Flogin",
    "#/plans": "/plans", "#/plan/launch": "/plans/launch", "#/agents": "/agents", "#/agent/atlas": "/agents/atlas",
    "#/activity": "/activity", "#/recall/login%20timeout": "/recall?q=login%20timeout", "#/channels/field-notes": "/knowledge/field-notes",
    "#/chat": "/chat", "#/health": "/health", "#/slots": "/schedule", "#/access": "/access",
    "#/account": "/settings", "#/account/billing": "/settings?tab=billing", "#/settings/export": "/settings?tab=export",
    "#/discussion/job/ship": "/work/ship#comments", "#/discussion/coord/r1": "/requests/r1", "#/write/ship": "/work/ship/walkthrough",
  };
  for (const [hash, page] of Object.entries(cases)) assert.equal(target("", hash, ctx), `/space/B${page}`, hash);
  assert.equal(target("", "#/walk/first/t1", ctx), "/space/A/tasks/t1/walk");
  assert.equal(target("", "#/admin-billing", {}), "/admin/billing");
  assert.equal(target("?billing=success&plan=pro", "", ctx), "/space/B/settings?tab=billing");
});

test("without a known space the new dashboard asks for one", () => {
  assert.equal(target("", "#/work", {}), "/select-space");
  assert.equal(target("?setup=managed&signin=1", "", {}), "/select-space");
});

test("invitation, claim and plan links keep their value", () => {
  assert.equal(target("?invite=lmi_a%2Bb", "", ctx), "/select-space?invite=lmi_a%2Bb");
  assert.equal(target("?claim=a%2Fb", "", ctx), "/claim/a%2Fb");
  for (const plan of ["dev", "pro", "team", "scale"]) assert.ok(upgradeChoice(target(`?upgrade=${plan}&interval=annual`, "", ctx)), plan);
  assert.equal(target("?upgrade=pro", "", {}), "/upgrade/pro/monthly");
  assert.equal(target("?upgrade=nope", "", ctx), "/space/B/today");
});

test("a target never leaves the new dashboard", () => {
  for (const [search, hash] of [["", "#//evil.example"], ["", "#/job/..%2F..%2Fevil"], ["?claim=//evil.example", ""], ["?invite=https://evil.example", ""], ["", "#/__proto__"], ["", "#/constructor"], ["", "#/job/%E0%A4%A"]]) {
    assert.equal(new URL(NEW + target(search, hash, ctx)).origin, NEW, search + hash);
  }
});
