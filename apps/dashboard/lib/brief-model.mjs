// Pure rules for the Brief. No React, no network. The numbers, the next item, presence and due dates use the
// same rules as the old Brief (public/app). Nothing here invents a row or guesses a step.
import { attentionKind, splitHeadline } from '../../../public/app/dashboard-model.js';
import {
  briefTiles, dueChip, handoffInFlight, needsParts, presence, relTime, topNeed, updatedLabel,
} from '../../../public/app/brief-model.js';
import { ageLabel } from '../../../public/app/dispatch-model.js';
import {
  bucketRecentDays, DEFAULT_PULSE_ORDER, normalizePulseOrder, reorderKeys, stageBreakdown, surfaceAndKindBreakdown,
} from '../../../public/app/analytics-model.js';
import { KINDS } from '../../../src/core/vocab.mjs';

export { DEFAULT_PULSE_ORDER, needsParts, normalizePulseOrder, presence, relTime, reorderKeys, updatedLabel };
export const DAY_MS = 86400000;
/** Seven whole days in any time zone, also in a week when the clock changes. */
export const WEEK_READ_MS = 7 * DAY_MS + 2 * 3600000;
/** Every time zone starts its day on a quarter of an hour. */
export const SLOT_MS = 900000;

const text = (v) => (typeof v === 'string' ? v.trim() : '');
const list = (v) => (Array.isArray(v) ? v : []);
const time = (v) => (Number(v) > 0 && Number.isFinite(Number(v)) ? Number(v) : null);
const short = (id) => String(id || '').replace(/^(agent|human|channel|job):/, '');

const WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'];
export function heroTitle(total) {
  if (!total) return 'Nothing needs you now.';
  return `${WORDS[total] ?? total} ${total === 1 ? 'thing needs' : 'things need'} you.`;
}

/** A name to show. The id of a member is never shown. */
export function whoLabel(ref, person) {
  if (!ref) return null;
  if (ref === person) return 'You';
  return /^human:user_/.test(String(ref)) ? 'A teammate' : short(ref);
}

const CARD = {
  decision: { chip: 'Your decision', action: 'Review decision', next: 'Next: your decision' },
  task: { chip: 'Your task', action: 'Review task', next: 'Next: your task' },
  review: { chip: 'Review completion', action: 'Review evidence', next: 'Next: your review' },
};

/** Where an item opens. An answer is given there, never on the Brief. */
function needHref(item, kind, base) {
  if (kind === 'decision' && item.trail) return `${base}/decisions/${encodeURIComponent(item.trail)}`;
  if (kind === 'task' && item.trail) return `${base}/tasks/${encodeURIComponent(item.trail)}`;
  return kind === 'review' ? `${base}/inbox#inbox-reviews` : `${base}/inbox`;
}

function needBody(item, kind) {
  if (kind === 'review') return text(item.evidence);
  if (kind === 'task') return Number(item.steps) > 0 ? `${Number(item.steps_done) || 0} of ${Number(item.steps)} steps done.` : '';
  return text(item.ask?.payload?.action);
}

/** One card for each item that needs this person. The next item comes first, the others keep their order. */
export function needCards(items, { base, person, now }) {
  const top = topNeed(items);
  return [...(top ? [top] : []), ...list(items).filter((i) => i !== top)].map((item) => {
    const kind = attentionKind(item);
    const { head, body } = splitHeadline(text(item.summary) || text(item.ask?.summary) || 'No summary recorded.');
    const made = time(item.created_at);
    return {
      ...CARD[kind],
      key: `${item.type}:${item.trail || item.job || ''}`,
      kind,
      href: needHref(item, kind, base),
      title: head,
      // A decision is easy to misread when its text is cut, so the rest of a long summary comes first.
      body: [body, needBody(item, kind)].filter(Boolean).join(' '),
      by: text(item.by) || text(item.owner) || null,
      byLabel: whoLabel(text(item.by) || text(item.owner), person),
      plan: text(item.plan) || null,
      due: item.due ? String(item.due) : null,
      // The time of a review is the time of the last check, not of the work.
      when: made ? (kind === 'review' ? `checked ${relTime(made, now)}` : relTime(made, now)) : null,
    };
  });
}

