// GET /api/onboarding/waitlist/confirm?token=...
//
// Completes double opt-in for a pending waitlist row. On success, marks the
// row confirmed and sends the welcome email (best effort). Idempotent when
// the address is already confirmed. Never echoes the token or the email in
// the HTML body beyond the brand copy.

import { serverRedis, noStore } from "../../../src/http/onboarding.mjs";
import { confirmSignup } from "../../../src/http/waitlist-store.mjs";
import { logRequest, sendServerError } from "../../../src/http/log.mjs";
import { sendWaitlistConfirmation } from "../../../src/http/waitlist-email.mjs";

export const config = { runtime: "nodejs", maxDuration: 10 };

const ROUTE = "/api/onboarding/waitlist/confirm";

function page({ title, lead, ok }) {
  const tone = ok ? "#0f3d2e" : "#5c1a1a";
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} · LogMem</title>
<style>
body{margin:0;font:16px/1.5 system-ui,-apple-system,sans-serif;background:#f6f3ee;color:#1a1a1a}
main{max-width:32rem;margin:4rem auto;padding:1.5rem;background:#fff;border:1px solid #e5dfd4;border-radius:12px}
h1{font-size:1.35rem;margin:0 0 .75rem;color:${tone}}
p{margin:0 0 1rem}
a{color:#0f3d2e}
</style>
</head>
<body>
<main>
<h1>${title}</h1>
<p>${lead}</p>
<p><a href="/">Back to LogMem</a> · <a href="/start">Self-host free</a></p>
</main>
</body>
</html>`;
}

function readToken(req) {
  try {
    const host = req.headers?.host || "localhost";
    const url = new URL(req.url || "/", `https://${host}`);
    const token = url.searchParams.get("token");
    return typeof token === "string" ? token : "";
  } catch {
    return "";
  }
}

export function createHandler({
  redis: getRedis = () => serverRedis(),
  now = () => Date.now(),
  log,
  env = process.env,
  sendConfirmation = sendWaitlistConfirmation,
} = {}) {
  return async function handler(req, res) {
    const t0 = performance.now();
    noStore(res);
    const doneHtml = (status, html, ok) => {
      res.statusCode = status;
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.end(html);
      logRequest({ route: ROUTE, method: req.method, ms: performance.now() - t0, ok, status }, log ? { sink: log } : {});
    };
    if (req.method !== "GET" && req.method !== "HEAD") {
      res.setHeader("Allow", "GET, HEAD");
      return doneHtml(405, page({ title: "Method not allowed", lead: "Open the link from your email.", ok: false }), false);
    }
    const redis = getRedis();
    if (!redis) {
      return doneHtml(503, page({ title: "Waitlist unavailable", lead: "The waitlist is not open on this deployment.", ok: false }), false);
    }
    try {
      const token = readToken(req);
      const result = await confirmSignup(redis, { token, now: now() });
      if (!result.ok) {
        return doneHtml(400, page({
          title: "Link expired or already used",
          lead: "Request a new confirmation from the waitlist form, or sign up again with the same email.",
          ok: false,
        }), false);
      }
      if (!result.already) {
        try {
          const mail = await sendConfirmation(result.email, { env });
          logRequest({ route: ROUTE, ok: mail.sent, event: "waitlist_email", status: mail.status ?? mail.reason ?? null }, log ? { sink: log } : {});
        } catch {
          logRequest({ route: ROUTE, ok: false, err: "waitlist email failed" }, log ? { sink: log } : {});
        }
      }
      return doneHtml(200, page({
        title: "You are on the waitlist",
        lead: "This email address is confirmed. We will email you when hosted access opens.",
        ok: true,
      }), true);
    } catch (e) {
      sendServerError(res, ROUTE, e, log ? { sink: log } : {});
    }
  };
}

export default createHandler();
