// The floo hero: the headline, the story steps and the integrations strip. floo-hero.js drives it.
// Moved from public/index.html. Sample data only.
import { html } from "../html.mjs";

export function hero() {
  return html`      <section id="floo-root" class="fld" aria-label="LogMem shared memory story">
        <svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs><symbol id="floo-chat" viewBox="0 0 24 24"><path fill="currentColor" d="M13.209 3.026a9.5 9.5 0 0 1 4.464 1.505c6.242 4.059 5.583 13.444-1.168 16.586c-1.264.588-2.616.857-4.005.883H6a3.2 3.2 0 0 1-1.168-.236C3.705 21.288 3.04 20.201 3 19v-6.5c.017-.933.132-1.848.402-2.744c1.279-4.249 5.386-7.056 9.807-6.73M10 14c-.923.053-1.385 1.171-.625 1.78c.184.149.392.207.625.22h2c.383-.022.725-.206.898-.56a1 1 0 0 0 0-.88c-.173-.354-.515-.538-.898-.56Zm0-4c-1.205.069-1.363 1.709-.229 1.974L10 12h5c.46-.026.865-.305.974-.771c.15-.645-.344-1.193-.974-1.229Z"/></symbol><symbol id="floo-dl" viewBox="0 0 24 24"><path fill="currentColor" d="M5.006 19.994h13.988l.006-.051V16l.034-.259a1.01 1.01 0 0 1 1.466-.607c.322.186.476.506.5.866v4c-.027.721-.385 1.384-1.024 1.742A2.1 2.1 0 0 1 19 22H5a2.3 2.3 0 0 1-.566-.085C3.575 21.662 3.032 20.878 3 20v-4c.03-.451.288-.844.741-.966c.656-.176 1.217.327 1.259.966v3.943ZM11 13.243V3c.036-.543.428-1 1-1s.964.457 1 1v10.243l2.535-2.536l.208-.159a1.01 1.01 0 0 1 1.466.607c.096.36-.021.695-.259.966l-4.243 4.243c-.204.179-.429.293-.707.293s-.503-.114-.707-.293L7.05 12.121c-.238-.271-.355-.606-.259-.966a1.01 1.01 0 0 1 1.466-.607l.207.159Z"/></symbol><symbol id="floo-loader" viewBox="0 0 24 24"><defs><linearGradient id="flooSpinA" x1="12" x2="12" y1="21" y2="3" gradientUnits="userSpaceOnUse"><stop offset=".05" stop-color="currentColor" stop-opacity=".55"/><stop offset=".3" stop-color="currentColor" stop-opacity=".85"/><stop offset="1" stop-color="currentColor"/></linearGradient><linearGradient id="flooSpinB" x1="13" x2="13" y1="21" y2="3" gradientUnits="userSpaceOnUse"><stop offset=".05" stop-color="currentColor" stop-opacity=".55"/><stop offset=".45" stop-color="currentColor" stop-opacity=".15"/><stop offset=".823" stop-color="currentColor" stop-opacity=".05"/></linearGradient></defs><path fill="url(#flooSpinA)" d="M2 12c0 5.523 4.477 10 10 10v-2a8 8 0 1 1 0-16a1 1 0 1 0 0-2q-.563 0-1.11.06C5.889 2.615 2 6.853 2 12"/><path fill="url(#flooSpinB)" d="M20 12a8 8 0 0 1-8 8v2c5.523 0 10-4.477 10-10a9.97 9.97 0 0 0-2.778-6.917a1 1 0 0 0-1.444 1.384A7.97 7.97 0 0 1 20 12"/></symbol><symbol id="floo-mcp" viewBox="0 0 24 24"><path fill="currentColor" d="M11.471 4.149c.691.161 1.169.652 1.422 1.299l.806 2.361c.162.434.365.834.655 1.198c.378.474.863.86 1.41 1.12l.427.174l2.361.806c.254.099.413.17.626.341c.862.692.967 2.045.24 2.873c-.239.273-.532.441-.866.572c-1.322.515-2.851.718-3.896 1.763a4 4 0 0 0-.783 1.108l-.174.428l-.806 2.36c-.341.875-1.092 1.421-2.051 1.348c-.825-.063-1.441-.595-1.735-1.348l-.806-2.36a4.3 4.3 0 0 0-.655-1.199a4 4 0 0 0-1.41-1.12l-.428-.174l-2.36-.806c-.254-.099-.413-.17-.626-.341c-.862-.692-.968-2.045-.24-2.873c.239-.273.532-.441.866-.572c1.322-.514 2.851-.718 3.896-1.763c.322-.321.588-.698.783-1.108l.174-.427l.806-2.361c.252-.647.731-1.138 1.421-1.299c.309-.073.635-.073.943 0m8.826-.446l1.026.351c.328.131.58.383.655.737a1.005 1.005 0 0 1-.464 1.067l-.191.088l-1.026.351l-.351 1.026l-.088.191c-.141.236-.38.407-.649.464a1 1 0 0 1-.614-.064c-.263-.116-.436-.328-.541-.591l-.351-1.026l-1.026-.351l-.191-.088a1 1 0 0 1-.464-.649a1 1 0 0 1 .064-.614c.116-.263.328-.436.591-.541l1.026-.351l.351-1.026c.131-.328.383-.58.737-.655q.209-.044.418 0c.269.057.508.228.649.464l.088.191Z"/></symbol><symbol id="floo-claude" viewBox="0 0 24 24"><path fill="currentColor" d="m4.714 15.956l4.718-2.648l.079-.23l-.08-.128h-.23l-.79-.048l-2.695-.073l-2.337-.097l-2.265-.122l-.57-.121l-.535-.704l.055-.353l.48-.321l.685.06l1.518.104l2.277.157l1.651.098l2.447.255h.389l.054-.158l-.133-.097l-.103-.098l-2.356-1.596l-2.55-1.688l-1.336-.972l-.722-.491L2 6.223l-.158-1.008l.656-.722l.88.06l.224.061l.893.686l1.906 1.476l2.49 1.833l.364.304l.146-.104l.018-.072l-.164-.274l-1.354-2.446l-1.445-2.49l-.644-1.032l-.17-.619a3 3 0 0 1-.103-.729L6.287.133L6.7 0l.995.134l.42.364l.619 1.415L9.735 4.14l1.555 3.03l.455.898l.243.832l.09.255h.159V9.01l.127-1.706l.237-2.095l.23-2.695l.08-.76l.376-.91l.747-.492l.583.28l.48.685l-.067.444l-.286 1.851l-.558 2.903l-.365 1.942h.213l.243-.242l.983-1.306l1.652-2.064l.728-.82l.85-.904l.547-.431h1.032l.759 1.129l-.34 1.166l-1.063 1.347l-.88 1.142l-1.263 1.7l-.79 1.36l.074.11l.188-.02l2.853-.606l1.542-.28l1.84-.315l.832.388l.09.395l-.327.807l-1.967.486l-2.307.462l-3.436.813l-.043.03l.049.061l1.548.146l.662.036h1.62l3.018.225l.79.522l.473.638l-.08.485l-1.213.62l-1.64-.389l-3.825-.91l-1.31-.329h-.183v.11l1.093 1.068l2.003 1.81l2.508 2.33l.127.578l-.321.455l-.34-.049l-2.204-1.657l-.85-.747l-1.925-1.62h-.127v.17l.443.649l2.343 3.521l.122 1.08l-.17.353l-.607.213l-.668-.122l-1.372-1.924l-1.415-2.168l-1.141-1.943l-.14.08l-.674 7.254l-.316.37l-.728.28l-.607-.461l-.322-.747l.322-1.476l.388-1.924l.316-1.53l.285-1.9l.17-.632l-.012-.042l-.14.018l-1.432 1.967l-2.18 2.945l-1.724 1.845l-.413.164l-.716-.37l.066-.662l.401-.589l2.386-3.036l1.439-1.882l.929-1.086l-.006-.158h-.055L4.138 18.56l-1.13.146l-.485-.456l.06-.746l.231-.243l1.907-1.312Z"/></symbol><symbol id="floo-openai" viewBox="0 0 24 24"><path fill="currentColor" d="M22.282 9.821a6 6 0 0 0-.516-4.91a6.05 6.05 0 0 0-6.51-2.9A6.065 6.065 0 0 0 4.981 4.18a6 6 0 0 0-3.998 2.9a6.05 6.05 0 0 0 .743 7.097a5.98 5.98 0 0 0 .51 4.911a6.05 6.05 0 0 0 6.515 2.9A6 6 0 0 0 13.26 24a6.06 6.06 0 0 0 5.772-4.206a6 6 0 0 0 3.997-2.9a6.06 6.06 0 0 0-.747-7.073M13.26 22.43a4.48 4.48 0 0 1-2.876-1.04l.141-.081l4.779-2.758a.8.8 0 0 0 .392-.681v-6.737l2.02 1.168a.07.07 0 0 1 .038.052v5.583a4.504 4.504 0 0 1-4.494 4.494M3.6 18.304a4.47 4.47 0 0 1-.535-3.014l.142.085l4.783 2.759a.77.77 0 0 0 .78 0l5.843-3.369v2.332a.08.08 0 0 1-.033.062L9.74 19.95a4.5 4.5 0 0 1-6.14-1.646M2.34 7.896a4.5 4.5 0 0 1 2.366-1.973V11.6a.77.77 0 0 0 .388.677l5.815 3.354l-2.02 1.168a.08.08 0 0 1-.071 0l-4.83-2.786A4.504 4.504 0 0 1 2.34 7.872zm16.597 3.855l-5.833-3.387L15.119 7.2a.08.08 0 0 1 .071 0l4.83 2.791a4.494 4.494 0 0 1-.676 8.105v-5.678a.79.79 0 0 0-.407-.667m2.01-3.023l-.141-.085l-4.774-2.782a.78.78 0 0 0-.785 0L9.409 9.23V6.897a.07.07 0 0 1 .028-.061l4.83-2.787a4.5 4.5 0 0 1 6.68 4.66zm-12.64 4.135l-2.02-1.164a.08.08 0 0 1-.038-.057V6.075a4.5 4.5 0 0 1 7.375-3.453l-.142.08L8.704 5.46a.8.8 0 0 0-.393.681zm1.097-2.365l2.602-1.5l2.607 1.5v2.999l-2.597 1.5l-2.607-1.5Z"/></symbol><symbol id="floo-gemini" viewBox="0 0 24 24"><path fill="currentColor" d="M11.04 19.32Q12 21.51 12 24q0-2.49.93-4.68q.96-2.19 2.58-3.81t3.81-2.55Q21.51 12 24 12q-2.49 0-4.68-.93a12.3 12.3 0 0 1-3.81-2.58a12.3 12.3 0 0 1-2.58-3.81Q12 2.49 12 0q0 2.49-.96 4.68q-.93 2.19-2.55 3.81a12.3 12.3 0 0 1-3.81 2.58Q2.49 12 0 12q2.49 0 4.68.96q2.19.93 3.81 2.55t2.55 3.81"/></symbol><symbol id="floo-cursor" viewBox="0 0 24 24"><path fill="currentColor" d="M11.503.131L1.891 5.678a.84.84 0 0 0-.42.726v11.188c0 .3.162.575.42.724l9.609 5.55a1 1 0 0 0 .998 0l9.61-5.55a.84.84 0 0 0 .42-.724V6.404a.84.84 0 0 0-.42-.726L12.497.131a1.01 1.01 0 0 0-.996 0M2.657 6.338h18.55c.263 0 .43.287.297.515L12.23 22.918c-.062.107-.229.064-.229-.06V12.335a.59.59 0 0 0-.295-.51l-9.11-5.257c-.109-.063-.064-.23.061-.23"/></symbol></defs></svg>
        <div id="floo-body" class="fld-body">
          <div class="stage">
            <div class="floo-hero" id="floo-hero">
              <div class="scene" id="floo-scene">
                <div class="sky"></div>
                <div class="crm" id="floo-crm">
                  <div class="who">
                    <span class="pod-icon" data-pad-avatar data-pad-size="sm" data-pad-state="idle"></span>
                    <div><b>LogMem Space</b><small>space:madez</small></div>
                  </div>
                  <div class="board"><em>Brief:</em>Active<svg class="i"><use href="#floo-dl"/></svg></div>
                  <div class="sc s1"><span class="lb">Jobs</span><span class="ct">23</span>
                    <div class="num n1">12<small>done today</small></div>
                    <div class="num n2">10<small>in progress</small></div>
                    <div class="num n3">1<small>needs approval</small></div>
                  </div>
                  <div class="sc s2"><span class="lb">Entries logged</span><span class="ct">today</span><div class="big">1 284</div></div>
                  <div class="avs">
                    <i style="top:15px;background-image:url(/home-assets/showcase-avatar-1.jpg)"></i>
                    <i style="top:53px;background:var(--claude)"><svg class="i"><use href="#floo-claude"/></svg></i>
                    <i style="top:91px;background:#121212;font-size:11px"><svg class="i"><use href="#floo-cursor"/></svg></i>
                    <i style="top:129px;background-image:url(/home-assets/showcase-avatar-2.jpg)"></i>
                  </div>
                  <div class="chat">
                    <div class="msg" style="left:14px;top:15px;width:268px"><div class="t">Mikey <span>#launch-gate</span><svg class="i"><use href="#floo-chat"/></svg></div><p><b>@agent</b> pick up where Cursor stopped.</p></div>
                    <div class="lookup" style="right:17px;top:72px"><svg class="i" id="floo-spin"><use href="#floo-loader"/></svg>Claude Code reading Brief</div>
                    <div class="found" id="floo-found" style="left:56px;top:100px;width:226px"><p>Done ✅</p><p>Picked up PR #354 context from the log.</p><p>Waiting on your sign-off before merge.</p></div>
                  </div>
                  <div class="cur" id="floo-cur"><svg viewBox="0 0 16 16"><path d="M2 1.5l11.5 6.2-5.2 1.3-2.4 4.9z" fill="#d97757" stroke="#fff" stroke-width="1.2" stroke-linejoin="round"/></svg><span>Claude Code</span></div>
                </div>
                <div class="grass"></div>
              </div>

              <div class="badge" id="floo-badge">Handoffs &amp; coordination for <span class="mk"><svg class="i"><use href="#floo-claude"/></svg></span><span class="mono">Claude · ChatGPT · Cursor · Codex</span></div>
              <h1 class="h1 serif" id="floo-h1"><span>One shared memory for your agent fleet.</span></h1>
              <div class="hero-sub" id="floo-sub">Claude Code, Codex, Cursor and ChatGPT write to one attributed log, read a Brief before they start, and stop to ask you before anything irreversible.</div>
              <div class="hero-actions" id="floo-actions"><a class="cta js-early-access" id="floo-cta" href="/#early-access">Start free →</a></div>
              <div class="hero-owner-link" id="floo-owner"><a href="/how-to">Running a business, not a codebase? See how owners use it</a></div>
              <div class="hint" id="floo-hint"><i></i></div>
              <h2 class="h2 serif" id="floo-h2"><span>Shared memory &amp; clean handoffs,</span><span>across every AI tool.</span></h2>
            </div>

            <div class="panel" id="floo-panel">
              <div class="tabs" id="floo-tabs">
                <div class="tab" id="floo-tab0" style="left:33px"><b>Agents</b><small>Claude Code, Cursor, Codex</small></div>
                <div class="tab off" id="floo-tab1" style="left:207px"><b>Shared log</b><small>Handoffs &amp; approvals</small></div>
                <div class="tab off" id="floo-tab2" style="left:376px"><b>Spaces</b><small>Walled memory</small></div>
                <div class="tab off" id="floo-tab3" style="left:527px"><b>Brief</b><small>Start every shift</small></div>
                <div class="bar" id="floo-bar0" style="left:0;width:191px"><i></i></div>
                <div class="bar" id="floo-bar1" style="left:191px;width:172px"><i></i></div>
                <div class="bar" style="left:363px;width:151px"><i></i></div>
                <div class="bar" style="left:514px;width:183px"><i></i></div>
              </div>
              <div class="copy" id="floo-copyA">
                <h3 class="serif">Agents</h3>
                <p>Connect Claude Code, Cursor, Codex, Gemini or<br>ChatGPT to one private space. Each agent reads<br>the Brief and picks up where the last stopped.</p>
                <div class="panel-proof">
                  <div class="proof-row"><span class="proof-k">01</span><span>Connect via MCP or CLI in 60 seconds</span></div>
                  <div class="proof-row"><span class="proof-k">02</span><span>Every shift starts with <code>logmem_brief()</code></span></div>
                  <div class="proof-row"><span class="proof-k">03</span><span>Zero re-explaining between tools</span></div>
                </div>
                <a class="js-early-access" href="#early-access">Start free →</a>
              </div>
              <div class="copy" id="floo-copyB">
                <h3 class="serif">Shared log</h3>
                <p>Stop re-explaining work between chats. Every<br>handoff, decision, and human approval stays<br>in one scoped log your agents can read.</p>
                <div class="panel-proof">
                  <div class="proof-row"><span class="proof-k">Handoff</span><span>Claude → Cursor with diff &amp; next step</span></div>
                  <div class="proof-row"><span class="proof-k">Gate</span><span>Human sign-off before merge or send</span></div>
                  <div class="proof-row"><span class="proof-k">Scope</span><span>Walled per project, readable by your team</span></div>
                </div>
                <a href="/agents" style="padding:0 36px">Connect an agent →</a>
              </div>
            </div>

            <div class="pic" id="floo-pic">
              <div class="rock" id="floo-rock"></div>
              <div class="glass" id="floo-glass">
                <div class="ch"><span class="on"><svg class="i"><use href="#floo-claude"/></svg></span><span><svg class="i"><use href="#floo-cursor"/></svg></span><span><svg class="i"><use href="#floo-openai"/></svg></span><span><svg class="i"><use href="#floo-gemini"/></svg></span><span><svg class="i"><use href="#floo-mcp"/></svg></span></div>
                <span class="gav" style="background-image:url(/home-assets/showcase-avatar-3.jpg)"></span>
                <div class="msg" id="floo-gmsg" style="left:58px;top:89px;width:269px;background:#fff"><div class="t">Mikey <span>#brief</span><svg class="i"><use href="#floo-chat"/></svg></div><p><b>@claude</b> what did Cursor finish overnight?</p></div>
                <div class="lookup" id="floo-glook" style="right:24px;top:145px"><svg class="i" id="floo-spin2"><use href="#floo-loader"/></svg>Reading 2 handoffs</div>
                <div class="found" id="floo-gfound" style="left:103px;top:174px;width:224px"><p>Done ✅</p><p>3 jobs closed on space:madez, 1 handoff ready.</p><p>Approve next step?</p></div>
              </div>
              <div id="floo-intg">
                <div class="ints">
                  <div class="int"><span class="ic" style="background:#fff"><picture><source srcset="/home-assets/agents/claude.webp" type="image/webp"><img src="/home-assets/agents/claude.png" alt="Claude" width="22" height="22"></picture></span><div><b>Claude Code</b><small>MCP &amp; CLI</small></div></div>
                  <div class="int"><span class="ic" style="background:#fff"><img src="/home-assets/agents/chatgpt.svg" alt="ChatGPT" width="22" height="22"></span><div><b>ChatGPT</b><small>Web setup</small></div></div>
                  <div class="int"><span class="ic" style="background:#fff"><img src="/home-assets/agents/cursor.svg" alt="Cursor" width="22" height="22"></span><div><b>Cursor</b><small>MCP</small></div></div>
                  <div class="int"><span class="ic" style="background:#fff"><img src="/home-assets/agents/codex.svg" alt="Codex" width="22" height="22"></span><div><b>Codex</b><small>MCP &amp; CLI</small></div></div>
                  <div class="int"><span class="ic" style="background:#fff"><picture><source srcset="/home-assets/agents/gemini.webp" type="image/webp"><img src="/home-assets/agents/gemini.png" alt="Gemini" width="22" height="22"></picture></span><div><b>Gemini</b><small>MCP</small></div></div>
                  <div class="int"><span class="ic" style="background:#fff"><img src="/home-assets/agents/opencode.svg" alt="OpenCode" width="22" height="22"></span><div><b>OpenCode</b><small>Shared space</small></div></div>
                </div>
                <div class="wire" id="floo-wire"></div>
                <div class="ai" id="floo-ai"><div><span class="cl"><svg class="i"><use href="#floo-claude"/></svg></span><span><svg class="i"><use href="#floo-openai"/></svg></span><span><svg class="i"><use href="#floo-gemini"/></svg></span></div></div>
              </div>
              <div class="rockfg" id="floo-rockfg"></div>
            </div>
          </div>
        </div>
      </section>`;
}
