# Public website analytics

The public marketing pages use PostHog US Cloud for pageviews and page leaves.
The SDK and its configuration load only after the existing cookie banner's
analytics choice is accepted. Private workspace and authentication pages do not
load PostHog. Autocapture, session replay, surveys, feature flags, and person
profiles are disabled. URL queries and fragments are stripped before sending.

## Configure

In the Vercel `logmem` project's **Environment Variables** page, add
`POSTHOG_PROJECT_TOKEN` using the browser ingestion project token from PostHog.
Do not use a personal API key. The ingestion host is `https://us.i.posthog.com`.
PostHog's numeric project ID is not needed by the browser SDK.

Set the variable for Production. Set it for Preview only if you want preview
visits included in that PostHog project (or use a separate test project's token).
The token is delivered to consenting browsers via `/api/posthog-config`; like
other browser analytics keys, it is not a server-side secret. Never commit its
value. Leaving it unset disables PostHog without affecting the website.

Save the variable before merging the integration so the resulting deployment
picks it up. Environment changes require a new deployment.

## Verify

On a deployment with the variable configured, open a marketing page in a fresh
browser profile. Before accepting analytics, there should be no requests to
`/api/posthog-config` or PostHog. Rejecting must keep it off. Accepting should load
the SDK and send a `$pageview`; confirm the event arrives in PostHog. Open a second
page to check saved consent. Confirm `/app` never loads the SDK.

`node --test test/posthog.test.mjs test/gtm-csp.test.mjs` checks consent, safe
configuration, URL scrubbing, SDK failures, and route-specific CSP coverage.
