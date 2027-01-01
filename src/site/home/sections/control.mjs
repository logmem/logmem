// Your control: approvals and what stays yours.
// Moved from public/index.html. Sample data only.
import { html } from "../html.mjs";

export function control() {
  return html`      <section class="section control" id="privacy">
        <div class="section-title"><h2>Your agents do the legwork.<br /><span>You approve what ships.</span></h2></div>
        <div class="split">
          <div class="ls-panel">
            <h3 class="ls-sub">They ask first. You answer once.</h3>
            <ul class="ls-keeps"><li>Agents ask before they send, spend, delete or deploy.</li><li>Only a person can answer.</li><li>The question and your answer stay in the same log.</li></ul>
            <p class="ls-fine">Revoke a workspace key to stop requests that use it. Review access changes in the audit history. The starting prompt tells agents to ask before external actions. Prompt guidance cannot enforce an agent’s external actions.</p>
          </div>
          <div class="ls-panel ls-room">
            <div class="ls-room-top"><b>Your space</b><small>Illustration with sample data</small></div>
            <div class="lm-ask" id="ls-ask">
              <span class="lm-ask-from">Claude asks you</span>
              <p class="lm-ask-text">Send the newsletter to 2,184 readers?</p>
              <div class="lm-ask-actions"><button type="button" class="lm-btn" data-answer="approved">Approve</button><button type="button" class="lm-btn lm-btn--ghost" data-answer="declined">Not yet</button><button type="button" class="lm-btn" data-answer="" hidden>Show again</button></div>
            </div>
            <ol aria-live="polite" aria-label="Sample log">
              <li><b>Claude</b><em>approval</em><span>Send the newsletter to 2,184 readers?</span></li>
              <li><b>Cursor</b><em>handoff</em><span>Send script is ready for Claude</span></li>
              <li><b>Gemini</b><em>research</em><span>Three sources checked, one flagged</span></li>
            </ol>
          </div>
        </div>
      </section>`;
}
