'use client';

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import type {
  CSSProperties,
  FocusEvent,
  KeyboardEvent,
  PointerEvent,
  ReactNode,
} from 'react';

const DAY_MS = 86_400_000;
const localToday = new Date();
const REPORT_YEAR = localToday.getFullYear();
const TODAY = Date.UTC(REPORT_YEAR, localToday.getMonth(), localToday.getDate());
const TODAY_ISO = new Date(TODAY).toISOString().slice(0, 10);

function monthsBefore(timestamp: number, months: number): number {
  const date = new Date(timestamp);
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() - months;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return Date.UTC(year, month, Math.min(date.getUTCDate(), lastDay));
}

const EPOCH = monthsBefore(TODAY, 24) - 28 * DAY_MS;
const indexOfDate = (timestamp: number): number => (timestamp - EPOCH) / DAY_MS;
const dayIndex = (y: number, m: number, d: number): number => indexOfDate(Date.UTC(y, m - 1, d));
const trailingStart = (months: number): number => indexOfDate(monthsBefore(TODAY, months)) + 1;

const FIRST_DAY = trailingStart(12);
const LAST_DAY = indexOfDate(TODAY);
const TOTAL_DAYS = LAST_DAY + 1;
const YEAR_DAYS = LAST_DAY - FIRST_DAY + 1;

interface DayInfo {
  y: number;
  m: number;
  d: number;
  dow: number;
}

const DAYS: DayInfo[] = Array.from({ length: TOTAL_DAYS }, (_, i) => {
  const t = new Date(EPOCH + i * DAY_MS);
  return {
    y: t.getUTCFullYear(),
    m: t.getUTCMonth() + 1,
    d: t.getUTCDate(),
    dow: t.getUTCDay(),
  };
});

const YEARS = [...new Set(DAYS.map(({ y }) => y))];
const TWIN = Int32Array.from(DAYS, (_, i) => indexOfDate(monthsBefore(EPOCH + i * DAY_MS, 12)));

interface Milestone {
  day: number;
  name: string;
  rank: number;
}

function milestonesOf(y: number): Milestone[] {
  const list: [number, string, number][] = [
    [dayIndex(y, 1, 15), 'Q1 Sync', 1],
    [dayIndex(y, 3, 1), 'Spring Audit', 2],
    [dayIndex(y, 4, 20), 'Fleet v2', 1],
    [dayIndex(y, 6, 15), 'Midyear Review', 1],
    [dayIndex(y, 8, 10), 'SDK Release', 2],
    [dayIndex(y, 9, 29), 'Annual Rollup', 0],
    [dayIndex(y, 11, 11), 'Audit Freeze', 2],
    [dayIndex(y, 12, 20), 'Year Close', 1],
  ];
  return list.map(([day, name, rank]) => ({ day, name, rank }));
}

const MILESTONE_BY_DAY: Map<number, Milestone> = new Map(
  YEARS.flatMap(milestonesOf)
    .filter((f) => f.day >= 0 && f.day < TOTAL_DAYS)
    .map((f) => [f.day, f])
);

const MONTHS_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
] as const;

const MONTHS_LONG = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
] as const;

const DAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

const fmtNum = new Intl.NumberFormat('en-US');
const fmtDec1 = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
const fmtInt = (n: number): string => fmtNum.format(Math.round(n));

const formatDateShort = (i: number): string => {
  const { m, d } = DAYS[i];
  return `${MONTHS_SHORT[m - 1]} ${d}`;
};

const formatDateFull = (i: number): string => {
  const { y, m, d } = DAYS[i];
  return `${MONTHS_SHORT[m - 1]} ${d}, ${y}`;
};

const formatSpan = (a: number, b: number): string => {
  const A = DAYS[a];
  const B = DAYS[b];
  if (A.y === B.y) {
    return `${MONTHS_SHORT[A.m - 1]} ${A.d} – ${MONTHS_SHORT[B.m - 1]} ${B.d}, ${B.y}`;
  }
  return `${MONTHS_SHORT[A.m - 1]} ${A.d}, ${A.y} – ${MONTHS_SHORT[B.m - 1]} ${B.d}, ${B.y}`;
};

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

const monthOfDay = (i: number): number => DAYS[i].m - 1;

function monthBounds(year: number, monthIndex: number): [number, number] {
  const m = monthIndex + 1;
  const start = clamp(dayIndex(year, m, 1), FIRST_DAY, LAST_DAY);
  const lastDay = new Date(Date.UTC(year, m, 0)).getUTCDate();
  const end = clamp(dayIndex(year, m, lastDay), FIRST_DAY, LAST_DAY);
  return [start, end];
}

function lastWindowBounds(days: number): [number, number] {
  return [Math.max(FIRST_DAY, LAST_DAY - (days - 1)), LAST_DAY];
}

function quarterBounds(q: number): [number, number] {
  const end = LAST_DAY;
  const start = clamp(trailingStart(12 - q * 3), FIRST_DAY, LAST_DAY);
  return [start, Math.min(end, clamp(trailingStart(12 - (q + 1) * 3) - 1, FIRST_DAY, LAST_DAY))];
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return reduced;
}

const SEASONAL_CURVE = [0.78, 0.85, 0.94, 1.04, 1.12, 1.18, 1.24, 1.15, 1.08, 0.96, 0.88, 0.84];

