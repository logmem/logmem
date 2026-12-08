// analytics-cards.js: tokenized Fernly/Insights-inspired analytics & reorderable bento cards for vanilla LogMem.
import { html, svg, nothing } from '/vendor/lit-html-3.2.1/lit-html.js';
import {
  DEFAULT_PULSE_ORDER,
  normalizePulseOrder,
  reorderKeys,
  bucketRecentDays,
  surfaceAndKindBreakdown,
  stageBreakdown,
} from './analytics-model.js';

const uiState = new Map();

function getState(space) {
  const key = space || 'default';
  if (!uiState.has(key)) {
    let order = DEFAULT_PULSE_ORDER.slice();
    try {
      const raw = localStorage.getItem('lm-pulse-order:' + key);
      if (raw) order = normalizePulseOrder(JSON.parse(raw));
    } catch {
      /* storage optional */
    }
    uiState.set(key, {
      order,
      selectedGrip: null,
      selectedDay: 6,
      breakdownMode: 'kinds',
      announcement: '',
      selectedAuditIdx: -1,
    });
  }
  return uiState.get(key);
}

function saveOrder(space, order) {
  try {
    const key = 'lm-pulse-order:' + (space || 'default');
    const isDefault = order.every((k, i) => k === DEFAULT_PULSE_ORDER[i]);
    if (isDefault) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(order));
  } catch {
    /* storage optional */
  }
}

function gripIcon() {
  return svg`<svg aria-hidden="true" viewBox="0 0 18 12" width="15" height="10" fill="currentColor">
    <circle cx="3" cy="3" r="1.4"/><circle cx="9" cy="3" r="1.4"/><circle cx="15" cy="3" r="1.4"/>
    <circle cx="3" cy="9" r="1.4"/><circle cx="9" cy="9" r="1.4"/><circle cx="15" cy="9" r="1.4"/>
  </svg>`;
}

function renderGaugeCard({ summary, space, st, onGrip, onGripKey }) {
  const total = Math.max(1, summary.total);
  const doneLen = summary.total ? (summary.done / total) * 100 : 0;
  const activeLen = summary.total ? (summary.active / total) * 100 : 0;
  const blockedLen = summary.total ? (summary.blocked / total) * 100 : 0;
  const D = 'M28 118a88 88 0 0 1 176 0';
  const pid = 'lm-pulse-hatch-' + String(space || 'd').replace(/[^a-zA-Z0-9_-]/g, '');
  const label = summary.mode === 'agents' ? 'Agents Active' : summary.mode === 'plans' ? 'Plan Completion' : 'Work Shipped';

  return html`<article class="lm-pulse-card" data-pulse-card="gauge" data-selected=${String(st.selectedGrip === 'gauge')}>
    <div class="lm-pulse-head">
      <div>
        <h3 class="lm-pulse-title">${label}</h3>
        <p class="lm-pulse-sub">${summary.total} tracked across current space</p>
      </div>
      <button
        type="button"
        class="lm-pulse-grip"
        data-bento-grip="gauge"
        aria-pressed=${String(st.selectedGrip === 'gauge')}
        aria-label="Reorder ${label} card"
        title="Click two grips to swap, or use arrow keys"
        @click=${() => onGrip('gauge', label)}
        @keydown=${(e) => onGripKey(e, 'gauge', label)}
      >${gripIcon()}</button>
    </div>
    <div class="lm-pulse-gauge">
      ${svg`<svg viewBox="0 0 232 134" aria-hidden="true">
        <defs>
          <pattern id=${pid} patternUnits="userSpaceOnUse" width="7" height="7">
            <rect width="7" height="7" class="lm-pulse-hatch-bg"/>
            <path d="M-2 2l4-4M0 7l7-7M5 9l4-4" class="lm-pulse-hatch-line"/>
          </pattern>
        </defs>
        <path d=${D} pathLength="100" fill="none" stroke-width="28" stroke-linecap="round" class="lm-pulse-track"/>
        ${doneLen > 0.5 ? svg`<path d=${D} pathLength="100" fill="none" stroke-width="28" stroke-linecap="round" class="lm-pulse-seg-done" stroke-dasharray="${doneLen.toFixed(2)} 100" stroke-dashoffset="0"/>` : nothing}
        ${activeLen > 0.5 ? svg`<path d=${D} pathLength="100" fill="none" stroke-width="28" stroke-linecap="round" class="lm-pulse-seg-active" stroke-dasharray="${activeLen.toFixed(2)} 100" stroke-dashoffset="${(-doneLen).toFixed(2)}"/>` : nothing}
        ${blockedLen > 0.5 ? svg`<path d=${D} pathLength="100" fill="none" stroke-width="28" stroke-linecap="round" stroke="url(#${pid})" stroke-dasharray="${blockedLen.toFixed(2)} 100" stroke-dashoffset="${(-(doneLen + activeLen)).toFixed(2)}"/>` : nothing}
      </svg>`}
      <div class="lm-pulse-gauge-val">
        <strong>${summary.pct}%</strong>
        <span>${summary.mode === 'agents' ? `${summary.done} active now` : `${summary.done} done`}</span>
      </div>
    </div>
    <ul class="lm-pulse-legend">
      <li><i class="dot-done"></i>${summary.mode === 'agents' ? 'Active' : 'Done'} <b>${summary.done}</b></li>
      <li><i class="dot-active"></i>${summary.mode === 'agents' ? 'Idle' : 'In progress'} <b>${summary.active}</b></li>
      <li><i class="dot-blocked"></i>${summary.mode === 'agents' ? 'Waiting' : 'Blocked'} <b>${summary.blocked}</b></li>
    </ul>
  </article>`;
}

