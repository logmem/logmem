// The server sends nothing for these Clerk parts, but the browser draws them at once when Clerk is ready early.
// Without AfterStart, React then draws the whole page again (error 418).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const APP = join(dirname(fileURLToPath(import.meta.url)), "../apps/dashboard/app");
const PART = "<(?:UserButton|UserProfile|SignIn|SignUp|OrganizationSwitcher|OrganizationProfile|Waitlist)\\b";

test("Clerk parts that the server does not send wait for React", () => {
  let found = 0;
  for (const file of readdirSync(APP, { recursive: true }).map(String).filter((f) => f.endsWith(".tsx"))) {
    const text = readFileSync(join(APP, file), "utf8");
    const all = text.match(new RegExp(PART, "g"))?.length ?? 0;
    const waiting = text.match(new RegExp(`<AfterStart>\\s*${PART}`, "g"))?.length ?? 0;
    assert.equal(waiting, all, `${file}: put the Clerk part directly inside <AfterStart>`);
    found += all;
  }
  assert.ok(found >= 3, "the check still finds the account button and the sign-in form");
});