function buildDailyFleetSeries(): {
  handoffs: Float32Array;
  jobsCompleted: Float32Array;
  tokenUnits: Float32Array;
  eventsLogged: Float32Array;
} {
  const handoffs = new Float32Array(TOTAL_DAYS);
  const jobsCompleted = new Float32Array(TOTAL_DAYS);
  const tokenUnits = new Float32Array(TOTAL_DAYS);
  const eventsLogged = new Float32Array(TOTAL_DAYS);

  for (let i = 0; i < TOTAL_DAYS; i++) {
    const { m, d, dow } = DAYS[i];
    const season = SEASONAL_CURVE[m - 1];
    const weekdayBoost = dow === 0 || dow === 6 ? 0.72 : 1.08;
    const wave = Math.sin(i * 0.27) * 0.14 + Math.cos(i * 0.11) * 0.09;
    const spike = d % 14 === 0 ? 1.22 : 1;

    const h = Math.max(6, Math.round(28 * season * weekdayBoost * (1 + wave) * spike));
    const j = Math.max(3, Math.round(h * (0.62 + 0.08 * Math.sin(i * 0.19))));
    const t = Math.max(12, Math.round(h * 4.4 + j * 3.1));
    const ev = Math.max(20, Math.round(h * 7.2 + j * 4.5));

    handoffs[i] = h;
    jobsCompleted[i] = j;
    tokenUnits[i] = t;
    eventsLogged[i] = ev;
  }

  return { handoffs, jobsCompleted, tokenUnits, eventsLogged };
}

const DAILY = buildDailyFleetSeries();

const AGENT_NAMES = [
  'Antigravity',
  'Claude Code',
  'Codex',
  'Polar',
  'Cursor',
  'Devin',
  'Replit Agent',
  'Windsurf',
  'Cline',
  'Aider',
  'Gemini CLI',
  'OpenCode',
] as const;

const WORKSPACE_NAMES = [
  'workspace-main',
  'logmem-core',
  'growth-audit',
  'infra-sync',
  'sdk-ts',
  'web-app',
  'docs-portal',
  'billing-ops',
  'qa-runner',
  'edge-proxy',
  'mcp-bridge',
  'redis-store',
] as const;

type AgentMetricRow = {
  id: number;
  name: string;
  space: string;
  role: string;
  quotaUsed: number;
  quotaLimit: number;
  handoffs: number;
  jobsDone: number;
  blockers: number;
  latencyMs: number;
  status: 'Active' | 'Idle' | 'Blocked';
};

const FLEET_ROWS: AgentMetricRow[] = AGENT_NAMES.map((name, idx) => {
  const quotaLimit = 1000 + (idx % 4) * 250;
  const quotaUsed = Math.round(quotaLimit * (0.42 + ((idx * 17) % 52) / 100));
  const handoffs = 18 + ((idx * 11) % 34);
  const jobsDone = 9 + ((idx * 7) % 19);
  const blockers = idx % 5 === 0 ? 2 : idx % 3 === 0 ? 1 : 0;
  const latencyMs = 240 + ((idx * 43) % 310);
  const status: AgentMetricRow['status'] =
    blockers > 1 ? 'Blocked' : idx % 4 === 3 ? 'Idle' : 'Active';

  return {
    id: idx + 1,
    name,
    space: WORKSPACE_NAMES[idx % WORKSPACE_NAMES.length],
    role: idx < 4 ? 'Core Fleet' : idx < 8 ? 'Execution' : 'Specialist',
    quotaUsed,
    quotaLimit,
    handoffs,
    jobsDone,
    blockers,
    latencyMs,
    status,
  };
});

type KpiId = 'handoffs' | 'jobs' | 'tokens' | 'events';

interface KpiDef {
  id: KpiId;
  label: string;
  unit: string;
  series: Float32Array;
  color: string;
  format: (v: number) => string;
  formatDelta: (pct: number) => string;
}

const KPIS: KpiDef[] = [
  {
    id: 'handoffs',
    label: 'Handoffs Routed',
    unit: 'handoffs',
    series: DAILY.handoffs,
    color: 'var(--srf-accent)',
    format: fmtInt,
    formatDelta: (p) => `${p >= 0 ? '+' : ''}${fmtDec1.format(p)}% vs prior yr`,
  },
  {
    id: 'jobs',
    label: 'Jobs Completed',
    unit: 'jobs',
    series: DAILY.jobsCompleted,
    color: 'var(--srf-sage)',
    format: fmtInt,
    formatDelta: (p) => `${p >= 0 ? '+' : ''}${fmtDec1.format(p)}% vs prior yr`,
  },
  {
    id: 'tokens',
    label: 'Token Units (k)',
    unit: 'k tokens',
    series: DAILY.tokenUnits,
    color: 'var(--srf-straw)',
    format: fmtInt,
    formatDelta: (p) => `${p >= 0 ? '+' : ''}${fmtDec1.format(p)}% vs prior yr`,
  },
  {
    id: 'events',
    label: 'LogMem Events',
    unit: 'events',
    series: DAILY.eventsLogged,
    color: 'var(--srf-clay)',
    format: fmtInt,
    formatDelta: (p) => `${p >= 0 ? '+' : ''}${fmtDec1.format(p)}% vs prior yr`,
  },
];

function sumSeries(series: Float32Array, a: number, b: number): number {
  let s = 0;
  for (let i = a; i <= b; i++) s += series[i];
  return s;
}