/** The four tiles of the old Brief, with the addresses of this app. */
export function tiles({ needs, queue, agents, plans, base }, now) {
  const to = { needs: `${base}/inbox`, overdue: `${base}/inbox#inbox-handoffs`, agents: `${base}/agents`, milestone: `${base}/plans` };
  const input = { needs: list(needs), queue, agents: list(agents), plans: list(plans) };
  return briefTiles(input, now).map((t) => ({
    id: t.id,
    label: t.label,
    value: t.value,
    note: t.sub,
    tone: t.tone || undefined,
    href: t.id === 'milestone' ? t.href.replace(/^#\/plans/, to.milestone) : to[t.id],
  }));
}

/** The oldest open request, or null. */
export function oldestRequest(queue, now) {
  const item = handoffInFlight(queue?.items);
  if (!item) return null;
  const due = dueChip(item, now);
  return {
    id: String(item.id), from: item.from ?? null, to: item.to ?? null,
    title: splitHeadline(item.summary).head || 'No summary recorded.',
    due: due.text, tone: due.tone || null, opened: time(item.created_at) ? `opened ${relTime(item.created_at, now)}` : null,
  };
}

/** Jobs that wait on something other than a person's task or decision. */
export const teamWaits = (view) => list(view?.blocked).filter((j) => !['task', 'decision'].includes(j?.blocked_on?.type));

/** The log that says how an item reached this person: the log of its job. */
export function handoffSource(items) {
  const top = topNeed(items);
  return top?.job ? { job: String(top.job), before: time(top.created_at) } : null;
}

/**
 * The line from the last authors to this person. `log` is the job log, newest first.
 * Only what the log records is shown, and only what came before the ask.
 */
export function handoffLine(items, log, { person, now }) {
  const top = topNeed(items);
  if (!top) return null;
  const kind = attentionKind(top);
  const asked = time(top.created_at);
  const authors = [];
  for (const e of list(log)) {
    if (!e?.by || !time(e.ts) || (asked && e.ts > asked) || (e.trail && e.trail === top.trail)) continue;
    // Entries in a row by one author are one step. The newest one speaks for it.
    if (authors.at(-1)?.by === e.by) continue;
    if (authors.length === 3) break;
    authors.push({ by: String(e.by), ts: Number(e.ts), summary: splitHeadline(text(e.summary) || 'No summary recorded.', 60).head });
  }
  const asker = text(top.by) || null;
  const steps = authors.reverse().map((a) => ({
    key: `${a.by}:${a.ts}`, by: a.by, title: a.summary, note: `${whoLabel(a.by, person)} · ${relTime(a.ts, now)}`,
  }));
  if (!steps.length && asker) steps.push({ key: 'asker', by: asker, title: 'Asked you', note: `${whoLabel(asker, person)}${asked ? ` · ${relTime(asked, now)}` : ''}` });
  const wait = kind !== 'review' && asked ? ageLabel(asked, now) : '';
  return {
    steps,
    you: { title: CARD[kind].chip, note: wait ? `Waiting ${wait}` : 'Waiting' },
    // Nobody asked for a review: LogMem found it. So nobody is shown as the one who waits.
    asker: asker ? { by: asker, title: 'Gets your answer', note: whoLabel(asker, person) } : null,
  };
}

/** What the plan gauge shows. Without a job in a plan it shows the agents, as the old one did. */
export const gauge = (view) => stageBreakdown({
  jobs: list(view?.blocked), agents: list(view?.agents),
  plans: list(view?.plans).map((p) => ({ total: p.jobs, done: p.done, blocked: p.blocked })),
});

/** Event mix group of one entry kind: Work, Handoffs, Decisions or System. */
const mixOf = (kind) => surfaceAndKindBreakdown([], [{ group: KINDS[kind]?.group }]).kinds[0].label;

/** Count index rows for each quarter of an hour and group. An entry in several logs counts once. */
export function countSlots(rows) {
  const seen = new Set(), slots = new Map();
  for (const row of rows) {
    const sig = `${row.ts}|${row.trail}|${row.summary}`;
    if (seen.has(sig)) continue;
    seen.add(sig);
    const key = `${Math.floor(row.ts / SLOT_MS) * SLOT_MS}|${mixOf(row.kind)}`;
    slots.set(key, (slots.get(key) || 0) + 1);
  }
  return [...slots].map(([key, count]) => { const [at, group] = key.split('|'); return [Number(at), group, count]; });
}

const localDay = (ts) => { const d = new Date(ts); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

/** Seven days in the time zone of the caller, and the mix of the same seven days. */
export function weekOf(slots, now) {
  const { days } = bucketRecentDays([], now, 7);
  const byKey = new Map(days.map((d) => [d.key, d]));
  const mix = new Map();
  let total = 0;
  for (const [at, group, count] of slots) {
    const day = byKey.get(localDay(at));
    if (!day) continue;
    day.count += count;
    total += count;
    mix.set(group, (mix.get(group) || 0) + count);
  }
  return {
    days: days.map(({ key, short: letter, label, count }) => ({ key, letter, label, count })),
    total,
    max: Math.max(1, ...days.map((d) => d.count)),
    mix: [...mix].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count),
  };
}

/** The clients the agents last worked from. */
export const clientMix = (surfaces) => surfaceAndKindBreakdown(list(surfaces).map((surface) => ({ surface }))).surfaces;

const RECEIPT = {
  approve: 'Approval saved. Completion not verified.',
  reject: 'Change request saved.',
  defer: 'Decision postponed. It stays open with its original age.',
};
export const receiptKey = (space) => `lm-decision-receipt:${space}`;
/** The answer this person just saved in this browser tab, or null. */
export function readReceipt(raw) {
  try {
    const r = JSON.parse(raw);
    return typeof r?.trail === 'string' && Object.hasOwn(RECEIPT, r.verdict)
      ? { trail: r.trail, verdict: r.verdict, title: RECEIPT[r.verdict], summary: splitHeadline(text(r.summary)).head }
      : null;
  } catch {
    return null;
  }
}
