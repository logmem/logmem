'use client';

import { useSyncExternalStore, type ReactNode } from 'react';

const never = () => () => {};

/**
 * Shows its content only after React has started in the browser.
 * The server sends nothing for a Clerk form or account button. When Clerk is ready before React starts, the first
 * paint in the browser would have an element that the server did not send. React then draws the whole page again
 * (error 418).
 */
export function AfterStart({ children }: { children: ReactNode }) {
  return useSyncExternalStore(never, () => true, () => false) ? children : null;
}