function pctChange(curr: number, prev: number): number {
  if (prev <= 0) return 0;
  return ((curr - prev) / prev) * 100;
}

function YearRibbon({
  range,
  onChange,
  activeSeries,
}: {
  range: [number, number];
  onChange: (r: [number, number]) => void;
  activeSeries: Float32Array;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState<'left' | 'right' | 'move' | null>(null);
  const dragOrigin = useRef<{ x: number; startA: number; startB: number }>({
    x: 0,
    startA: range[0],
    startB: range[1],
  });

  const [a, b] = range;
  const leftPct = ((a - FIRST_DAY) / (YEAR_DAYS - 1)) * 100;
  const rightPct = ((b - FIRST_DAY) / (YEAR_DAYS - 1)) * 100;

  const spark = useMemo(() => {
    const pts: string[] = [];
    let max = 1;
    for (let i = FIRST_DAY; i <= LAST_DAY; i++) {
      if (activeSeries[i] > max) max = activeSeries[i];
    }
    const step = Math.max(1, Math.floor(YEAR_DAYS / 90));
    for (let i = FIRST_DAY; i <= LAST_DAY; i += step) {
      const x = ((i - FIRST_DAY) / (YEAR_DAYS - 1)) * 1000;
      const y = 34 - (activeSeries[i] / max) * 28;
      pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
    }
    return pts.join(' ');
  }, [activeSeries]);

  const monthTicks = useMemo(() => {
    const ticks: { label: string; pct: number; month: number; year: number }[] = [];
    for (let i = FIRST_DAY; i <= LAST_DAY; i++) {
      if (DAYS[i].d === 1) {
        ticks.push({
          label: MONTHS_SHORT[DAYS[i].m - 1],
          pct: ((i - FIRST_DAY) / (YEAR_DAYS - 1)) * 100,
          month: DAYS[i].m - 1,
          year: DAYS[i].y,
        });
      }
    }
    return ticks;
  }, []);

  const beginDrag = (mode: 'left' | 'right' | 'move', e: PointerEvent<HTMLElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragOrigin.current = { x: e.clientX, startA: a, startB: b };
    setDragging(mode);
  };

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragging || !trackRef.current) return;
    const rect = trackRef.current.getBoundingClientRect();
    const dx = e.clientX - dragOrigin.current.x;
    const dDays = Math.round((dx / Math.max(1, rect.width)) * (YEAR_DAYS - 1));
    const { startA, startB } = dragOrigin.current;

    if (dragging === 'left') {
      onChange([clamp(startA + dDays, FIRST_DAY, startB - 6), startB]);
    } else if (dragging === 'right') {
      onChange([startA, clamp(startB + dDays, startA + 6, LAST_DAY)]);
    } else {
      const span = startB - startA;
      const nextA = clamp(startA + dDays, FIRST_DAY, LAST_DAY - span);
      onChange([nextA, nextA + span]);
    }
  };

  const endDrag = () => setDragging(null);

  const onKeyHandle = (side: 'left' | 'right', e: KeyboardEvent<HTMLButtonElement>) => {
    const delta = e.shiftKey ? 14 : 1;
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      if (side === 'left') onChange([clamp(a - delta, FIRST_DAY, b - 6), b]);
      else onChange([a, clamp(b - delta, a + 6, LAST_DAY)]);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      if (side === 'left') onChange([clamp(a + delta, FIRST_DAY, b - 6), b]);
      else onChange([a, clamp(b + delta, a + 6, LAST_DAY)]);
    }
  };

  return (
    <section className="srf-card srf-ribbon" aria-label="Date range scrubber">
      <div className="srf-ribbon-head">
        <div>
          <span className="srf-eyebrow">Trailing 12-Month Window</span>
          <h2 className="srf-h2">{formatSpan(a, b)}</h2>
        </div>
        <div className="srf-presets" role="group" aria-label="Range presets">
          <button type="button" className="srf-pill" onClick={() => onChange(lastWindowBounds(30))}>
            30d
          </button>
          <button type="button" className="srf-pill" onClick={() => onChange(lastWindowBounds(90))}>
            90d
          </button>
          <button type="button" className="srf-pill" onClick={() => onChange(quarterBounds(3))}>
            Q4
          </button>
          <button type="button" className="srf-pill" onClick={() => onChange([FIRST_DAY, LAST_DAY])}>
            Full Year
          </button>
        </div>
      </div>

      <div
        ref={trackRef}
        className="srf-track"
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        <svg viewBox="0 0 1000 36" preserveAspectRatio="none" className="srf-spark" aria-hidden="true">
          <polyline fill="none" stroke="var(--srf-ink-3)" strokeWidth="1.5" points={spark} />
        </svg>

        <div
          className="srf-window"
          style={{
            left: `${leftPct}%`,
            width: `${Math.max(2, rightPct - leftPct)}%`,
          }}
          onPointerDown={(e) => beginDrag('move', e)}
        >
          <button
            type="button"
            className="srf-handle srf-handle-l"
            aria-label="Adjust range start"
            onPointerDown={(e) => beginDrag('left', e)}
            onKeyDown={(e) => onKeyHandle('left', e)}
          />
          <button
            type="button"
            className="srf-handle srf-handle-r"
            aria-label="Adjust range end"
            onPointerDown={(e) => beginDrag('right', e)}
            onKeyDown={(e) => onKeyHandle('right', e)}
          />
        </div>
      </div>

      <div className="srf-months">
        {monthTicks.map((t) => (
          <button
            key={`${t.year}-${t.month}`}
            type="button"
            className="srf-month-btn"
            style={{ left: `${t.pct}%` }}
            onClick={() => onChange(monthBounds(t.year, t.month))}
          >
            {t.label}
          </button>
        ))}
      </div>
    </section>
  );
}

