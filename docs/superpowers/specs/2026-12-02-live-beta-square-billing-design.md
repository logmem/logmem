# Live Beta, Square Billing & Audit Fixes Design

**Date:** 2026-12-02  
**Status:** Approved  

## 1. Live Beta & Open Self-Serve Signup
- Enable `LOGMEM_SIGNUP_OPEN=1` in Vercel production (`logmem` and `logmem-dashboard`), activating open Free-tier workspace creation via `signupOpen()` in `src/http/invites.mjs`.
- Keep `/api/onboarding/waitlist` intact for Enterprise inquiries and backwards compatibility.
- Update public copy across `public/index.html`, `public/pricing.html`, `public/onboarding.html`, `public/vs/koalafix.html`, and `public/vs/mem0.html` from waitlist/invite-only to **Live Beta** self-serve (`Open your workspace`, `Start Free`, and direct plan upgrades).

## 2. Square Checkout Payment Links + Subscriptions Webhooks
- **`src/http/square.mjs`:**
  - Env configuration: `SQUARE_ACCESS_TOKEN`, `SQUARE_LOCATION_ID`, `SQUARE_WEBHOOK_SIGNATURE_KEY`, `SQUARE_ENV` (`sandbox` | `production`), and `SQUARE_PLAN_<DEV|PRO|TEAM|SCALE>_<MONTHLY|ANNUAL>`.
  - `createSquareCheckoutLink(...)` calls Square `POST /v2/online-checkout/payment-links` with `subscription_plan_id`, `pre_populated_data.buyer_email`, `redirect_url`, and `payment_note` (`logmem:<workspaceId>:<plan>:<interval>`).
  - `verifySquareWebhookSignature(...)` verifies `x-square-hmacsha256-signature` (`HMAC-SHA256(signatureKey, notificationUrl + rawBody)`), failing closed (`401`) on missing or invalid signatures.
  - `applySquareWebhookEvent(...)` deduplicates by `event_id` in Redis (`lm:square:event:<id>`) and updates `workspace.plan`, `billingStatus`, `externalCustomerId`, and `externalSubscriptionId` via `workspaces.mjs` + `ADMIN_AUDIT_KEY`.
- **Routes:**
  - `POST /api/billing/square/checkout` (`api/billing/square/checkout.mjs`): Requires Clerk session + `canManage` on the workspace.
  - `POST /api/billing/square/webhook` (`api/billing/square/webhook.mjs`): Verifies Square HMAC signature and applies subscription/invoice events idempotently.
- **UI:**
  - `public/pricing.html`: Monthly / Annual (~17% off) toggle + direct plan buttons (`/app` for Free, `/app?upgrade=<plan>&interval=<interval>` for hosted plans).
  - `public/app.html` / `public/app.js` & `logmem-platform` `apps/web/app/usage/page.tsx`: Upgrade controls calling `POST /api/billing/square/checkout`.

## 3. Live Audit Fixes
- Fix mobile `/app` (`375x812`) header `<select>` + `Space:` button overlap.
- Update `vercel.json` CSP for `googletagmanager.com`, `worker-src 'self' blob:`, and `cdn.protect.clerk.com`.
- Fix `/app` `this AI` fallback prompt text before client selection.
- Reconcile `/docs` tool counts (`24 Tools` vs `9 tools`) and add a footer CTA; fix `/onboarding` empty `<h1>` and `?intent=request-invite` initial focus ring.
- Fix homepage `375px` `#hero-prompt` truncation, `Works with` right-edge padding, and `#examples` active tab color state.
