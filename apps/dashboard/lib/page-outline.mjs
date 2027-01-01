// What a click means, and which outline the next page gets. No React and no DOM, so a test can run it.
import { pagePattern } from './analytics-path.mjs';

/** After this time the outline says that the page still loads. */
export const OUTLINE_SLOW_MS = 8000;

/**
 * The first shape and the title of each page of a space. A record has no title here: only its page knows it.
 * `sub` is the sentence below the title where it never changes. `act` keeps the place of the main button.
 * `lines` is how many lines the sentence takes on a phone. `logo` keeps the place of a picture beside the title.
 */
const PAGES = {
  today: { kind: 'brief', title: '' },
  inbox: { kind: 'list', title: 'Inbox', act: true, lines: 2 },
  activity: { kind: 'list', title: 'Activity', act: true, sub: 'Every step your agents saved, newest first. LogMem never rewrites what an agent wrote.' },
  work: { kind: 'list', title: 'Work', act: true },
  plans: { kind: 'list', title: 'Plans', lines: 2 },
  knowledge: { kind: 'list', title: 'Knowledge', lines: 2 },
  decisions: { kind: 'list', title: 'Decisions', sub: 'An agent that asks stops and waits here. Your answer goes to the log. Approval permits the action. It does not show that the action is done.' },
  recall: { kind: 'list', title: 'Recall', sub: 'Finds entries by their words in the channel, job and agent logs. The best match is first.' },
  settings: { kind: 'list', title: 'Space settings', lines: 2 },
  schedule: { kind: 'plain', title: 'Schedule' },
  agents: { kind: 'tiles', title: 'Agents', act: true, lines: 3 },
  health: { kind: 'tiles', title: 'Health', lines: 2 },
  access: { kind: 'form', title: 'Agent access', sub: 'The keys and apps that can use this space.' },
  chat: { kind: 'chat', title: 'Chat', lines: 2 },
  'agents/[agent]': { kind: 'record', title: '', logo: true },
  'decisions/[trail]': { kind: 'record', title: '' },
  'knowledge/[channel]': { kind: 'record', title: '' },
  'plans/[plan]': { kind: 'record', title: '' },
  'requests/[id]': { kind: 'record', title: '' },
  'tasks/[trail]': { kind: 'record', title: '' },
  'tasks/[trail]/edit': { kind: 'form', title: '' },
  'work/[job]': { kind: 'record', title: '' },
  'work/[job]/walkthrough': { kind: 'form', title: '' },
};
const PREFIX = '/space/[space]/';
const pathOf = (address) => address.split(/[?#]/)[0];

/** The outline of a page, or null for a page that has none. */
export function outlineOf(address) {
  const pattern = pagePattern(pathOf(address));
  return (pattern.startsWith(PREFIX) && PAGES[pattern.slice(PREFIX.length)]) || null;
}

/** One spelling for each address, so two forms of the same search are equal. A fragment does not count. */
export function addressOf(pathname, search = '') {
  const query = new URLSearchParams(search).toString();
  return query ? `${pathname}?${query}` : pathname;
}

/** What a move from one address to another does. Both come from addressOf(). */
export function changeOf(from, to) {
  if (from === to) return null;
  return pathOf(from) === pathOf(to) ? 'same-page' : 'page';
}
