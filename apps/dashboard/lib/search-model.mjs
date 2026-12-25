// Pure rules for the quick search: jump to a job, agent, plan or page.
import { SPACE_PAGES } from './server/routes.mjs';

export const SEARCH_LIMIT = 12;

const LABELS = {
  today: 'Brief', inbox: 'Inbox', decisions: 'Decisions', chat: 'Chat', schedule: 'Schedule', work: 'Work', plans: 'Plans',
  agents: 'Agents', activity: 'Activity', recall: 'Recall', health: 'Health', knowledge: 'Knowledge', access: 'Agent access',
};

/** Every page of the space that has a name here. */
export function pageItems(space) {
  return [...SPACE_PAGES.filter((p) => LABELS[p]).map((p) => [LABELS[p], p]), ['Space settings', 'settings']]
    .map(([label, page]) => ({ kind: 'Page', label, sub: '', href: `/space/${space}/${page}` }));
}

/**
 * The items that hold every word. An item whose name starts with the query is first, then one with a word that starts with it.
 * An empty query gives the pages only.
 */
export function findItems(items, query) {
  const q = String(query ?? '').trim().toLowerCase();
  if (!q) return items.filter((i) => i.kind === 'Page');
  const words = q.split(/\s+/);
  const rank = ({ label }) => {
    const l = label.toLowerCase();
    if (l.startsWith(q)) return 0;
    if (l.split(/[^\p{L}\p{N}]+/u).some((w) => w.startsWith(words[0]))) return 1;
    return 2;
  };
  return items
    .filter((i) => { const hay = `${i.label} ${i.sub} ${i.kind}`.toLowerCase(); return words.every((w) => hay.includes(w)); })
    .map((item) => ({ item, at: rank(item) }))
    .sort((a, b) => a.at - b.at)
    .map((r) => r.item);
}

/**
 * The rows on screen: matches, then "show all" when some are hidden, then the search of the logs.
 * `keep` is the key of the picked row. It stays on screen when better matches arrive.
 */
export function searchRows(items, query, { space, showAll = false, keep = '' }) {
  const found = findItems(items, query);
  const q = String(query ?? '').trim();
  if (!q) return found.map((i) => ({ ...i, key: i.href }));
  const rows = found.filter((i, n) => showAll || n < SEARCH_LIMIT || i.href === keep).map((i) => ({ ...i, key: i.href }));
  if (rows.length < found.length) rows.push({ key: 'more', kind: 'More', label: `Show all ${found.length} matches`, sub: '', href: null });
  if (SPACE_PAGES.includes('recall')) rows.push({ key: 'recall', kind: 'Recall', label: `Search the logs for “${q}”`, sub: '', href: `/space/${space}/recall?q=${encodeURIComponent(q)}` });
  return rows;
}
