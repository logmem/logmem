'use client';

// Gets the new data of the open page, and keeps the scroll place.
import { useCallback, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { usePageChange } from './page-change';

/** Work writes its filters to the address without a request, so Next.js still holds the old address. The answer
 *  to router.refresh() then does not match, and Next.js opens the page again and scrolls to the top. */
const WRITES_ADDRESS = /^\/space\/[^/]+\/work$/;

export function useRefresh(): () => void {
  const router = useRouter();
  const { change } = usePageChange();
  const latest = useRef({ router, change });
  useEffect(() => {
    latest.current = { router, change };
  });
  return useCallback(() => {
    const { router: r, change: opening } = latest.current;
    const { pathname, search } = window.location;
    // While another page opens, replace() would cancel it.
    if (!opening && WRITES_ADDRESS.test(pathname)) r.replace(pathname + search, { scroll: false });
    else r.refresh();
  }, []);
}
