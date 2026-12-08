// analytics-model.js: pure aggregation helpers for vanilla LogMem dashboard cards.

export const DEFAULT_PULSE_ORDER = ['gauge', 'activity', 'breakdown'];

export function normalizePulseOrder(saved, defaults = DEFAULT_PULSE_ORDER) {
  if (!Array.isArray(saved)) return defaults.slice();
  const known = new Set(defaults);
  const kept = [];
  for (const k of saved) {
    if (known.has(k) && !kept.includes(k)) kept.push(k);
  }
  for (const k of defaults) {
    if (!kept.includes(k)) kept.push(k);
  }
  return kept;
}

export function reorderKeys(order, fromKey, toKey) {
  const list = normalizePulseOrder(order);
  const from = list.indexOf(fromKey);
  const to = list.indexOf(toKey);
  if (from < 0 || to < 0 || from === to) return list;
  const next = list.slice();
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

function dayKey(ts) {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function bucketRecentDays(recent = [], now = Date.now(), daysCount = 7) {
  const n = Math.max(1, Math.min(14, Number(daysCount) || 7));
  const base = new Date(now);
  base.setHours(12, 0, 0, 0);
  const fmtShort = new Intl.DateTimeFormat('en-US', { weekday: 'narrow' });
  const fmtFull = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  const days = [];
  const byKey = new Map();

  for (let i = n - 1; i >= 0; i -= 1) {
    const d = new Date(base);
    d.setDate(base.getDate() - i);
    const key = dayKey(d.getTime());
    const row = {
      key,
      short: fmtShort.format(d),
      label: fmtFull.format(d),
      count: 0,
      planned: true,
    };
    days.push(row);
    byKey.set(key, row);
  }

  let total = 0;
  for (const entry of Array.isArray(recent) ? recent : []) {
    const ts = Number(entry?.ts);
    if (!Number.isFinite(ts) || ts <= 0) continue;
    const row = byKey.get(dayKey(ts));
    if (!row) continue;
    row.count += 1;
    row.planned = false;
    total += 1;
  }

  const max = Math.max(1, ...days.map((d) => d.count));
  return { days, max, total };
}

export function surfaceAndKindBreakdown(agents = [], recent = []) {
  const kindCounts = new Map();
  for (const e of Array.isArray(recent) ? recent : []) {
    const raw = String(e?.group || e?.kind || 'system').toLowerCase();
    const label =
      raw === 'work' || raw === 'progress' || raw === 'assigned'
        ? 'Work'
        : raw === 'handoff' || raw === 'accepted'
          ? 'Handoffs'
          : raw === 'decision' || raw === 'approval' || raw === 'decided'
            ? 'Decisions'
            : 'System';
    kindCounts.set(label, (kindCounts.get(label) || 0) + 1);
  }

  const surfaceCounts = new Map();
  for (const a of Array.isArray(agents) ? agents : []) {
    const surface = String(a?.shift?.surface || a?.surface || '').trim();
    if (!surface) continue;
    surfaceCounts.set(surface, (surfaceCounts.get(surface) || 0) + 1);
  }

  const kinds = [...kindCounts.entries()]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count);
  const surfaces = [...surfaceCounts.entries()]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count);

  const kindTotal = kinds.reduce((s, k) => s + k.count, 0);
  const surfaceTotal = surfaces.reduce((s, k) => s + k.count, 0);
  return { kinds, kindTotal, surfaces, surfaceTotal };
}

export function stageBreakdown({ jobs = [], counts = null, agents = [], plans = [] } = {}) {
  if (counts && typeof counts === 'object' && Number.isFinite(Number(counts.all))) {
    const list = Array.isArray(jobs) ? jobs : [];
    const done = list.filter((j) => j.stage === 'done').length;
    const active = list.filter((j) => j.stage === 'active').length;
    const blocked = list.filter((j) => j.stage === 'blocked').length;
    const open = list.filter((j) => j.stage === 'open').length;
    const total = done + active + blocked + open;
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;
    return {
      mode: 'jobs',
      total,
      done,
      active,
      blocked,
      open,
      pct,
    };
  }

  const planList = Array.isArray(plans) ? plans : [];
  if (planList.length > 0) {
    let totalJobs = 0;
    let doneJobs = 0;
    let blockedJobs = 0;
    for (const p of planList) {
      totalJobs += Number(p?.jobs_total ?? p?.total ?? 0) || 0;
      doneJobs += Number(p?.jobs_done ?? p?.done ?? 0) || 0;
      blockedJobs += Number(p?.jobs_blocked ?? p?.blocked ?? 0) || 0;
    }
    if (totalJobs > 0) {
      const openOrActive = Math.max(0, totalJobs - doneJobs - blockedJobs);
      return {
        mode: 'plans',
        total: totalJobs,
        done: doneJobs,
        active: openOrActive,
        blocked: blockedJobs,
        open: 0,
        pct: Math.round((doneJobs / totalJobs) * 100),
      };
    }
  }

  const agentList = Array.isArray(agents) ? agents : [];
  const working = agentList.filter((a) => a?.seen?.state === 'active' || a?.p === 'active').length;
  const idle = agentList.filter((a) => a?.seen?.state === 'idle' || a?.p === 'idle').length;
  const blocked = (Array.isArray(jobs) ? jobs : []).length;
  const total = Math.max(agentList.length, working + idle);
  const pct = total > 0 ? Math.round((working / total) * 100) : 0;
  return {
    mode: 'agents',
    total,
    done: working,
    active: idle,
    blocked,
    open: Math.max(0, total - working - idle),
    pct,
  };
}
