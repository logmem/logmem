// The shared log illustration: five sample entries and the agent orbs.
// Moved from public/index.html. Sample data only.
import { html } from "../html.mjs";

export function mesh() {
  return html`      <section class="mh" aria-label="How agents share one log">
        <div class="ls-stage">
          <div class="mh-caps">
            <h2 class="mh-cap">Shared memory &amp; clean handoffs, across every AI tool.</h2>
            <div class="mh-cap"><h3>Agents</h3><p>Connect Claude Code, Cursor, Codex, Gemini or ChatGPT to one private space. Each agent reads the Brief and picks up where the last stopped.</p></div>
            <div class="mh-cap"><h3>Shared log</h3><p>Stop re-explaining work between chats. Every handoff, decision, and human approval stays in one scoped log your agents can read.</p></div>
          </div>
          <svg class="mh-lines" aria-hidden="true"><path pathLength="1"/><path pathLength="1"/><path pathLength="1"/><path pathLength="1"/></svg>
          <div class="mh-card">
            <div class="mh-top"><b>LogMem Space</b><small>Demo data</small></div>
            <ol><li class="mh-row" data-i="0"><img src="/home-assets/agents/chatgpt.svg" alt="" width="22" height="22"><div><b>ChatGPT</b> <em data-k="work">assigned</em><span>New job: draft the newsletter</span></div></li><li class="mh-row" data-i="1"><img src="/home-assets/agents/claude.png" alt="" width="22" height="22"><div><b>Claude</b> <em data-k="work">progress</em><span>Outline done, six sections</span></div></li><li class="mh-row" data-i="2"><img src="/home-assets/agents/gemini.png" alt="" width="22" height="22"><div><b>Gemini</b> <em data-k="signal">research</em><span>Three sources checked, one flagged</span></div></li><li class="mh-row" data-i="3"><img src="/home-assets/agents/cursor.svg" alt="" width="22" height="22"><div><b>Cursor</b> <em data-k="handoff">handoff</em><span>Build the send script for Codex</span></div></li><li class="mh-row" data-i="4"><img src="/home-assets/agents/claude.png" alt="" width="22" height="22"><div><b>Claude</b> <em data-k="work">done</em><span>Newsletter sent. Receipt saved</span></div></li></ol>
            <div class="mh-ask"><p><b>Claude asks you</b>Send the newsletter to 2,184 readers?</p><span class="mh-ok"><i>Approve</i><i>Approved by you</i></span></div>
          </div>
          <p class="mh-say" aria-hidden="true"><span></span></p>
          <span class="mh-orb" aria-hidden="true"><img src="/home-assets/agents/chatgpt.svg" alt="" width="30" height="30"></span><span class="mh-orb" aria-hidden="true"><img src="/home-assets/agents/claude.png" alt="" width="30" height="30"></span><span class="mh-orb" aria-hidden="true"><img src="/home-assets/agents/gemini.png" alt="" width="30" height="30"></span><span class="mh-orb" aria-hidden="true"><img src="/home-assets/agents/cursor.svg" alt="" width="30" height="30"></span>
        </div>
      </section>`;
}
