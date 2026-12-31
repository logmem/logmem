// store.mjs — LogMem storage over a Redis command runner, bound to one space.
//
// Every write goes to lm:{space}:*. With `compat: true` every read also pulls
// the matching legacy acmi:{space}:* key and translates it (fields, kinds,
// timestamp units) so agents see one merged history during cutover.
//
// Timestamps: always milliseconds on write. On read, scores and `ts` fields
// in seconds / microseconds / nanoseconds are normalised to ms (normTs).

import { lmKey, lmIndexKey, acmiKey, acmiIndexKey, PROTECTED, PREFIX, REF_ID_RE } from "./keys.mjs";
import { asEntry, normalizeKind, stageFromStatus } from "./vocab.mjs";
import { isProtectedKey, validateKeySegments } from "../lib/helpers.mjs";
import { unreadableTypeWarning } from "../lib/redact.mjs";
import { registerEvalScript } from "../lib/lua-scripts.mjs";
import { indexActivity, unindexActivity } from "./activity.mjs";

// Compare-and-set on a Now hash (setNowIf). ARGV: n, then n pairs of field
// and expected raw text (NOW_MISSING = the field must be absent), then the
// field/value pairs to write.
const NOW_MISSING = "__lm_missing__";
export const NOW_CAS_LUA = `
local n = tonumber(ARGV[1])
for i = 0, n - 1 do
  local got = redis.call('HGET', KEYS[1], ARGV[2 + i * 2])
  if got == false then got = '${NOW_MISSING}' end
  if got ~= ARGV[3 + i * 2] then return 'changed' end
end
redis.call('HSET', KEYS[1], unpack(ARGV, 2 + n * 2))
return 'ok'
`;
registerEvalScript(NOW_CAS_LUA, (call, keys, argv) => {
  const n = Number(argv[0]);
  for (let i = 0; i < n; i++) {
    const got = call("HGET", keys[0], argv[1 + i * 2]) ?? NOW_MISSING;
    if (got !== argv[2 + i * 2]) return "changed";
  }
  call("HSET", keys[0], ...argv.slice(1 + n * 2));
  return "ok";
});

export function normTs(n) {
  // ISO / date strings ("2026-10-12T20:52:00Z", "2026-10-12 20:52Z") were
  // turned into 0 here, so the entry was stored at 1970 and dropped out of
  // every time window. Parse them; a numeric string still goes through Number.
  if (typeof n === "string" && n.trim() !== "" && !Number.isFinite(Number(n))) {
    const s = n.trim();
    const p = Date.parse(s) || Date.parse(s.replace(" ", "T"));
    return Number.isFinite(p) ? p : 0;
  }
  const x = Number(n);
  if (!Number.isFinite(x)) return 0;
  // Round to whole microseconds first: x / 1e6 in floating point can land a
  // hair under the true value (1791853034186000000 / 1e6 = ...185.99999),
  // and flooring that moves the entry 1 ms early.
  if (x > 1e17) return Math.floor(Math.round(x / 1e3) / 1e3); // ns -> ms
  if (x > 1e14) return Math.floor(Math.round(x) / 1e3); // us -> ms
  // Seconds only when the value is a plausible epoch-seconds reading
  // (2001..5138). Smaller numbers are left alone: fixtures and relative
  // clocks use them, and scaling would reorder nothing but break equality.
  if (x >= 1e9 && x < 1e11) return Math.floor(x * 1e3); // s -> ms
  return Math.floor(x);
}

// A stamp more than a year ahead of the server clock is a broken clock or a unit slip (one
// extra digit on a millisecond stamp lands in the year 2535). Writes refuse it. Reads stop
// trusting it, because it would sort above every real entry on a newest-first read.
// The bound is a year, not minutes, because cron tests and simulations run days ahead on an
// injected clock while their store reads the real one.
export const FUTURE_WRITE_MS = 366 * 24 * 3600 * 1000;
export const FUTURE_READ_MS = 366 * 24 * 3600 * 1000;

/** A typed error for a write whose ts is too far in the future. */
export class FutureTimestampError extends Error {
  constructor(ts, nowMs) {
    super(`ts ${ts} is ${Math.round((ts - nowMs) / 86400000)} days in the future. Leave ts out to use the server clock, or send a real epoch time in milliseconds.`);
    this.code = "future_ts";
    this.ts = ts;
  }
}