function renderActivityCard({ recent, st, redraw, onGrip, onGripKey }) {
  const { days, max, total } = bucketRecentDays(recent, Date.now(), 7);
  const idx = Math.max(0, Math.min(days.length - 1, st.selectedDay ?? days.length - 1));
  const picked = days[idx];

  const selectDay = (i) => {
    st.selectedDay = i;
    redraw();
  };

  return html`<article class="lm-pulse-card" data-pulse-card="activity" data-selected=${String(st.selectedGrip === 'activity')}>
    <div class="lm-pulse-head">
      <div>
        <h3 class="lm-pulse-title">7-Day Log Activity</h3>
        <p class="lm-pulse-sub">${total} recorded ${total === 1 ? 'entry' : 'entries'} in loaded window</p>
      </div>
      <button
        type="button"
        class="lm-pulse-grip"
        data-bento-grip="activity"
        aria-pressed=${String(st.selectedGrip === 'activity')}
        aria-label="Reorder 7-Day Log Activity card"
        title="Click two grips to swap, or use arrow keys"
        @click=${() => onGrip('activity', '7-Day Log Activity')}
        @keydown=${(e) => onGripKey(e, 'activity', '7-Day Log Activity')}
      >${gripIcon()}</button>
    </div>
    <div class="lm-pulse-tip" aria-live="polite">
      <span>${picked.label}</span>
      <strong>${picked.count} ${picked.count === 1 ? 'entry' : 'entries'}</strong>
    </div>
    <ol class="lm-pulse-bars" role="group" aria-label="Entries by day over last 7 days">
      ${days.map((d, i) => {
        const hPct = d.count === 0 ? 18 : Math.max(20, Math.round((d.count / max) * 100));
        const active = i === idx;
        return html`<li>
          <button
            type="button"
            class="lm-pulse-bar-btn"
            aria-pressed=${String(active)}
            aria-label="${d.label}: ${d.count} entries"
            @pointerenter=${() => selectDay(i)}
            @focus=${() => selectDay(i)}
            @click=${() => selectDay(i)}
          >
            <span class="lm-pulse-bar-track">
              <span
                class="lm-pulse-bar-fill"
                data-empty=${String(d.count === 0)}
                data-peak=${String(d.count === max && d.count > 0)}
                style=${`height:${hPct}%`}
              ></span>
            </span>
            <span class="lm-pulse-bar-day" aria-hidden="true">${d.short}</span>
          </button>
        </li>`;
      })}
    </ol>
  </article>`;
}

