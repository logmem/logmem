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
  return `<!doctype html>
<html lang="en" class="ls-still" data-look="landscape" data-theme="light">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} · LogMem</title>
<link rel="stylesheet" href="/ds/tokens/logmem.css"><link rel="stylesheet" href="/ds/components/bundle.css"><link rel="stylesheet" href="/interior.css">
<style>
html:root:root body.interior{margin:0;background:transparent}
main{box-sizing:border-box;min-height:100svh;display:grid;justify-items:center;align-content:center;gap:22px;padding:40px 16px}
.interior main section{box-sizing:border-box;width:min(500px,100%);display:grid;gap:16px;padding:clamp(26px,6vw,34px) clamp(20px,6vw,32px)}
.interior main h1{font-size:clamp(32px,5vw,40px)}
.interior main .off{color:var(--danger)}
section p{color:var(--text-muted)}
.interior main a{color:var(--brand)}
</style>
</head>
<body class="lm interior">
<main>
<img src="/ds/logos/logmem-lockup.svg" alt="" width="145" height="32">
<section class="lm-pane">
<h1${ok ? "" : ' class="off"'}>${title}</h1>
<p>${lead}</p>
<p><a href="/">Back to LogMem</a> · <a href="/start">Self-host free</a></p>
</section>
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
