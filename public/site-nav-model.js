// The site menu, written once. site-nav.js builds the header from it and test/site-nav.test.mjs checks every link.
import { AGENT_CLIENTS } from './app/agent-clients.js';

export const MENU = [
  { id: 'how', label: 'How it works', href: '/#network' },
  { id: 'control', label: 'Your control', href: '/#privacy' },
  {
    id: 'agents', label: 'Agent setup', href: '/agents',
    sub: [
      { label: 'All clients', href: '/agents' },
      ...Object.entries(AGENT_CLIENTS).map(([id, c]) => ({ label: c.name, href: '/agents/' + id })),
      { label: 'Connect guide', href: '/connect' },
    ],
  },
  { id: 'pricing', label: 'Pricing', href: '/pricing' },
  { id: 'signin', label: 'Sign in', href: '/app' },
];
// The homepage menu follows the page. Agent setup, pricing and self-hosting are in the footer.
export const HOME_MENU = [
  { id: 'examples', label: 'Use cases', href: '/#examples' },
  { id: 'how', label: 'How it works', href: '/#network' },
  { id: 'setup', label: 'Set up', href: '/#connect' },
  { id: 'control', label: 'Your control', href: '/#privacy' },
  { id: 'signin', label: 'Sign in', href: '/app' },
];
export const CTA = { label: 'Get early access', href: '/#early-access' };
export const SECONDARY_CTA = { label: 'Self-host free', href: '/start' };
/** A sub list longer than this opens in two columns on a wide screen. */
export const WIDE_AFTER = 6;
