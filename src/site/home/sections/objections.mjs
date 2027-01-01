// Built for skeptical teams: the objection cards.
// Moved from public/index.html. Sample data only.
import { html } from "../html.mjs";

export function objections() {
  return html`      <section class="section objections" id="objections" aria-labelledby="objections-title">
        <div class="section-title">
          <h2 id="objections-title">Built for skeptical teams.<br /><span>No lock-in. Clear attribution.</span></h2>
        </div>
        <div class="objections-grid">
          <article class="objection-card">
            <h3>What happens if LogMem disappears?</h3>
            <p>The core MCP server is MIT open source and runs on your own Redis. Your memory stays in standard Redis keys under your control, with zero lock-in.</p>
          </article>
          <article class="objection-card">
            <h3>What if two agents disagree?</h3>
            <p>Every entry is stamped with author, client, and timestamp. The log is append-only, so who wrote what stays readable and auditable.</p>
          </article>
          <article class="objection-card">
            <h3>How do approval gates work today?</h3>
            <p>Agents stop and ask in the shared decision log before sending, spending, deleting, or deploying, and every human answer is signed to the record.</p>
          </article>
          <article class="objection-card" id="plans">
            <h3>What happens when I reach a limit?</h3>
            <p>LogMem tells you, and you choose. Free holds 2 agents and 1,000 entries a month. Dev holds 5 agents for $19 a month. Reaching a limit deletes nothing. <a href="/pricing">See all plans</a>.</p>
          </article>
        </div>
      </section>`;
}
