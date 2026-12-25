// Pure rules for the Recall page: search the logs by words.
import { shortName } from './inbox-model.mjs';

export const RECALL_LIMIT = 100;
export const MAX_QUERY = 200;

/** The query of the page address, trimmed to what the server reads. */
export function cleanQuery(raw) {
  return typeof raw === 'string' ? raw.trim().slice(0, MAX_QUERY) : '';
}

/** The server reads words of two or more letters a to z or digits. Without one it searches nothing. */
export function canSearch(query) {
  return /[a-z0-9]{2}/.test(String(query ?? '').toLowerCase());
}

const words = (v) => String(v ?? '').toLowerCase().split(/[^\p{L}\p{N}_]+/u).filter((w) => w.length > 1);

/** Split a text into parts, with the words of the query marked. */
export function highlight(value, query) {
  const text = String(value ?? '');
  // The longest word first, so "deployment" is not cut at "deploy".
  const terms = [...new Set(words(query))].sort((a, b) => b.length - a.length);
  if (!text || !terms.length) return text ? [{ text, hit: false }] : [];
  // Terms hold letters, digits and _ only, so nothing needs an escape.
  return text.split(new RegExp(`(${terms.join('|')})`, 'giu')).map((part, i) => ({ text: part, hit: i % 2 === 1 })).filter((p) => p.text);
}

const PAGE = { channel: 'knowledge', job: 'work', agent: 'agents' };

/** The page of the log that holds the entry. A channel opens at the entry itself. */
export function logHref(space, from, ts) {
  const m = /^(channel|job|agent):(.+)$/.exec(String(from ?? ''));
  if (!m) return null;
  const base = `/space/${space}/${PAGE[m[1]]}/${encodeURIComponent(m[2])}`;
  return m[1] === 'channel' && Number(ts) > 0 ? `${base}?before=${Math.trunc(Number(ts))}#channel-log` : base;
}

/** One row for each entry, in the order of the server. An entry that sits in more logs names each of them. */
export function buildRecall(view, space) {
  const rows = new Map();
  for (const r of Array.isArray(view?.results) ? view.results : []) {
    if (!r || typeof r !== 'object') continue;
    const ts = Number(r.ts) || 0;
    const from = String(r.from ?? '');
    const key = JSON.stringify([r.trail ?? '', ts, r.kind ?? '', r.summary ?? '']);
    const place = { label: from.startsWith('channel:') ? `#${from.slice(8)}` : shortName(from), href: logHref(space, from, ts) };
    if (rows.has(key)) {
      rows.get(key).places.push(place);
      continue;
    }
    rows.set(key, {
      key,
      ts,
      kind: r.kind ? String(r.kind) : 'memo',
      summary: String(r.summary || '(no summary)'),
      trail: r.trail ? String(r.trail) : null,
      places: [place],
      // Recall reads words only. It does not check who made a decision.
      unchecked: r.kind === 'decided',
    });
  }
  return { rows: [...rows.values()], missed: Array.isArray(view?.read_warnings) ? view.read_warnings.length : 0 };
}
