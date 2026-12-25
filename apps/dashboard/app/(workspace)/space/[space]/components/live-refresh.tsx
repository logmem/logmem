'use client';

// Keeps the open screen current. When the space version changes, router.refresh() fetches the new
// data and React merges it, so scroll, focus, open panels and typed text stay.
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@clerk/nextjs';
import { createLiveLoop, withTimeout } from '../../../../../lib/live-model.mjs';

export function LiveRefresh({ space, rev }: { space: string; rev: number }) {
  const router = useRouter();
  const { getToken } = useAuth();
  const [status, setStatus] = useState<'live' | 'reconnecting'>('live');
  // The loop starts once per space. It reads the newest values from here.
  const latest = useRef({ router, getToken, rev });
  useEffect(() => {
    latest.current = { router, getToken, rev };
  });

  useEffect(() => {
    const loop = createLiveLoop({
      rev: latest.current.rev,
      read: async () => {
        const res = await fetch(`/api/space/${encodeURIComponent(space)}/pulse`, {
          cache: 'no-store',
          redirect: 'manual',
          signal: AbortSignal.timeout(15_000),
        });
        // The access check answers with a redirect: signed out, or no longer a member.
        if (res.type === 'opaqueredirect') return { signedOut: true };
        if (!res.ok) throw new Error(`pulse ${res.status}`);
        return res.json();
      },
      renew: async () => Boolean(await withTimeout(latest.current.getToken({ skipCache: true }))),
      refresh: () => latest.current.router.refresh(),
      onStatus: setStatus,
      isHidden: () => document.hidden,
    });
    const wake = () => {
      if (!document.hidden) void loop.wake();
    };
    loop.start();
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('online', wake);
    return () => {
      loop.stop();
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('online', wake);
    };
  }, [space]);

  return (
    <p role="status" className={status === 'live' ? 'sr-only' : 'mb-4 text-xs text-[var(--text-muted)]'}>
      {status === 'live' ? '' : 'Reconnecting. This screen may be out of date.'}
    </p>
  );
}
