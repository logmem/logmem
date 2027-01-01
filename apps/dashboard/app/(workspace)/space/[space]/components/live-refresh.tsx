'use client';

// Keeps the open screen current. When the space version changes, useRefresh() fetches the new
// data and React merges it, so scroll, focus, open panels and typed text stay.
import { useEffect, useRef, useState, useTransition } from 'react';
import { usePathname } from 'next/navigation';
import { useAuth } from '@clerk/nextjs';
import { usePageChange } from './page-change';
import { useRefresh } from './use-refresh';
import { createLiveLoop, withTimeout } from '../../../../../lib/live-model.mjs';

/** What counts as use of the page. */
const USE = ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchmove'] as const;

/** Settings copies its data once and Chat shows none, so a refresh there changes nothing on screen.
 *  Recall reads every log, so it searches only when a person asks. The walkthrough pages hold typed text,
 *  and a refresh that cannot read the job or the task would close them. */
const STILL_PAGE = /^\/space\/[^/]+\/(settings|chat|recall|work\/[^/]+\/walkthrough|tasks\/[^/]+\/(edit|walk))$/;

export function LiveRefresh({ space, rev }: { space: string; rev: number }) {
  const refresh = useRefresh();
  const opening = Boolean(usePageChange().change);
  const { getToken } = useAuth();
  const [status, setStatus] = useState<'live' | 'reconnecting' | 'outdated'>('live');
  const pathname = usePathname();
  const [refreshing, startRefresh] = useTransition();
  // The loop starts once per space. It reads the newest values from here.
  const latest = useRef({ refresh, getToken, rev, pathname, refreshing, opening });
  useEffect(() => {
    latest.current = { refresh, getToken, rev, pathname, refreshing, opening };
  });

  useEffect(() => {
    const loop = createLiveLoop({
      rev: latest.current.rev,
      build: process.env.NEXT_PUBLIC_LOGMEM_BUILD,
      read: async () => {
        const res = await fetch(`/api/space/${encodeURIComponent(space)}/pulse`, {
          cache: 'no-store',
          redirect: 'manual',
          signal: AbortSignal.timeout(15_000),
        });
        // The access check answers with a redirect: signed out, or no longer a member.
        if (res.type === 'opaqueredirect') return { signedOut: true };
        if (res.status === 403 && (await res.json()).error === 'account_suspended') return { refused: true };
        if (!res.ok) throw new Error(`pulse ${res.status}`);
        return res.json();
      },
      renew: async () => Boolean(await withTimeout(latest.current.getToken({ skipCache: true }))),
      refresh: () => startRefresh(() => latest.current.refresh('live')),
      onStatus: setStatus,
      isHidden: () => document.hidden,
      isRefreshing: () => latest.current.refreshing,
      isOpening: () => latest.current.opening,
      isStill: () => STILL_PAGE.test(latest.current.pathname ?? ''),
    });
    const wake = () => {
      if (!document.hidden) void loop.wake();
    };
    // Listeners only note the time. Passive, so they never hold up a scroll.
    const used = () => loop.touch();
    for (const type of USE) window.addEventListener(type, used, { passive: true });
    loop.start();
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('online', wake);
    return () => {
      loop.stop();
      for (const type of USE) window.removeEventListener(type, used);
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('online', wake);
    };
  }, [space]);

  // A page that says "Live" stops saying it when this screen no longer updates.
  useEffect(() => {
    document.documentElement.dataset.live = status;
    return () => {
      delete document.documentElement.dataset.live;
    };
  }, [status]);

  return (
    <p role="status" className={status === 'live' ? 'sr-only' : 'mb-4 text-xs text-[var(--text-muted)]'}>
      {status === 'reconnecting' ? 'Reconnecting. This screen may be out of date.' : null}
      {status === 'outdated' ? (
        <>
          A new version of LogMem is ready. This screen no longer updates.{' '}
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex min-h-[44px] items-center font-medium text-[var(--link)] underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]"
          >
            Reload
          </button>
        </>
      ) : null}
    </p>
  );
}