function TrendChart({
  range,
  kpi,
}: {
  range: [number, number];
  kpi: KpiDef;
}) {
  const [a, b] = range;
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const gradId = useId();
  const reducedMotion = usePrefersReducedMotion();

  const span = b - a + 1;

  const { ptsCurr, ptsPrev, areaPath, maxVal, milestones } = useMemo(() => {
    let max = 1;
    for (let i = a; i <= b; i++) {
      const c = kpi.series[i];
      const p = kpi.series[TWIN[i]] ?? 0;
      if (c > max) max = c;
      if (p > max) max = p;
    }
    max = max * 1.12;

    const toX = (idx: number) => ((idx - a) / Math.max(1, span - 1)) * 860 + 40;
    const toY = (v: number) => 190 - (v / max) * 160;

    const curr: string[] = [];
    const prev: string[] = [];
    for (let i = a; i <= b; i++) {
      const x = toX(i);
      curr.push(`${x.toFixed(1)},${toY(kpi.series[i]).toFixed(1)}`);
      prev.push(`${x.toFixed(1)},${toY(kpi.series[TWIN[i]] ?? 0).toFixed(1)}`);
    }

    const firstX = toX(a).toFixed(1);
    const lastX = toX(b).toFixed(1);
    const area = `M${firstX},190 L${curr.join(' L')} L${lastX},190 Z`;

    const ms: { x: number; name: string; day: number }[] = [];
    let lastMsX = -999;
    for (let i = a; i <= b; i++) {
      const m = MILESTONE_BY_DAY.get(i);
      if (m) {
        const mx = toX(i);
        if (mx >= 56 && mx <= 835 && mx - lastMsX >= 72) {
          ms.push({ x: mx, name: m.name, day: i });
          lastMsX = mx;
        }
      }
    }

    return { ptsCurr: curr.join(' '), ptsPrev: prev.join(' '), areaPath: area, maxVal: max, milestones: ms };
  }, [a, b, span, kpi]);

  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    if (!svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 920;
    const norm = clamp((relX - 40) / 860, 0, 1);
    setHoverIdx(Math.round(a + norm * (span - 1)));
  };

  const onFocus = (e: FocusEvent<SVGSVGElement>) => {
    if (e.currentTarget === e.target && hoverIdx === null) {
      setHoverIdx(b);
    }
  };

  const activeDay = hoverIdx !== null ? clamp(hoverIdx, a, b) : null;
  const activeX = activeDay !== null ? ((activeDay - a) / Math.max(1, span - 1)) * 860 + 40 : 0;
  const activeVal = activeDay !== null ? kpi.series[activeDay] : 0;
  const activePrev = activeDay !== null ? kpi.series[TWIN[activeDay]] ?? 0 : 0;

  return (
    <section className="srf-card srf-chart">
      <div className="srf-chart-head">
        <div>
          <span className="srf-eyebrow">Daily Trajectory vs Prior Year</span>
          <h3 className="srf-h3">{kpi.label}</h3>
        </div>
        {activeDay !== null ? (
          <div className="srf-readout">
            <span className="srf-readout-date">
              {DAYS_SHORT[DAYS[activeDay].dow]}, {formatDateFull(activeDay)}
            </span>
            <strong style={{ color: kpi.color }}>
              {kpi.format(activeVal)} {kpi.unit}
            </strong>
            <span className="srf-readout-prev">Prior yr: {kpi.format(activePrev)}</span>
          </div>
        ) : (
          <div className="srf-readout srf-muted">Hover chart to inspect daily metrics</div>
        )}
      </div>

      <svg
        ref={svgRef}
        viewBox="0 0 920 220"
        className="srf-svg"
        tabIndex={0}
        aria-label={`${kpi.label} daily chart`}
        onPointerMove={onMove}
        onPointerLeave={() => setHoverIdx(null)}
        onFocus={onFocus}
        onBlur={() => setHoverIdx(null)}
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={kpi.color} stopOpacity="0.24" />
            <stop offset="100%" stopColor={kpi.color} stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {[0.25, 0.5, 0.75, 1].map((frac) => {
          const y = 190 - frac * 160;
          return (
            <g key={frac}>
              <line x1="40" y1={y} x2="900" y2={y} stroke="var(--srf-rule)" strokeDasharray="3 4" />
              <text x="34" y={y + 3} textAnchor="end" fill="var(--srf-ink-3)" className="srf-axis-lbl">
                {fmtInt(maxVal * frac)}
              </text>
            </g>
          );
        })}

        {milestones.map((m) => (
          <g key={m.day}>
            <line x1={m.x} y1="24" x2={m.x} y2="190" stroke="var(--srf-rule-strong)" strokeDasharray="2 3" />
            <text x={m.x + 4} y="22" fill="var(--srf-ink-2)" className="srf-ms-lbl">
              {m.name}
            </text>
          </g>
        ))}

        <path d={areaPath} fill={`url(#${gradId})`} />
        <polyline
          fill="none"
          stroke="var(--srf-ink-3)"
          strokeWidth="1.5"
          strokeDasharray="4 4"
          points={ptsPrev}
        />
        <polyline
          fill="none"
          stroke={kpi.color}
          strokeWidth="2.4"
          strokeLinejoin="round"
          strokeLinecap="round"
          points={ptsCurr}
          style={reducedMotion ? undefined : { transition: 'stroke 180ms ease' }}
        />

        {activeDay !== null && (
          <g>
            <line x1={activeX} y1="24" x2={activeX} y2="190" stroke="var(--srf-ink-2)" strokeWidth="1" />
            <circle
              cx={activeX}
              cy={190 - (activeVal / maxVal) * 160}
              r="4.5"
              fill={kpi.color}
              stroke="var(--srf-card)"
              strokeWidth="2"
            />
          </g>
        )}

        <text x="40" y="210" fill="var(--srf-ink-3)" className="srf-axis-lbl">
          {formatDateShort(a)}
        </text>
        <text x="900" y="210" textAnchor="end" fill="var(--srf-ink-3)" className="srf-axis-lbl">
          {formatDateShort(b)}
        </text>
      </svg>
    </section>
  );
}

