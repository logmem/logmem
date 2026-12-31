// What a click means, and which outline the next page gets. No React and no DOM, so a test can run it.
import { pagePattern } from './analytics-path.mjs';

/** After this time the outline says that the page still loads. */
export const OUTLINE_SLOW_MS = 8000;

/** The first shape and the title of each page of a space. A record has no title here: only its page knows it. */
const PAGES = {
  today: ['brief', ''],
  inbox: ['list', 'Inbox'],
  activity: ['list', 'Activity'],
  work: ['list', 'Work'],
  decisions: ['list', 'Decisions'],
  recall: ['list', 'Recall'],
  schedule: ['list', 'Schedule'],
  agents: ['tiles', 'Agents'],
  health: ['tiles', 'Health'],
  plans: ['tiles', 'Plans'],
  knowledge: ['tiles', 'Knowledge'],
  access: ['form', 'Agent access'],
  settings: ['form', 'Space settings'],
  chat: ['chat', 'Chat'],
  'agents/[agent]': ['record', ''],
  'decisions/[trail]': ['record', ''],
  'knowledge/[channel]': ['record', ''],
  'plans/[plan]': ['record', ''],
  'requests/[id]': ['record', ''],
  'tasks/[trail]': ['record', ''],
  'tasks/[trail]/edit': ['form', ''],
  'work/[job]': ['record', ''],
  'work/[job]/walkthrough': ['form', ''],
};
const PREFIX = '/space/[space]/';
const pathOf = (address) => address.split(/[?#]/)[0];

/** The outline of a page, or null for a page that has none. */
export function outlineOf(address) {
  const pattern = pagePattern(pathOf(address));
  const page = pattern.startsWith(PREFIX) ? PAGES[pattern.slice(PREFIX.length)] : undefined;
  return page ? { kind: page[0], title: page[1] } : null;
}

/** What a move from one address to another does. Both are the path with its search. */
export function changeOf(from, to) {
  if (from === to) return null;
  return pathOf(from) === pathOf(to) ? 'same-page' : 'page';
}
