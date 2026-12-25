'use client';

import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@clerk/nextjs';

const LAST_RENEWAL = 'lm-last-renewal';
const LOOP_MS = 10_000;

/** One renewal, then back. A second one within 10 s means renewal does not help, so sign in instead. */
export function RenewSession({ returnTo }: { returnTo: string }) {
  const router = useRouter();
  const { getToken } = useAuth();
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const signIn = `/sign-in?returnTo=${encodeURIComponent(returnTo)}`;
    void (async () => {
      let last = 0;
      try {
        last = Number(sessionStorage.getItem(LAST_RENEWAL)) || 0;
        sessionStorage.setItem(LAST_RENEWAL, String(Date.now()));
      } catch { /* storage blocked: the sign-in link stays on screen */ }
      const looping = Date.now() - last < LOOP_MS;
      const token = looping ? null : await getToken({ skipCache: true }).catch(() => null);
      router.replace(token ? returnTo : signIn);
    })();
  }, [getToken, returnTo, router]);

  return null;
}
