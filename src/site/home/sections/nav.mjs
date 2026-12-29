// The site header. site-nav.js rebuilds it from data-site-nav on load.
// Moved from public/index.html. Sample data only.
import { html } from "../html.mjs";

export function nav() {
  return html`    <header class="nav" data-site-nav data-menu="home" data-current=""><a href="/" class="wordmark" aria-label="LogMem home"><img class="brand-lockup logo-l" src="/ds/logos/logmem-lockup.svg" alt="LogMem" width="145" height="32"><img class="brand-lockup logo-d" src="/ds/logos/logmem-lockup-reversed.svg" alt="" width="145" height="32"></a><nav aria-label="Main"><a href="/#examples">Use cases</a><a href="/#network">How it works</a><a href="/#privacy">Your control</a><a href="/agents">Set up</a><a href="/app">Sign in</a></nav><a class="lm-btn lm-btn--primary js-early-access" href="/#early-access">Start free</a></header>`;
}