function renderBreakdownCard({ agents, recent, st, redraw, onGrip, onGripKey }) {
  const { kinds, kindTotal, surfaces, surfaceTotal } = surfaceAndKindBreakdown(agents, recent);
  const mode = st.breakdownMode === 'surfaces' && surfaces.length ? 'surfaces' : 'kinds';
  const rows = mode === 'surfaces' ? surfaces : kinds;
  const total = Math.max(1, mode === 'surfaces' ? surfaceTotal : kindTotal);
  const maxVal = Math.max(1, ...rows.map((r) => r.count));

  return html`<article class="lm-pulse-card" data-pulse-card="breakdown" data-selected=${String(st.selectedGrip === 'breakdown')}>
    <div class="lm-pulse-head">
      <div>
        <h3 class="lm-pulse-title">${mode === 'surfaces' ? 'Client Surfaces' : 'Event Mix'}</h3>
        <p class="lm-pulse-sub">${mode === 'surfaces' ? `${surfaceTotal} connected shifts` : `${kindTotal} recent events`}</p>
      </div>
      <div class="lm-pulse-actions">
        ${surfaces.length ? html`<div class="lm-pulse-seg" role="group" aria-label="Breakdown mode">
          <button type="button" aria-pressed=${String(mode === 'kinds')} @click=${() => { st.breakdownMode = 'kinds'; redraw(); }}>Events</button>
          <button type="button" aria-pressed=${String(mode === 'surfaces')} @click=${() => { st.breakdownMode = 'surfaces'; redraw(); }}>Clients</button>
        </div>` : nothing}
        <button
          type="button"
          class="lm-pulse-grip"
          data-bento-grip="breakdown"
          aria-pressed=${String(st.selectedGrip === 'breakdown')}
          aria-label="Reorder breakdown card"
          title="Click two grips to swap, or use arrow keys"
          @click=${() => onGrip('breakdown', 'Breakdown')}
          @keydown=${(e) => onGripKey(e, 'breakdown', 'Breakdown')}
        >${gripIcon()}</button>
      </div>
    </div>
    ${rows.length ? html`<ul class="lm-pulse-ranked">
      ${rows.slice(0, 5).map((r, i) => {
        const w = Math.max(8, Math.round((r.count / maxVal) * 100));
        const pct = Math.round((r.count / total) * 100);
        return html`<li>
          <div class="lm-pulse-rank-top">
            <span class="lm-pulse-rank-name">${r.label}</span>
            <span class="lm-pulse-rank-val">${r.count} · ${pct}%</span>
          </div>
          <div class="lm-pulse-rank-track" aria-hidden="true">
            <span class="lm-pulse-rank-fill" data-tone=${String(i % 4)} style=${`width:${w}%`}></span>
          </div>
        </li>`;
      })}
    </ul>` : html`<p class="lmx-meta" style="margin:auto 0">No activity recorded in this window yet.</p>`}
  </article>`;
}

/** Interactive Brief Pulse Deck: semicircular gauge + 7-day bars + surface/event breakdown with click/keyboard reordering. */
export function workspacePulseDeck({ jobs = [], recent = [], agents = [], plans = [], space = '', redraw }) {
  const st = getState(space);
  const summary = stageBreakdown({ jobs, agents, plans });
  const isCustom = st.order.some((k, i) => k !== DEFAULT_PULSE_ORDER[i]);

  const move = (nextOrder, note) => {
    st.order = nextOrder;
    st.selectedGrip = null;
    st.announcement = note;
    saveOrder(space, nextOrder);
    redraw();
  };

  const onGrip = (cardKey, cardLabel) => {
    if (!st.selectedGrip) {
      st.selectedGrip = cardKey;
      st.announcement = `${cardLabel} selected. Click another grip or press left/right arrows to reorder.`;
      redraw();
      return;
    }
    if (st.selectedGrip === cardKey) {
      st.selectedGrip = null;
      st.announcement = `${cardLabel} stayed in place.`;
      redraw();
      return;
    }
    const next = reorderKeys(st.order, st.selectedGrip, cardKey);
    move(next, `${st.selectedGrip} moved.`);
  };

  const onGripKey = (e, cardKey, cardLabel) => {
    if (e.key === 'Escape' && st.selectedGrip) {
      e.preventDefault();
      st.selectedGrip = null;
      st.announcement = 'Reorder cancelled.';
      redraw();
      return;
    }
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const cur = st.order.indexOf(cardKey);
    const step = e.key === 'ArrowLeft' ? -1 : 1;
    const nextIdx = Math.max(0, Math.min(st.order.length - 1, cur + step));
    if (nextIdx === cur) return;
    const next = reorderKeys(st.order, cardKey, st.order[nextIdx]);
    move(next, `${cardLabel} moved to slot ${nextIdx + 1} of ${st.order.length}.`);
  };

  const cards = {
    gauge: () => renderGaugeCard({ summary, space, st, onGrip, onGripKey }),
    activity: () => renderActivityCard({ recent, st, redraw, onGrip, onGripKey }),
    breakdown: () => renderBreakdownCard({ agents, recent, st, redraw, onGrip, onGripKey }),
  };

  return html`<section class="lm-pulse-deck" aria-label="Workspace telemetry">
    <div class="lm-pulse-deck-bar">
      <span class="lm-eyebrow">Live Workspace Pulse</span>
      ${isCustom ? html`<button type="button" class="lm-pulse-reset" @click=${() => move(DEFAULT_PULSE_ORDER.slice(), 'Original pulse layout restored.')}>Reset layout</button>` : nothing}
    </div>
    <div class="lm-bento-board">
      ${st.order.map((k) => cards[k]?.() || nothing)}
    </div>
    <span class="lmx-chat-sr" role="status" aria-live="polite">${st.announcement}</span>
  </section>`;
}

