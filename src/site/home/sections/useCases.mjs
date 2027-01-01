// Use cases: the workday examples (home.js fills the chat) and the dashboard screenshot.
// Moved from public/index.html. Sample data only.
import { html } from "../html.mjs";
import { DEFAULT_SHOT } from "../shots.mjs";

/** The app screenshot under the examples. home.js swaps the image when a tab changes. */
export function dashboardShowcase(shot) {
  return html`        <figure id="dashboard-preview" class="dashboard-showcase" aria-labelledby="dashboard-caption">
          <figcaption id="dashboard-caption"><strong id="dashboard-title">${shot.title}</strong><span>The real LogMem app with sample data</span></figcaption>
          <div class="ls-shot"><img id="dashboard-shot" src="${shot.src}" width="${shot.width}" height="${shot.height}" alt="${shot.alt}" loading="lazy"></div>
        </figure>`;
}

export function useCases() {
  return html`      <section class="section use-cases" id="examples">
        <div class="section-title">
          <h2>
            Watch agents hand off real work.<br /><span>Pick your workday below.</span>
          </h2>
        </div>
        <div class="split">
          <div class="case-tabs" role="tablist" aria-label="Business use cases">
            <button role="tab" aria-selected="true" data-case="0">
              <b>Solo operators</b
              ><span
                >Keep quotes, research, admin, and follow-ups moving without
                explaining your business in every chat.</span
              ></button
            ><button
              role="tab"
              aria-selected="false"
              data-case="1"
              tabindex="-1"
            >
              <b>Developers</b
              ><span
                >Turn a customer problem into a brief, a fix, and a review that
                share the same context.</span
              ></button
            ><button
              role="tab"
              aria-selected="false"
              data-case="2"
              tabindex="-1"
            >
              <b>Small businesses</b
              ><span
                >Get a clear picture of customers, suppliers, and the work that
                needs your attention.</span
              ></button
            ><button
              role="tab"
              aria-selected="false"
              data-case="3"
              tabindex="-1"
            >
              <b>Trades & field services</b
              ><span
                >Prepare the estimate, check the materials, and flag what needs
                a site visit.</span
              ></button
            ><button
              role="tab"
              aria-selected="false"
              data-case="4"
              tabindex="-1"
            >
              <b>Restaurants</b
              ><span
                >Bring prep, supplier notes, and shift handoffs into one plan
                for service.</span
              ></button
            ><button
              role="tab"
              aria-selected="false"
              data-case="5"
              tabindex="-1"
            >
              <b>Salespeople</b
              ><span
                >Know who needs a reply, what you promised, and the next
                conversation to prepare.</span
              ></button
            ><button
              role="tab"
              aria-selected="false"
              data-case="6"
              tabindex="-1"
            >
              <b>Managers</b
              ><span
                >Start the day with owners, open decisions, and the handoffs
                that still need an answer.</span
              ></button
            ><button
              role="tab"
              aria-selected="false"
              data-case="7"
              tabindex="-1"
            >
              <b>Small teams</b
              ><span
                >Keep the project moving when work crosses people, AI tools, and
                working hours.</span
              >
            </button>
          </div>
          <div class="phone-panel" role="tabpanel" id="case-panel">
            <div class="chat-head">
              <img
                src="/home-assets/agents/chatgpt.svg"
                width="24"
                height="24"
                alt=""
                class="avatar"
              />
              <div>
                <b id="case-agent">Your planner</b
                ><small>A familiar chat, more connected</small>
              </div>
              <span class="presence"></span>
            </div>
            <div class="phone-body" id="case-content"></div>
            <a class="screenshot-jump lm-link" href="#dashboard-preview"
              >See this space in LogMem ↓</a
            >
            <div class="composer">
              <span>Message your agent</span><span class="send">↑</span>
            </div>
          </div>
        </div>
        <p class="not-for">If you build memory into a product for your own end users, that is a different tool. LogMem coordinates your team’s agents.</p>
${dashboardShowcase(DEFAULT_SHOT)}
      </section>`;
}
