// How it works: the three silent loops and the agent setup links.
// Moved from public/index.html. Sample data only.
import { html } from "../html.mjs";

export function how() {
  return html`      <section class="ls-how" id="network">
        <div class="ls-steps">
          <div class="ls-stage">
            <div class="section-title"><h2>Every agent reads the same Brief.<br /><span>Every handoff stays in one log.</span></h2></div>
            <div class="ls-pair">
              <div class="ls-tabs"><button type="button" data-step="0">Start with the Brief<i></i></button><button type="button" data-step="1">Keep the tools you use<i></i></button><button type="button" data-step="2">See who finished what<i></i></button></div>
              <article class="ls-step" data-i="0">
                <div class="ls-step-copy"><h3>Start with the Brief</h3><p>One AI prepares the quote. Another checks the numbers. Your next chat opens the same Brief instead of starting from scratch.</p></div>
                <video class="ls-loop" muted loop playsinline preload="none" width="960" height="540" poster="/home-assets/film/loop-brief.jpg" src="/home-assets/film/loop-brief.mp4" aria-label="Codex opens the Brief and starts caught up. Silent loop."></video>
              </article>
              <article class="ls-step" data-i="1">
                <div class="ls-step-copy"><h3>Keep the tools you use</h3><p>Connect Claude Code, Cursor, Codex, Gemini, and ChatGPT to one private space. Every session picks up where the last stopped.</p></div>
                <video class="ls-loop" muted loop playsinline preload="none" width="960" height="540" poster="/home-assets/film/loop-log.jpg" src="/home-assets/film/loop-log.mp4" aria-label="Agents write entries to one shared log. Silent loop."></video>
              </article>
              <article class="ls-step" data-i="2">
                <div class="ls-step-copy"><h3>See who finished what</h3><p>Every entry stamps which agent wrote it and when, so you always know who made the call and who owns the next handoff.</p></div>
                <video class="ls-loop" muted loop playsinline preload="none" width="960" height="540" poster="/home-assets/film/loop-handoff.jpg" src="/home-assets/film/loop-handoff.mp4" aria-label="Claude hands a job to Codex, and Codex accepts. Silent loop."></video>
              </article>
            </div>
          </div>
        </div>
        <div class="section ls-agents" id="connect">
          <h3 class="ls-sub">Plug in the AI you already use.</h3>
          <ul>
            <li><a href="/agents/chatgpt"><img src="/home-assets/agents/chatgpt.svg" alt="" width="28" height="28" loading="lazy"><span>ChatGPT</span></a></li>
            <li><a href="/agents/claude"><picture><source srcset="/home-assets/agents/claude.webp" type="image/webp"><img src="/home-assets/agents/claude.png" alt="" width="28" height="28" loading="lazy"></picture><span>Claude</span></a></li>
            <li><a href="/agents/claude-code"><picture><source srcset="/home-assets/agents/claude-code.webp" type="image/webp"><img src="/home-assets/agents/claude-code.png" alt="" width="28" height="28" loading="lazy"></picture><span>Claude Code</span></a></li>
            <li><a href="/agents/codex"><img src="/home-assets/agents/codex.svg" alt="" width="28" height="28" loading="lazy"><span>Codex</span></a></li>
            <li><a href="/agents/cursor"><img src="/home-assets/agents/cursor.svg" alt="" width="28" height="28" loading="lazy"><span>Cursor</span></a></li>
            <li><a href="/agents/gemini"><picture><source srcset="/home-assets/agents/gemini.webp" type="image/webp"><img src="/home-assets/agents/gemini.png" alt="" width="28" height="28" loading="lazy"></picture><span>Gemini</span></a></li>
            <li><a href="/agents/hermes"><picture><source srcset="/home-assets/agents/hermes.webp" type="image/webp"><img src="/home-assets/agents/hermes.png" alt="" width="28" height="28" loading="lazy"></picture><span>Hermes</span></a></li>
            <li><a href="/agents/muse"><picture><source srcset="/home-assets/agents/muse.webp" type="image/webp"><img src="/home-assets/agents/muse.jpg" alt="" width="28" height="28" loading="lazy"></picture><span>Muse</span></a></li>
          </ul>
          <p>For supported clients, paste the prompt into your AI. It gets the skills and connects after sign-in. ChatGPT users must finish setup on web. <a href="/agents">Choose your AI</a>.</p>
        </div>
      </section>`;
}