/**
 * Read-side guard. An entry stamped more than FUTURE_READ_MS ahead of now sorts as the
 * oldest entry (ts 0) and keeps the claimed stamp in ts_claimed, so nothing is hidden or lost.
 */
export function trustTs(ts, nowMs) {
  return ts > nowMs + FUTURE_READ_MS ? 0 : ts;
}

export function tryParse(s) {
  if (typeof s !== "string") return s;
  try {
    return JSON.parse(s);
  } catch {
    return s;
  }
}

/** Stable stringify so identical entries dedupe in the ZSET (sorted keys). */
export function stableJson(v) {
  if (Array.isArray(v)) return `[${v.map(stableJson).join(",")}]`;
  if (v && typeof v === "object") {
    return `{${Object.keys(v)
      .filter((k) => v[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stableJson(v[k])}`)
      .join(",")}}`;
  }
  return JSON.stringify(v);
}

function parseZ(arr) {
  const out = [];
  for (let i = 0; i < (arr || []).length; i += 2) {
    out.push({ score: normTs(arr[i + 1]), member: arr[i] });
  }
  return out;
}

function parseHash(arr) {
  const out = {};
  for (let i = 0; i < (arr || []).length; i += 2) out[arr[i]] = tryParse(arr[i + 1]);
  return out;
}

const typeOf = async (redis, key) => String((await redis("TYPE", key)) || "none").toLowerCase();

const isWrongType = (e) => /WRONGTYPE/.test(String(e?.message));

/** Read an object slot of LogMem. It is a hash or missing, so one command answers. Redis refuses any other type. */
async function readSlot(redis, key) {
  try {
    return parseHash(await redis("HGETALL", key));
  } catch (e) {
    if (!isWrongType(e)) throw e;
    return readObject(redis, key);
  }
}

/** Read an object slot that may be a HASH (LogMem) or a JSON STRING (legacy). */
async function readObject(redis, key) {
  const t = await typeOf(redis, key);
  if (t === "hash") return parseHash(await redis("HGETALL", key));
  if (t === "string") {
    const v = tryParse(await redis("GET", key));
    return v && typeof v === "object" && !Array.isArray(v) ? v : {};
  }
  return {};
}

/**
 * Read a legacy acmi:* doc slot (profile, rollup) whatever its type: a JSON
 * STRING (normal) or a HASH (seen in the madez dry run). Missing -> null.
 */
async function readLegacyDoc(redis, key) {
  const t = await typeOf(redis, key);
  if (t === "string") return tryParse(await redis("GET", key)) ?? null;
  if (t === "hash") return parseHash(await redis("HGETALL", key));
  return null;
}

/**
 * Read a legacy acmi:* timeline as {score, member} rows whatever its type.
 * ACMI left some timelines as a JSON array in a STRING (45 keys in the
 * 2026-10-11 madez dry run) and a few as LISTs; ZRANGE on those throws
 * WRONGTYPE and used to fail the whole read. A missing key (type none) reads
 * as empty. Any other type reads as empty and carries an unreadable-type
 * warning so a missing log and an unreadable one do not look the same.
 */
function markUnreadable(type) {
  const rows = [];
  Object.defineProperty(rows, "unreadableType", { value: type, enumerable: false });
  return rows;
}

async function readLegacyLog(redis, key) {
  const t = await typeOf(redis, key);
  if (t === "none") return [];
  if (t === "zset") return parseZ(await redis("ZRANGE", key, 0, -1, "WITHSCORES"));
  let items = [];
  if (t === "string") {
    const v = tryParse(await redis("GET", key));
    items = Array.isArray(v) ? v : v && typeof v === "object" ? [v] : [];
  } else if (t === "list") {
    items = (await redis("LRANGE", key, 0, -1)).map(tryParse);
  } else {
    return markUnreadable(t);
  }
  return items
    .filter((e) => e != null && e !== "")
    .map((e) => {
      const obj = typeof e === "object" ? e : { summary: String(e) };
      return { score: normTs(obj.ts ?? obj.timestamp), member: JSON.stringify(obj) };
    });
}

/**
 * A legacy job with only an ACMI `status` gets the LogMem `stage` it maps
 * to (vocab STAGE_FROM_STATUS), marked `stage_from: "acmi_status"`. A stage
 * written in LogMem always wins, and then the marker is absent. `status`
 * itself is kept as-is.
 */
function legacyStage(ns, old, own = {}) {
  if (ns !== "job" || old.stage != null || own.stage != null) return {};
  const stage = stageFromStatus(old.status);
  return stage ? { stage, stage_from: "acmi_status" } : {};
}

/** A ZSET member that carries nothing (an empty or whitespace-only string). */
const isBlankMember = (m) => m == null || (typeof m === "string" && m.trim() === "");

/** The ids of LogMem's own index: a set or missing, as in readSlot. */
async function readSet(redis, key) {
  try {
    return (await redis("SMEMBERS", key)) || [];
  } catch (e) {
    if (!isWrongType(e)) throw e;
    return readIds(redis, key);
  }
}

async function readIds(redis, key) {
  const t = await typeOf(redis, key);
  if (t === "set") return redis("SMEMBERS", key);
  if (t === "list") return redis("LRANGE", key, 0, -1);
  if (t === "hash") return Object.keys(parseHash(await redis("HGETALL", key)));
  if (t === "string") {
    const v = tryParse(await redis("GET", key));
    if (Array.isArray(v)) return v.map(String);
    if (v && typeof v === "object") return (v.ids || v.work_ids || []).map(String);
  }
  return [];
}

/** The key the web app's pulse reads: bumped on every write in the space. */
export const revKey = (space) => `lm:${space}:rev`;

export function createStore(redis, { space, compat = false, mirror = null, now = Date.now } = {}) {
  if (!space) throw new Error("createStore: space required");
  const k = (ns, id, slot) => lmKey(space, ns, id, slot);
  const legacy = (ns, id, slot) => acmiKey(space, ns, id, slot);

  async function index(ns, id) {
    await redis("SADD", lmIndexKey(space, ns), id);
    await bumpRev();
  }

  /**
   * Activity index row for one entry (job activity-index-feed). Best effort: the log write
   * already landed, so an index failure never fails it. repairEntry re-adds the row.
   */
  async function activity(ns, id, entry) {
    try {
      await indexActivity(redis, space, ns, id, entry);
    } catch {
      /* the Activity page falls back to the scan until the row is repaired */
    }
  }

  /**
   * The space's change counter (live app spec): every Who, Now and Log write
   * bumps lm:{space}:rev, and the web app's pulse reads it. Best effort: a
   * backend that refuses INCR never fails the write itself.
   */
  async function bumpRev() {
    try {
      await redis("INCR", revKey(space));
    } catch {
      /* the write already landed; the app falls back to its slow refresh */
    }
  }

  async function readLogRows(key, legacyKey, { limit, reverse = false, sinceMs, untilMs } = {}) {
    const min = sinceMs != null ? normTs(sinceMs) : "-inf";
    const max = untilMs != null ? normTs(untilMs) : "+inf";
    const rows = parseZ(await redis("ZRANGEBYSCORE", key, min, max, "WITHSCORES"));
    let unreadableType = null;
    if (compat) {
      // Legacy scores may be in s/us/ns, so scan the whole key and filter
      // after normalising (a score-range query would miss mixed units).
      const old = await readLegacyLog(redis, legacyKey);
      if (old.unreadableType) unreadableType = old.unreadableType;
      // After the migration copy, an entry exists in both places. The lm
      // copy wins; the legacy twin (same ts + trail + summary) is skipped.
      const sig = (e) => `${normTs(e.ts)}|${e.trail ?? ""}|${e.summary ?? ""}`;
      const have = new Set(rows.map((r) => sig(asEntry(tryParse(r.member)) || {})));
      for (const r of old) {
        if ((sinceMs == null || r.score >= min) && (untilMs == null || r.score <= max)) {
          const e = asEntry(tryParse(r.member));
          if (e && typeof e === "object" && have.has(sig({ ...e, ts: e.ts ?? r.score }))) continue;
          rows.push({ ...r, legacy: true });
        }
      }
    }
    const nowMs = now();
    let entries = rows.filter((r) => !isBlankMember(r.member)).map((r, i) => {
      const e = asEntry(tryParse(r.member));
      const { _o, ...obj } = e && typeof e === "object" ? e : { summary: String(e) };
      const raw = normTs(obj.ts ?? r.score);
      const ts = trustTs(raw, nowMs);
      const out = { ...obj, ts };
      if (ts !== raw) out.ts_claimed = raw;
      if (r.legacy) Object.defineProperty(out, "legacy", { value: true, enumerable: false });
      return { e: out, o: _o ?? "", i };
    });
    if (sinceMs != null) entries = entries.filter((x) => x.e.ts >= min);
    entries.sort((a, b) => a.e.ts - b.e.ts || (a.o < b.o ? -1 : a.o > b.o ? 1 : a.i - b.i));
    entries = entries.map((x) => x.e);
    if (reverse) entries.reverse();
    if (limit != null) entries = entries.slice(0, limit);
    if (unreadableType) {
      Object.defineProperty(entries, "warnings", {
        value: [unreadableTypeWarning(unreadableType)],
        enumerable: false,
      });
    }
    return entries;
  }

  /** Dogfood mirror: write the ACMI twin; record ok/failed for the caller. */
  async function mirrorWrite(op) {
    if (!mirror) return;
    store.mirrorEvents.push(await mirror.write(op));
  }

  const store = {
    space,
    compat,
    redis,
    key: k,
    mirror,
    /** Bump the space's change counter for a write that does not go through Who, Now or Log (plans, task records). */
    bumpRev,
    /**
     * The side effects of a Now write made atomically elsewhere (a Lua EVAL): the index, the
     * change counter and the ACMI mirror. It never writes the hash itself, so it cannot undo
     * a newer change that landed after the atomic write.
     */
    async touchNow(ns, id, fields) {
      await index(ns, id);
      await mirrorWrite({ slot: "now", ns, id, fields });
    },
    /**
     * Redo the side effects of an entry already in the log (the index, the counter and its ACMI
     * twin). Safe to repeat. Used to finish an append whose ZADD landed but whose index or
     * mirror step failed: a plain append of the same entry dedupes and returns early.
     */
    async repairEntry(ns, id, entry) {
      const full = { ...entry, ...normalizeKind(entry.kind), ts: normTs(entry.ts) };
      delete full._o;
      await index(ns, id);
      await activity(ns, id, full);
      await mirrorWrite({ slot: "log", ns, id, entry: full });
    },
    /** "ok" | "failed" per mirrored write since the last reset (server resets per tool call). */
    mirrorEvents: [],

    // ─── Who ────────────────────────────────────────────────────────────
    async getWho(ns, id) {
      let v = tryParse(await redis("GET", k(ns, id, "who")));
      if (v == null && compat) v = await readLegacyDoc(redis, legacy(ns, id, "who"));
      return v ?? null;
    },
    async setWho(ns, id, doc) {
      await redis("SET", k(ns, id, "who"), JSON.stringify(doc));
      await index(ns, id);
      await mirrorWrite({ slot: "who", ns, id, doc });
      return doc;
    },
    async mergeWho(ns, id, partial) {
      const cur = (await store.getWho(ns, id)) || {};
      return store.setWho(ns, id, { ...cur, ...partial });
    },
    async deleteWho(ns, id) {
      await redis("DEL", k(ns, id, "who"));
      await bumpRev();
    },

    // ─── Now ────────────────────────────────────────────────────────────
    async getNow(ns, id) {
      const own = await readSlot(redis, k(ns, id, "now"));
      if (!compat) return own;
      const old = await readObject(redis, legacy(ns, id, "now"));
      const merged = { ...old, ...legacyStage(ns, old, own), ...own };
      return merged;
    },
    async setNow(ns, id, fields) {
      const pairs = Object.entries(fields).flatMap(([f, v]) => [f, JSON.stringify(v)]);
      if (pairs.length) await redis("HSET", k(ns, id, "now"), ...pairs);
      await index(ns, id);
      await mirrorWrite({ slot: "now", ns, id, fields });
      return store.getNow(ns, id);
    },
    /**
     * The raw stored text of some Now fields in this space's own hash (null
     * when a field is missing). The guard a later setNowIf compares against.
     */
    async nowFieldsRaw(ns, id, fields) {
      const out = {};
      for (const f of fields) out[f] = (await redis("HGET", k(ns, id, "now"), f)) ?? null;
      return out;
    },
    /**
     * Compare-and-set on Now: write `fields` only if every field in `expect`
     * still holds exactly the raw text nowFieldsRaw returned (null = missing).
     * One EVAL, so a write that lands between the read and this call wins and
     * this one is refused. Returns true when it wrote.
     */
    async setNowIf(ns, id, expect, fields) {
      const checks = Object.entries(expect).flatMap(([f, v]) => [f, v == null ? NOW_MISSING : String(v)]);
      const sets = Object.entries(fields).flatMap(([f, v]) => [f, JSON.stringify(v)]);
      if (!sets.length) throw new Error("setNowIf: no fields to set");
      const res = await redis("EVAL", NOW_CAS_LUA, 1, k(ns, id, "now"), String(checks.length / 2), ...checks, ...sets);
      if (res !== "ok") return false;
      await index(ns, id);
      await mirrorWrite({ slot: "now", ns, id, fields });
      return true;
    },
    /** ACMI semantics: signals are replaced wholesale, not merged. */
    async replaceNow(ns, id, fields) {
      await redis("DEL", k(ns, id, "now"));
      return store.setNow(ns, id, fields);
    },
    async deleteNow(ns, id, field) {
      await redis("HDEL", k(ns, id, "now"), field);
      await bumpRev();
    },

    // ─── Log ────────────────────────────────────────────────────────────
    /**
     * Append one entry. `ts` defaults to now (ms); an explicit ts is
     * normalised to ms. Exact duplicates collapse (same ZSET member).
     */
    async append(ns, id, entry) {
      if (!entry || typeof entry !== "object") throw new Error("entry must be an object");
      const t0 = now();
      const ts = entry.ts == null ? t0 : normTs(entry.ts);
      if (ts > t0 + FUTURE_WRITE_MS) throw new FutureTimestampError(ts, t0);
      // Stamp the trusted connection policy after caller fields. Repairs preserve this value.
      const full = { ...entry, ...normalizeKind(entry.kind), ts, mirror: mirror ? "on" : "off" };
      if (entry.acmi_kind) full.acmi_kind = entry.acmi_kind;
      delete full._o;
      const key = k(ns, id, "log");
      // A ZSET orders same-score members by their bytes, not by arrival.
      // Members lead with `_o` (ordinal within this ms) so ties keep append
      // order; exact duplicates (same content, same ts) still collapse.
      const body = stableJson(full);
      const same = await redis("ZRANGEBYSCORE", key, ts, ts);
      for (const m of same || []) {
        const parsed = tryParse(m);
        if (parsed && typeof parsed === "object") {
          const { _o, ...rest } = parsed;
          if (stableJson(rest) === body) return full;
        }
      }
      const ordinal = String((same || []).length).padStart(6, "0");
      await redis("ZADD", key, ts, stableJson({ _o: ordinal, ...full }));
      await index(ns, id);
      await activity(ns, id, full);
      await mirrorWrite({ slot: "log", ns, id, entry: full });
      return full;
    },
    /** Remove one appended entry (the ZSET member whose body matches, ignoring the `_o` tie-break). */
    async removeEntry(ns, id, entry) {
      if (!entry || typeof entry !== "object") return 0;
      const ts = normTs(entry.ts);
      const key = k(ns, id, "log");
      const same = await redis("ZRANGEBYSCORE", key, ts, ts);
      const body = stableJson(entry);
      let n = 0;
      for (const m of same || []) {
        const parsed = tryParse(m);
        if (!parsed || typeof parsed !== "object") continue;
        const { _o, ...rest } = parsed;
        // Rollbacks can pass the original entry before append stamped its policy.
        if (!Object.hasOwn(entry, "mirror")) delete rest.mirror;
        if (stableJson(rest) !== body) continue;
        n += Number(await redis("ZREM", key, m)) || 0;
      }
      if (n) {
        try {
          await unindexActivity(redis, space, ns, id, { ...entry, ...normalizeKind(entry.kind), ts });
        } catch {
          /* the row stays; the view still shows only what the index holds */
        }
        await bumpRev();
      }
      return n;
    },
    async readLog(ns, id, options = {}) {
      return readLogRows(k(ns, id, "log"), legacy(ns, id, "log"), options);
    },
    // Read old compound IDs found in legacy indexes or discovered log keys.
    // This method reads only. Writes still reject colons in IDs.
    async readLogWithLegacyId(ns, id, options = {}) {
      if (ns !== "job" && ns !== "channel") throw new Error("compound IDs are only valid for jobs and channels");
      const parts = String(id).split(":");
      if (parts.length < 2 || parts.some((part) => !REF_ID_RE.test(part))) {
        throw new Error("invalid legacy compound ID");
      }
      const keyParts = [space, ns, ...parts];
      for (const part of keyParts) validateKeySegments(part);
      const key = `${PREFIX}:${space}:${ns}:${parts.join(":")}:log`;
      return readLogRows(key, legacy(ns, id, "log"), options);
    },
    async logSize(ns, id) {
      let n = Number(await redis("ZCARD", k(ns, id, "log"))) || 0;
      if (compat) n += (await readLegacyLog(redis, legacy(ns, id, "log"))).filter((r) => !isBlankMember(r.member)).length;
      return n;
    },

    // ─── Roster ─────────────────────────────────────────────────────────
    async list(ns) {
      const ids = new Set(await readSet(redis, lmIndexKey(space, ns)));
      if (compat) for (const id of await readIds(redis, acmiIndexKey(space, ns))) ids.add(id);
      return [...ids].map(String).filter(Boolean).sort();
    },

    // ─── Agent-only slots ───────────────────────────────────────────────
    async getRecap(agent) {
      let v = tryParse(await redis("GET", k("agent", agent, "recap")));
      if (v == null && compat) v = await readLegacyDoc(redis, legacy("agent", agent, "recap"));
      return v ?? null;
    },
    async setRecap(agent, recap) {
      await redis("SET", k("agent", agent, "recap"), JSON.stringify(recap));
      await index("agent", agent);
    },
    async follows(agent) {
      const own = await readObject(redis, k("agent", agent, "follows"));
      if (!compat) return own;
      return { ...(await readObject(redis, legacy("agent", agent, "follows"))), ...own };
    },
    async follow(agent, ref, value) {
      await redis("HSET", k("agent", agent, "follows"), ref, JSON.stringify(value));
    },
    async unfollow(agent, ref) {
      await redis("HDEL", k("agent", agent, "follows"), ref);
      await bumpRev();
    },
    async addShift(agent, shift) {
      await redis("ZADD", k("agent", agent, "shifts"), shift.ts, stableJson(shift));
      // An auto Start writes no entry, so the shift itself puts the agent on the roster.
      await index("agent", agent);
    },
    async recentShifts(agent, n = 5) {
      const rows = parseZ(await redis("ZREVRANGE", k("agent", agent, "shifts"), 0, n - 1, "WITHSCORES"));
      return rows.map((r) => ({ ...tryParse(r.member), ts: r.score }));
    },

    // ─── Job-only slots ─────────────────────────────────────────────────
    async addJobSession(job, sessionId) {
      await redis("SADD", k("job", job, "sessions"), sessionId);
    },
    async jobSessions(job) {
      return redis("SMEMBERS", k("job", job, "sessions"));
    },

    // ─── Remove ─────────────────────────────────────────────────────────
    /**
     * Dry-run unless confirm. Only keys inside this space; never protected.
     * With `actor` (the agent calling logmem_remove / acmi_delete) the same
     * own-agent rule as every other agent write applies: another agent's
     * keys and the roster indexes are refused, and so is any log that holds
     * asks or decisions (agents can never delete those).
     */
    async remove(key, { confirm = false, actor } = {}) {
      const own = `lm:${space}:`;
      if (!String(key).startsWith(own)) {
        throw new Error(`refused: key must start with '${own}' (this space only)`);
      }
      if (PROTECTED.some((re) => re.test(key)) || isProtectedKey(key.replace(/^lm:[^:]+:/, "acmi:"))) {
        throw new Error(`refused: ${key} is protected and is never removed`);
      }
      const exists = Number(await redis("EXISTS", key)) === 1;
      const type = exists ? await typeOf(redis, key) : null;
      if (actor != null) {
        const rest = String(key).slice(own.length).split(":");
        if (rest[0] === "agent" && rest.length > 2 && rest[1] !== actor) {
          throw new Error(`refused: ${key} belongs to another agent (${rest[1]}); you (${actor}) can only remove your own agent's keys`);
        }
        if (rest.length === 2 && rest[1] === "list") throw new Error(`refused: ${key} is a roster index; agents can't remove it`);
        if (exists && type === "zset" && rest.at(-1) === "log") {
          const held = (await redis("ZRANGE", key, 0, -1)).some((m) => {
            const e = asEntry(tryParse(m));
            const k = e && typeof e === "object" ? normalizeKind(e.kind).kind : null;
            return k === "approval" || k === "decided";
          });
          if (held) throw new Error(`refused: ${key} holds asks or a signed decision; agents can never delete those`);
        }
      }
      if (!confirm) return { dry_run: true, key, exists, type, hint: "pass confirm=true to remove" };
      if (!exists) return { dry_run: false, key, removed: false, reason: "key did not exist" };
      const n = Number(await redis("DEL", key));
      if (n === 1) await bumpRev();
      return { dry_run: false, key, removed: n === 1, type };
    },
  };
  return store;
}
