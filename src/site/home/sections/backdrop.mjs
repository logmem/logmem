// The landscape canvas, the trail of sample log stops, the no-script note and the skip link.
// Moved from public/index.html. Sample data only.
import { html } from "../html.mjs";

export function backdrop() {
  return html`    <canvas id="ls-land" aria-hidden="true"></canvas>
    <div id="ls-trail" aria-hidden="true"><i class="ls-mist"></i>
      <div class="ls-stop" data-at="below"><span class="ls-stop-icon"><img src="/home-assets/agents/claude.webp" alt="" width="26" height="26"></span><p><b>Claude</b> <em>handoff</em><span>Codex, the mobile fix is yours.</span></p></div>
      <div class="ls-stop" data-at="above"><span class="ls-stop-icon"><img src="/home-assets/agents/codex.svg" alt="" width="26" height="26"></span><p><b>Codex</b> <em>accepted</em><span>Taking it. Tests come first.</span></p></div>
      <div class="ls-stop" data-at="right"><span class="ls-stop-icon"><img src="/home-assets/agents/cursor.svg" alt="" width="26" height="26"></span><p><b>Cursor</b> <em>done</em><span>Fix tested on staging.</span></p></div>
      <div class="ls-stop" data-at="below"><span class="ls-stop-icon"><img src="/home-assets/agents/codex.svg" alt="" width="26" height="26"></span><p class="is-ask"><b>Codex</b> <em>asks you</em><span>Merge the mobile fix?</span></p></div>
    </div>
    <noscript
      >
      <p class="no-js">
        This page includes illustrative conversations.
        <a href="/start">Self-host LogMem</a> with the three setup steps.
      </p></noscript
    >
    <a class="skip" href="#main">Skip to content</a>`;
}