function QuotaDonut() {
  const totalLimit = FLEET_ROWS.reduce((acc, r) => acc + r.quotaLimit, 0);
  const totalUsed = FLEET_ROWS.reduce((acc, r) => acc + r.quotaUsed, 0);
  const pct = Math.round((totalUsed / Math.max(1, totalLimit)) * 100);

  const slices = [
    { label: 'Core Fleet', val: 42, color: 'var(--srf-accent)' },
    { label: 'Execution', val: 35, color: 'var(--srf-sage)' },
    { label: 'Specialist', val: 23, color: 'var(--srf-straw)' },
  ];

  const r = 46;
  const c = 2 * Math.PI * r;
  let offset = 0;

  return (
    <section className="srf-card">
      <span className="srf-eyebrow">Quota Allocation</span>
      <h3 className="srf-h3">Fleet Budget Share</h3>
      <div className="srf-donut-wrap">
        <svg viewBox="0 0 120 120" className="srf-donut-svg" aria-label="Fleet quota allocation donut">
          <circle cx="60" cy="60" r={r} fill="none" stroke="var(--srf-rule)" strokeWidth="14" />
          {slices.map((s) => {
            const dash = (s.val / 100) * c;
            const el = (
              <circle
                key={s.label}
                cx="60"
                cy="60"
                r={r}
                fill="none"
                stroke={s.color}
                strokeWidth="14"
                strokeDasharray={`${dash} ${c - dash}`}
                strokeDashoffset={-offset}
                transform="rotate(-90 60 60)"
              />
            );
            offset += dash;
            return el;
          })}
          <text x="60" y="58" textAnchor="middle" fill="var(--srf-ink)" className="srf-donut-big">
            {pct}%
          </text>
          <text x="60" y="72" textAnchor="middle" fill="var(--srf-ink-3)" className="srf-donut-sub">
            consumed
          </text>
        </svg>

        <ul className="srf-legend">
          {slices.map((s) => (
            <li key={s.label}>
              <span className="srf-dot" style={{ background: s.color }} />
              <span>{s.label}</span>
              <strong>{s.val}%</strong>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function JobBreakdownBars() {
  const lanes = [
    { name: 'Brief & Sync', count: 48, color: 'var(--srf-accent)' },
    { name: 'Code & PRs', count: 64, color: 'var(--srf-sage)' },
    { name: 'QA & Mobile', count: 31, color: 'var(--srf-straw)' },
    { name: 'Decisions', count: 19, color: 'var(--srf-clay)' },
  ];
  const max = Math.max(...lanes.map((l) => l.count));

  return (
    <section className="srf-card">
      <span className="srf-eyebrow">Workload Mix</span>
      <h3 className="srf-h3">Jobs by Lane</h3>
      <div className="srf-bars">
        {lanes.map((l) => (
          <div key={l.name} className="srf-bar-row">
            <div className="srf-bar-meta">
              <span>{l.name}</span>
              <strong>{l.count}</strong>
            </div>
            <div className="srf-bar-track">
              <div
                className="srf-bar-fill"
                style={{ width: `${(l.count / max) * 100}%`, background: l.color }}
              />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function WeekdayCadence() {
  const buckets = DAYS_SHORT.map((day, dow) => {
    let total = 0;
    let count = 0;
    for (let i = FIRST_DAY; i <= LAST_DAY; i++) {
      if (DAYS[i].dow === dow) {
        total += DAILY.handoffs[i];
        count++;
      }
    }
    return { day, avg: Math.round(total / Math.max(1, count)) };
  });
  const max = Math.max(...buckets.map((b) => b.avg));

  return (
    <section className="srf-card">
      <span className="srf-eyebrow">Cadence</span>
      <h3 className="srf-h3">Avg Handoffs / Day</h3>
      <div className="srf-cols">
        {buckets.map((b) => (
          <div key={b.day} className="srf-col-item">
            <span className="srf-col-val">{b.avg}</span>
            <div className="srf-col-track">
              <div
                className="srf-col-fill"
                style={{ height: `${Math.max(12, (b.avg / max) * 100)}%` }}
              />
            </div>
            <span className="srf-col-lbl">{b.day}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

type SortKey = 'name' | 'space' | 'handoffs' | 'jobsDone' | 'quotaUsed' | 'latencyMs';

function FleetRosterTable({ rowsData }: { rowsData?: AgentMetricRow[] }) {
  const [query, setQuery] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('handoffs');
  const [asc, setAsc] = useState(false);

  const sourceRows = rowsData && rowsData.length > 0 ? rowsData : FLEET_ROWS;

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setAsc(!asc);
    else {
      setSortKey(key);
      setAsc(key === 'name' || key === 'space');
    }
  };

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = q
      ? sourceRows.filter(
          (r) =>
            r.name.toLowerCase().includes(q) ||
            r.space.toLowerCase().includes(q) ||
            r.status.toLowerCase().includes(q)
        )
      : sourceRows;

    return [...filtered].sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      const cmp = typeof av === 'string' ? av.localeCompare(String(bv)) : Number(av) - Number(bv);
      return asc ? cmp : -cmp;
    });
  }, [query, sortKey, asc, sourceRows]);

  const sortIndicator = (key: SortKey): ReactNode =>
    sortKey === key ? <span aria-hidden="true">{asc ? ' ↑' : ' ↓'}</span> : null;

  return (
    <section className="srf-card srf-table-card">
      <div className="srf-table-head">
        <div>
          <span className="srf-eyebrow">Connected Fleet</span>
          <h3 className="srf-h3">Agent &amp; Workspace Roster</h3>
        </div>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filter agents or spaces..."
          className="srf-search"
          aria-label="Filter agents or spaces"
        />
      </div>

      <div className="srf-table-scroll">
        <table className="srf-table">
          <thead>
            <tr>
              <th>
                <button type="button" onClick={() => toggleSort('name')}>
                  Agent{sortIndicator('name')}
                </button>
              </th>
              <th>
                <button type="button" onClick={() => toggleSort('space')}>
                  Space{sortIndicator('space')}
                </button>
              </th>
              <th>Status</th>
              <th className="num">
                <button type="button" onClick={() => toggleSort('handoffs')}>
                  Handoffs{sortIndicator('handoffs')}
                </button>
              </th>
              <th className="num">
                <button type="button" onClick={() => toggleSort('jobsDone')}>
                  Jobs Done{sortIndicator('jobsDone')}
                </button>
              </th>
              <th className="num">
                <button type="button" onClick={() => toggleSort('quotaUsed')}>
                  Quota{sortIndicator('quotaUsed')}
                </button>
              </th>
              <th className="num">
                <button type="button" onClick={() => toggleSort('latencyMs')}>
                  Latency{sortIndicator('latencyMs')}
                </button>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const quotaPct = Math.round((r.quotaUsed / r.quotaLimit) * 100);
              return (
                <tr key={r.id}>
                  <td>
                    <div className="srf-agent-cell">
                      <strong>{r.name}</strong>
                      <span>{r.role}</span>
                    </div>
                  </td>
                  <td>
                    <code className="srf-code">{r.space}</code>
                  </td>
                  <td>
                    <span className={`srf-status srf-status-${r.status.toLowerCase()}`}>
                      {r.status}
                    </span>
                  </td>
                  <td className="num">{r.handoffs}</td>
                  <td className="num">{r.jobsDone}</td>
                  <td className="num">
                    {r.quotaUsed} / {r.quotaLimit} ({quotaPct}%)
                  </td>
                  <td className="num">{r.latencyMs} ms</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function SerfDashboard({ rosterRows }: { rosterRows?: AgentMetricRow[] }) {
  const [range, setRange] = useState<[number, number]>([FIRST_DAY, LAST_DAY]);
  const [activeKpi, setActiveKpi] = useState<KpiId>('handoffs');

  const kpi = KPIS.find((k) => k.id === activeKpi) ?? KPIS[0];
  const [a, b] = range;

  return (
    <div className="srf">
      <div className="srf-main">
        <YearRibbon range={range} onChange={setRange} activeSeries={kpi.series} />

        <div className="srf-kpis" role="tablist" aria-label="Primary metrics">
          {KPIS.map((item, idx) => {
            const curr = sumSeries(item.series, a, b);
            const prev = sumSeries(item.series, TWIN[a], TWIN[b]);
            const delta = pctChange(curr, prev);
            const selected = item.id === activeKpi;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={selected}
                className={`srf-card srf-kpi ${selected ? 'is-active' : ''}`}
                style={{ '--srf-delay': `${idx * 45}ms` } as CSSProperties}
                onClick={() => setActiveKpi(item.id)}
              >
                <span className="srf-kpi-lbl">{item.label}</span>
                <strong className="srf-kpi-val" style={{ color: selected ? item.color : undefined }}>
                  {item.format(curr)}
                </strong>
                <span className={`srf-kpi-delta ${delta >= 0 ? 'pos' : 'neg'}`}>
                  {item.formatDelta(delta)}
                </span>
              </button>
            );
          })}
        </div>

        <TrendChart range={range} kpi={kpi} />

        <div className="srf-tri">
          <QuotaDonut />
          <JobBreakdownBars />
          <WeekdayCadence />
        </div>

        <FleetRosterTable rowsData={rosterRows} />
      </div>

      <style>{`
        .srf {
          --srf-paper: var(--bg);
          --srf-paper-2: var(--surface-sunken);
          --srf-card: var(--surface);
          --srf-ink: var(--text);
          --srf-ink-2: var(--text-muted);
          --srf-ink-3: var(--text-subtle, var(--text-muted));
          --srf-rule: var(--border);
          --srf-rule-strong: var(--border-strong);
          --srf-accent: var(--brand);
          --srf-accent-soft: var(--brand-subtle);
          --srf-sage: var(--viz-1, var(--success));
          --srf-straw: var(--viz-3, var(--warning));
          --srf-clay: var(--viz-5, var(--danger));
          --srf-radius: var(--radius-lg, 12px);
          --srf-shadow-card: var(--shadow-1);
          --srf-display: var(--font-display);
          --srf-sans: var(--font-sans);
          --srf-mono: var(--font-mono);
          color: var(--srf-ink);
          font-family: var(--srf-sans);
          display: flex;
          flex-direction: column;
          gap: 16px;
        }
        .srf-top {
          display: flex;
          flex-wrap: wrap;
          align-items: flex-end;
          justify-content: space-between;
          gap: 12px;
        }
        .srf-eyebrow {
          display: block;
          font-size: 11px;
          letter-spacing: 0.08em;
          text-transform: uppercase;
          color: var(--srf-ink-3);
          font-weight: 600;
          margin-bottom: 4px;
        }
        .srf-h1 {
          font-family: var(--srf-display);
          font-size: clamp(24px, 3vw, 32px);
          line-height: 1.1;
          font-weight: 600;
          letter-spacing: -0.02em;
          margin: 0;
        }
        .srf-h2 {
          font-family: var(--srf-display);
          font-size: 18px;
          font-weight: 600;
          margin: 0;
        }
        .srf-h3 {
          font-family: var(--srf-display);
          font-size: 16px;
          font-weight: 600;
          margin: 0;
        }
        .srf-main {
          display: flex;
          flex-direction: column;
          gap: 16px;
        }
        .srf-card {
          background: var(--srf-card);
          border: 1px solid var(--srf-rule);
          border-radius: var(--srf-radius);
          padding: 18px 20px;
          box-shadow: var(--srf-shadow-card);
        }
        .srf-pill {
          border: 1px solid var(--srf-rule-strong);
          background: var(--srf-paper);
          color: var(--srf-ink);
          border-radius: 999px;
          padding: 6px 12px;
          font-size: 12px;
          font-weight: 500;
          cursor: pointer;
          transition: background 140ms ease, border-color 140ms ease;
        }
        .srf-pill:hover {
          background: var(--srf-paper-2);
        }
        .srf-ribbon-head {
          display: flex;
          flex-wrap: wrap;
          justify-content: space-between;
          align-items: center;
          gap: 12px;
          margin-bottom: 14px;
        }
        .srf-presets {
          display: flex;
          flex-wrap: wrap;
          gap: 6px;
        }
        .srf-track {
          position: relative;
          height: 44px;
          background: var(--srf-paper-2);
          border: 1px solid var(--srf-rule);
          border-radius: 8px;
          overflow: hidden;
          touch-action: none;
        }
        .srf-spark {
          position: absolute;
          inset: 4px 0;
          width: 100%;
          height: calc(100% - 8px);
          pointer-events: none;
        }
        .srf-window {
          position: absolute;
          top: 0;
          bottom: 0;
          background: var(--srf-accent-soft);
          border-left: 2px solid var(--srf-accent);
          border-right: 2px solid var(--srf-accent);
          cursor: grab;
        }
        .srf-handle {
          position: absolute;
          top: 6px;
          bottom: 6px;
          width: 10px;
          background: var(--srf-accent);
          border: none;
          border-radius: 4px;
          cursor: ew-resize;
        }
        .srf-handle-l {
          left: -6px;
        }
        .srf-handle-r {
          right: -6px;
        }
        .srf-months {
          position: relative;
          height: 22px;
          margin-top: 6px;
        }
        .srf-month-btn {
          position: absolute;
          transform: translateX(-20%);
          background: none;
          border: none;
          font-size: 11px;
          color: var(--srf-ink-3);
          cursor: pointer;
          padding: 2px 4px;
        }
        .srf-month-btn:hover {
          color: var(--srf-ink);
        }
        .srf-kpis {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 12px;
        }
        .srf-kpi {
          text-align: left;
          cursor: pointer;
          display: flex;
          flex-direction: column;
          gap: 6px;
          transition: transform 140ms ease, border-color 140ms ease, box-shadow 140ms ease;
        }
        .srf-kpi:hover {
          transform: translateY(-1px);
          border-color: var(--srf-rule-strong);
        }
        .srf-kpi.is-active {
          border-color: var(--srf-accent);
          box-shadow: 0 0 0 1px var(--srf-accent);
        }
        .srf-kpi-lbl {
          font-size: 12px;
          color: var(--srf-ink-2);
          font-weight: 500;
        }
        .srf-kpi-val {
          font-family: var(--srf-display);
          font-size: 26px;
          line-height: 1.1;
          font-variant-numeric: tabular-nums;
        }
        .srf-kpi-delta {
          font-size: 11.5px;
          font-weight: 500;
        }
        .srf-kpi-delta.pos {
          color: var(--srf-sage);
        }
        .srf-kpi-delta.neg {
          color: var(--srf-clay);
        }
        .srf-chart-head {
          display: flex;
          flex-wrap: wrap;
          justify-content: space-between;
          align-items: flex-start;
          gap: 10px;
          margin-bottom: 10px;
        }
        .srf-readout {
          display: flex;
          flex-wrap: wrap;
          align-items: baseline;
          gap: 10px;
          font-size: 12.5px;
        }
        .srf-readout-date {
          color: var(--srf-ink-2);
        }
        .srf-readout-prev {
          color: var(--srf-ink-3);
        }
        .srf-muted {
          color: var(--srf-ink-3);
        }
        .srf-svg {
          width: 100%;
          height: auto;
          display: block;
          outline: none;
        }
        .srf-axis-lbl {
          font-size: 10px;
          fill: var(--srf-ink-3);
        }
        .srf-ms-lbl {
          font-size: 9.5px;
          fill: var(--srf-ink-2);
        }
        .srf-tri {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 12px;
        }
        .srf-donut-wrap {
          display: flex;
          align-items: center;
          gap: 16px;
          margin-top: 12px;
        }
        .srf-donut-svg {
          width: 96px;
          height: 96px;
          flex-shrink: 0;
        }
        .srf-donut-big {
          font-family: var(--srf-display);
          font-size: 20px;
          font-weight: 600;
          fill: var(--srf-ink);
        }
        .srf-donut-sub {
          font-size: 10px;
          fill: var(--srf-ink-3);
        }
        .srf-legend {
          list-style: none;
          margin: 0;
          padding: 0;
          flex: 1;
          min-width: 0;
          display: flex;
          flex-direction: column;
          gap: 8px;
          font-size: 12px;
        }
        .srf-legend li {
          display: flex;
          align-items: center;
          gap: 8px;
          white-space: nowrap;
          overflow-wrap: normal;
        }
        .srf-legend li strong {
          margin-left: auto;
          font-variant-numeric: tabular-nums;
        }
        .srf-dot {
          width: 8px;
          height: 8px;
          border-radius: 999px;
          flex-shrink: 0;
        }
        .srf-bars {
          display: flex;
          flex-direction: column;
          gap: 10px;
          margin-top: 14px;
        }
        .srf-bar-meta {
          display: flex;
          justify-content: space-between;
          font-size: 12px;
          margin-bottom: 4px;
        }
        .srf-bar-track {
          height: 8px;
          border-radius: 999px;
          background: var(--srf-paper-2);
          overflow: hidden;
        }
        .srf-bar-fill {
          height: 100%;
          border-radius: 999px;
        }
        .srf-cols {
          display: grid;
          grid-template-columns: repeat(7, minmax(0, 1fr));
          gap: 8px;
          align-items: end;
          height: 128px;
          margin-top: 14px;
        }
        .srf-col-item {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 6px;
          height: 100%;
        }
        .srf-col-val {
          font-size: 10.5px;
          color: var(--srf-ink-2);
          font-variant-numeric: tabular-nums;
        }
        .srf-col-track {
          flex: 1;
          width: 100%;
          max-width: 24px;
          background: var(--srf-paper-2);
          border-radius: 6px;
          display: flex;
          align-items: flex-end;
          overflow: hidden;
        }
        .srf-col-fill {
          width: 100%;
          background: var(--srf-accent);
          border-radius: 6px;
        }
        .srf-col-lbl {
          font-size: 11px;
          color: var(--srf-ink-3);
        }
        .srf-table-head {
          display: flex;
          flex-wrap: wrap;
          justify-content: space-between;
          align-items: center;
          gap: 12px;
          margin-bottom: 14px;
        }
        .srf-search {
          border: 1px solid var(--srf-rule-strong);
          background: var(--srf-paper);
          color: var(--srf-ink);
          border-radius: 8px;
          padding: 7px 12px;
          font-size: 13px;
          min-width: 220px;
        }
        .srf-table-scroll {
          overflow-x: auto;
        }
        .srf-table {
          width: 100%;
          border-collapse: collapse;
          font-size: 13px;
        }
        .srf-table th,
        .srf-table td {
          padding: 10px 8px;
          border-bottom: 1px solid var(--srf-rule);
          text-align: left;
          white-space: nowrap;
        }
        .srf-table th button {
          background: none;
          border: none;
          color: var(--srf-ink-2);
          font-weight: 600;
          font-size: 12px;
          cursor: pointer;
          padding: 0;
        }
        .srf-table th.num,
        .srf-table td.num {
          text-align: right;
          font-variant-numeric: tabular-nums;
        }
        .srf-agent-cell {
          display: flex;
          flex-direction: column;
        }
        .srf-agent-cell span {
          font-size: 11px;
          color: var(--srf-ink-3);
        }
        .srf-code {
          font-family: var(--srf-mono);
          font-size: 12px;
          background: var(--srf-paper-2);
          padding: 2px 6px;
          border-radius: 4px;
        }
        .srf-status {
          display: inline-block;
          font-size: 11px;
          font-weight: 600;
          padding: 2px 8px;
          border-radius: 999px;
        }
        .srf-status-active {
          background: color-mix(in oklab, var(--srf-sage) 16%, transparent);
          color: var(--srf-sage);
        }
        .srf-status-idle {
          background: color-mix(in oklab, var(--srf-straw) 18%, transparent);
          color: var(--srf-straw);
        }
        .srf-status-blocked {
          background: color-mix(in oklab, var(--srf-clay) 18%, transparent);
          color: var(--srf-clay);
        }
        @media (max-width: 960px) {
          .srf-kpis {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
          .srf-tri {
            grid-template-columns: minmax(0, 1fr);
          }
        }
        @media (max-width: 560px) {
          .srf-kpis {
            grid-template-columns: minmax(0, 1fr);
          }
        }
      `}</style>
    </div>
  );
}

export default SerfDashboard;
