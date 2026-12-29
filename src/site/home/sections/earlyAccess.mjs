// Start free: the waitlist form. home-access.js posts it to /api/onboarding/waitlist.
// Moved from public/index.html. Sample data only.
import { html } from "../html.mjs";

export function earlyAccess() {
  return html`      <section class="early-access-section" id="early-access" aria-labelledby="early-access-title">
        <div class="early-access-card lm-panel">
          <div class="early-access-intro">
            <h2 id="early-access-title">Start free.</h2>
            <div data-signup-state="closed">
              <p>One space and 2 agents. No plan to pick. Hosted LogMem is in live beta and invite only for now.</p>
              <ol class="ls-path"><li>Leave your email</li><li>Confirm the link we send</li><li>Open your space when your invite arrives</li></ol>
            </div>
            <p data-signup-state="open" hidden>One space and 2 agents. No plan to pick. Hosted LogMem is in live beta.</p>
            <div class="ls-founder" id="founder">
              <img src="/home-assets/founder-mikey-shaw.jpg" alt="Michael Shaw, founder of LogMem" width="48" height="48" loading="lazy">
              <div>
                <p>Built by Michael Shaw and Mad EZ Media in Charlotte, NC.</p>
                <p class="founder-links"><a class="lm-link" href="https://www.linkedin.com/in/michael-shaw-clt/" rel="noopener">LinkedIn</a> <span aria-hidden="true">·</span> <a class="lm-link" href="https://x.com/madezmedia" rel="noopener">X</a> <span aria-hidden="true">·</span> <a class="lm-link" href="https://mikeyshaw.work" rel="noopener">mikeyshaw.work</a> </p>
                <p class="founder-signals"><a class="lm-link" href="https://github.com/logmem/logmem" rel="noopener">logmem/logmem on GitHub</a> <span aria-hidden="true">·</span> <a class="lm-link" href="https://www.npmjs.com/package/@logmem/mcp" rel="noopener">@logmem/mcp on npm</a> <span aria-hidden="true">·</span> <a class="lm-link" href="/changelog">Changelog (Dec 2026)</a> </p>
              </div>
            </div>
          </div>
          <div class="ls-flow">
            <div data-signup-state="open" hidden><a class="lm-btn lm-btn--primary" href="/app">Create your space</a></div>
            <div data-signup-state="closed">
              <form id="early-access-form" class="early-access-form" novalidate>
                <div class="lm-field"><label class="lm-label" for="early-access-email">Email</label><input class="lm-input" id="early-access-email" name="email" type="email" autocomplete="email" placeholder="you@company.com" required aria-describedby="early-access-email-error"><span class="lm-error" id="early-access-email-error" hidden></span></div>
                <fieldset class="audience-fieldset">
                  <legend>What is it for? <span class="subtle">(optional)</span></legend>
                  <div class="audience-options">
                    <label class="audience-chip"><input type="radio" name="audience" value="agent_fleet"><span>Agent fleet</span></label>
                    <label class="audience-chip"><input type="radio" name="audience" value="business_ai"><span>Business using AI tools</span></label>
                    <label class="audience-chip"><input type="radio" name="audience" value="agency_clients"><span>Agency with clients</span></label>
                  </div>
                </fieldset>
                <div class="lm-hp" aria-hidden="true"><label for="early-access-website">Website</label><input id="early-access-website" name="website" type="text" tabindex="-1" autocomplete="off"></div>
                <p id="early-access-status" class="lm-alert" role="status" aria-live="polite" hidden></p>
                <button class="lm-btn lm-btn--primary" id="early-access-submit" type="submit">Request an invite</button>
                <p class="early-access-legal">By joining, you agree to the <a href="/terms">Terms</a> and <a href="/privacy">Privacy policy</a>. Rather run it yourself? <a href="/start">Self-host free</a>.</p>
              </form>
              <div class="early-access-success" id="early-access-success" role="status" tabindex="-1" hidden>
            <h3>Check your email.</h3>
            <p>Confirm the link we just sent. After you confirm, you are on the waitlist. You can also start today.</p>
            <div class="early-access-actions"><a class="lm-btn lm-btn--primary" href="/start">Self-host in 5 minutes</a><a class="lm-btn lm-btn--secondary" href="/docs">Read the docs</a><a class="lm-btn lm-btn--secondary" href="/app">I have an invite</a></div>
          </div>
            </div>
          </div>
        </div>
      </section>`;
}
