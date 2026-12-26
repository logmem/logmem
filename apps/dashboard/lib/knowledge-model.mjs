// Pure rules for the Knowledge pages: the channel list, and the Fleet truth board.
// The board only shows what its runner wrote. It never changes a tag and never hides a row.
import { SECTIONS, STATUSES, scrubSecrets } from '../../../src/fleet-truth/schema.mjs';
import { countWord, shortName } from './inbox-model.mjs';

export const BOARD_CHANNEL = 'fleet-truth';
const BOARD_SCHEMA = 'fleet-truth/v1';
/** The refresh window of the collector (FRESHNESS_MS in src/fleet-truth/build.mjs). */
const FRESH_MS = 36 * 3600e3;
const SECTION_LABEL = { lanes: 'Plans' };
const SLOT_LABEL = { morning: 'Morning refresh', midday: 'Midday refresh', closeout: 'Closeout refresh', manual: 'Manual refresh' };

const text = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);
const isObj = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const time = (v) => {
  const ms = Date.parse(v);
  return Number.isFinite(ms) ? ms : null;
};

/** Channels, the one with the newest entry first. */
export function buildChannels(channels) {
  return (Array.isArray(channels) ? channels : [])
    .map((c) => ({
      id: String(c.id),
      board: c.id === BOARD_CHANNEL,
      // This list cannot verify a decision, so it does not repeat one.
      summary: c.last?.kind === 'decided' ? 'A decision. Open the channel to read it.' : text(c.last?.summary),
      by: c.last?.by ? shortName(c.last.by) : null,
      at: Number(c.last?.ts) || 0,
    }))
    .sort((a, b) => b.at - a.at || a.id.localeCompare(b.id));
}

function toFact(raw) {
  const f = isObj(raw) ? raw : {};
  const status = text(f.status);
  const known = STATUSES.has(status);
  const source = text(f.source);
  return {
    claim: text(f.claim) ?? 'No claim text recorded',
    status: known ? status : 'unknown',
    // A tag this page does not know is shown as written.
    label: known || !status ? null : status,
    seenAt: time(f.observed_at),
    source,
    sourceHref: source && /^https:\/\/\S+$/i.test(source) && !source.includes('[REDACTED]') ? source : null,
    verifiedBy: text(f.verified_by),
  };
}

/** The Now of the Fleet truth channel as a board. Null when no board was written yet. */
export function buildBoard(rawNow, nowMs = Date.now()) {
  if (!isObj(rawNow) || !Object.keys(rawNow).length) return null;
  // The runner may write a key or an address by mistake, so secrets go before anything is shown.
  const now = scrubSecrets(rawNow);
  const board = isObj(now.board) ? now.board : now;
  const field = (name) => text(board[name]) ?? text(now[name]);
  const schema = field('schema');
  if (schema !== BOARD_SCHEMA) return { readable: false, schema: schema ?? 'not recorded' };
  const refreshedAt = time(field('refreshed_at'));
  const slot = field('slot');
  return {
    readable: true,
    refreshedAt,
    // No refresh time also counts as stale.
    stale: refreshedAt === null || nowMs - refreshedAt > FRESH_MS,
    slot: slot && (Object.hasOwn(SLOT_LABEL, slot) ? SLOT_LABEL[slot] : `${slot} refresh`),
    runner: field('runner'),
    trail: field('trail'),
    summary: text(now.summary) ?? text(board.summary),
    sections: SECTIONS.map((id) => ({
      id,
      label: SECTION_LABEL[id] ?? id[0].toUpperCase() + id.slice(1),
      facts: (Array.isArray(board[id]?.items) ? board[id].items : []).map(toFact),
    })),
  };
}

/** Text a person can paste in a note to report a wrong row. It writes nothing. */
export function correctionText(fact, trail) {
  return [
    `Proposed correction for channel:${BOARD_CHANNEL}${trail ? ` (${trail})` : ''}`,
    `Claim: ${fact.claim}`,
    `Shown as: ${fact.label ?? fact.status}${fact.source ? `, source ${fact.source}` : ''}`,
    'What is wrong: ',
    'Evidence: ',
    'Source: ',
  ].join('\n');
}

/** The sentence under the title of Knowledge. Data that could not be read is left out, and never counts as zero. */
export function knowledgeSentence({ channels, decisions }) {
  const parts = [];
  if (channels) parts.push(`${countWord(channels.length)} ${channels.length === 1 ? 'channel' : 'channels'}.`);
  if (decisions) parts.push(`${countWord(decisions.waiting)} ${decisions.waiting === 1 ? 'decision waits' : 'decisions wait'} for an answer.`);
  return parts.join(' ') || 'What this space decided, and the channels where agents share notes.';
}
