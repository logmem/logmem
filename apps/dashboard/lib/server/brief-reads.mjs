// The late reads of the Brief, without React or the session, so the tests can run them on a real store.
// A read that fails gives null. The screen then says "unavailable" and never shows zero.
import { activityKey, oldestIndexed } from '../../../../src/core/activity.mjs';
import { countSlots, DAY_MS, handoffLine, handoffSource, WEEK_READ_MS } from '../brief-model.mjs';

const PAGE = 1000;
export const DAY_CAP = 10_000;
// A day that is over rarely changes, so an open Brief does not read it again at each refresh.
const KEEP_MS = 60_000;
const kept = new Map();

/** The line from the last authors of the next item's job to this person, or null. */
export async function readLine(store, items, { person, now }) {
  try {
    const from = handoffSource(items);
    const log = from ? await store.readLog('job', from.job, { reverse: true, limit: 50, untilMs: from.before ?? undefined }) : [];
    return handoffLine(items, log, { person, now });
  } catch {
    return null;
  }
}

async function readDay(redis, namespace, from, to) {
  const rows = [];
  for (let offset = 0; ; offset += PAGE) {
    const members = await redis('ZRANGEBYSCORE', activityKey(namespace), String(from), String(to), 'LIMIT', String(offset), String(PAGE));
    for (const m of members) {
      try {
        const row = JSON.parse(m);
        if (Number.isFinite(Number(row?.ts))) rows.push({ ts: Number(row.ts), trail: row.trail, summary: row.summary, kind: row.kind });
      } catch {
        // The Activity page skips a damaged row too.
      }
    }
    const cut = offset + PAGE >= DAY_CAP;
    if (members.length < PAGE || cut) return { slots: countSlots(rows), cut: members.length === PAGE };
  }
}

/**
 * Entries of the last seven days for each quarter of an hour, or null when they could not be read.
 * `busy` says that the space has updates. `since` and `cut` say that the counts can be low.
 */
export async function readWeek(redis, { workspaceId, namespace, createdAt }, now, busy) {
  try {
    const start = now - WEEK_READ_MS;
    const oldest = await oldestIndexed(redis, namespace);
    // Updates without an index: a count of zero would be wrong.
    if (oldest == null) return busy ? null : { slots: [], since: null, cut: false };
    const first = Math.floor(start / DAY_MS);
    const days = await Promise.all(Array.from({ length: Math.floor(now / DAY_MS) - first + 1 }, async (_, i) => {
      const from = (first + i) * DAY_MS;
      const over = from + DAY_MS <= now;
      const key = `${workspaceId}|${namespace}|${from}`;
      const hit = over ? kept.get(key) : undefined;
      if (hit && now - hit.at < KEEP_MS) return hit.day;
      const day = await readDay(redis, namespace, from, over ? from + DAY_MS - 1 : now);
      if (over) {
        if (kept.size >= 500) kept.clear();
        kept.set(key, { at: now, day });
      }
      return day;
    }));
    // A space that is as young as its index has nothing older to miss.
    const young = Number.isFinite(createdAt) && oldest - createdAt < DAY_MS;
    return { slots: days.flatMap((d) => d.slots), since: oldest > start && !young ? oldest : null, cut: days.some((d) => d.cut) };
  } catch {
    return null;
  }
}

/** The client of each agent's last shift. Empty when none is recorded or the read failed. */
export async function readClients(store, agents) {
  try {
    const shifts = await Promise.all(agents.slice(0, 100).map((a) => store.recentShifts(a.id, 1)));
    return shifts.map(([s]) => String(s?.surface || '')).filter(Boolean);
  } catch {
    return [];
  }
}
