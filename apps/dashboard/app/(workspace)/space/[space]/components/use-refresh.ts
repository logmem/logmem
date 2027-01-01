'use client';

// Gets the new data of the open page, and keeps the scroll place.
import { useCallback, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useLiveHold } from '../../../../../components/ui/live-list';
import { usePageChange } from './page-change';

/** Work writes its filters to the address without a request, so Next.js still holds the old address. The answer
 *  to router.refresh() then does not match, and Next.js opens the page again and scrolls to the top. */
const WRITES_ADDRESS = /^\/space\/[^/]+\/work$/;

/** `by` says who asked. What a person asked for shows at once, and what the live loop brings can wait. */
export function useRefresh(): (by?: 'person' | 'live') => void {
  const router = useRouter();
  const { change } = usePageChange();
  const { byPerson } = useLiveHold();
  const latest = useRef({ router, change, byPerson });
  useEffect(() => {
    latest.current = { router, change, byPerson };
  });
  return useCallback((by = 'person') => {
    const { router: r, change: opening, byPerson: own } = latest.current;
    const { pathname, search } = window.location;
    // While another page opens, replace() would cancel it.
    const read = () => {
      if (!opening && WRITES_ADDRESS.test(pathname)) r.replace(pathname + search, { scroll: false });
      else r.refresh();
    };
    if (by === 'person') own(read);
    else read();
  }, []);
}