/** Segmented progress & stage distribution bar above Work filters. */
export function workVelocityStrip({ list = [], counts = null }) {
  const s = stageBreakdown({ jobs: list, counts: counts || { all: list.length } });
  if (!s.total) return nothing;
  const pct = (n) => Math.max(0, (n / s.total) * 100).toFixed(1) + '%';
  return html`<section class="lm-velocity" aria-label="Work stage distribution">
    <div class="lm-velocity-head">
      <span class="lm-velocity-title"><strong>${s.pct}% shipped</strong> · ${s.total} tracked ${s.total === 1 ? 'job' : 'jobs'}</span>
      <div class="lm-velocity-pills">
        <span data-st="open"><i aria-hidden="true"></i>Open ${s.open}</span>
        <span data-st="active"><i aria-hidden="true"></i>Active ${s.active}</span>
        <span data-st="blocked"><i aria-hidden="true"></i>Blocked ${s.blocked}</span>
        <span data-st="done"><i aria-hidden="true"></i>Done ${s.done}</span>
      </div>
    </div>
    <div class="lm-velocity-bar" aria-hidden="true">
      ${s.done ? html`<span class="seg-done" style=${`width:${pct(s.done)}`}></span>` : nothing}
      ${s.active ? html`<span class="seg-active" style=${`width:${pct(s.active)}`}></span>` : nothing}
      ${s.blocked ? html`<span class="seg-blocked" style=${`width:${pct(s.blocked)}`}></span>` : nothing}
      ${s.open ? html`<span class="seg-open" style=${`width:${pct(s.open)}`}></span>` : nothing}
    </div>
  </section>`;
}

/** Interactive SVG entry-volume & pass/fail chart for Health -> 7-Day Gate & Audit. */
export function healthAuditChart({ days = [] }) {
  const recent = (Array.isArray(days) ? days : []).slice(-14);
  if (!recent.length) return nothing;
  const maxEntries = Math.max(1, ...recent.map((d) => Number(d?.entries) || 0));
  const totalEntries = recent.reduce((acc, d) => acc + (Number(d?.entries) || 0), 0);
  const passing = recent.filter((d) => d?.pass === true).length;

  return html`<section class="lm-audit-chart" aria-label="Audit daily volume chart">
    <div class="lm-audit-chart-head">
      <div>
        <h3>Audit entries &amp; gate history (${recent.length}d)</h3>
        <p class="lmx-meta">${passing}/${recent.length} days passed · ${totalEntries} audited entries</p>
      </div>
      <div class="lm-audit-chart-legend" aria-hidden="true">
        <span><i class="pass"></i>Pass</span>
        <span><i class="fail"></i>Fail / paused</span>
      </div>
    </div>
    <ol class="lm-audit-bars">
      ${recent.map((d) => {
        const count = Number(d?.entries) || 0;
        const hPct = count === 0 ? 14 : Math.max(18, Math.round((count / maxEntries) * 100));
        const status = d?.paused ? 'paused' : d?.pass === true ? 'pass' : 'fail';
        const shortDate = String(d?.date || '').slice(5);
        return html`<li title="${d?.date || ''}: ${count} entries (${status})">
          <div class="lm-audit-col">
            <span class="lm-audit-count">${count}</span>
            <div class="lm-audit-track">
              <span class="lm-audit-fill" data-status=${status} style=${`height:${hPct}%`}></span>
            </div>
            <span class="lm-audit-date">${shortDate}</span>
          </div>
        </li>`;
      })}
    </ol>
  </section>`;
}
