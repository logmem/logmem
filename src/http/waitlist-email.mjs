// Waitlist mail through Resend, best effort by contract: the sign-up reply
// stays {ok:true} whether or not mail leaves the building, and a broken mail
// path never fails a sign-up. Fixed log text only through the caller: nothing
// here logs the recipient, the key or the provider body.
import { getSecret } from "../lib/secrets.mjs";
import { waitlistConfirmation, waitlistConfirmRequest } from "../email/templates.mjs";

export const RESEND_URL = "https://api.resend.com/emails";
export const DEFAULT_FROM = "LogMem <welcome@logmem.si>";
export const CONFIRM_SUBJECT = "You are on the LogMem waitlist";
export const CONFIRM_REQUEST_SUBJECT = "Confirm your LogMem waitlist email";
const TIMEOUT_MS = 4000;

async function sendTemplate(to, template, { env = process.env, fetchImpl = fetch, timeoutMs = TIMEOUT_MS } = {}) {
  const key = getSecret("RESEND_API_KEY", env);
  if (!key) return { sent: false, reason: "not_configured" };
  const from = getSecret("RESEND_FROM", env) || DEFAULT_FROM;
  const { subject, text, html } = template;
  try {
    const res = await fetchImpl(RESEND_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from,
        to: [to],
        subject,
        text,
        html,
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    return res.ok ? { sent: true, status: res.status } : { sent: false, status: res.status };
  } catch (e) {
    return { sent: false, reason: e?.name === "TimeoutError" ? "timeout" : "transport" };
  }
}

/**
 * Send the confirm-your-email link. Never throws. Returns the same shape as
 * sendWaitlistConfirmation.
 */
export async function sendWaitlistConfirmRequest(email, { link, env = process.env, fetchImpl = fetch, timeoutMs = TIMEOUT_MS } = {}) {
  if (typeof link !== "string" || !link.trim()) return { sent: false, reason: "missing_link" };
  return sendTemplate(email, waitlistConfirmRequest({ link: link.trim() }), { env, fetchImpl, timeoutMs });
}

/**
 * Send the waitlist confirmation (welcome). Never throws, never returns the
 * provider body (it can echo the address). Returns { sent: true, status } on a
 * 2xx, { sent: false, status } on a provider refusal, { sent: false, reason }
 * when unconfigured or the transport failed.
 */
export async function sendWaitlistConfirmation(email, { env = process.env, fetchImpl = fetch, timeoutMs = TIMEOUT_MS } = {}) {
  return sendTemplate(email, waitlistConfirmation({ email }), { env, fetchImpl, timeoutMs });
}
