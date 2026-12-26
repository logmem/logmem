'use client';

// Sends one space action, then refreshes the open screen in place.
import { useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@clerk/nextjs';
import { ActionError, sendAction } from '../../../../../lib/actions-model.mjs';
import { withTimeout } from '../../../../../lib/live-model.mjs';

export type SpaceActionResult = { ok: true; data: any } | { ok: false; error: string; code: string; status: number; unknown: boolean };
export type RunSpaceAction = (
  op: string,
  fields?: Record<string, unknown>,
  /** Set refresh to false for one of many, then refresh once at the end. */
  opts?: { refresh?: boolean },
) => Promise<SpaceActionResult>;

export function useSpaceAction(space: string): RunSpaceAction {
  const router = useRouter();
  const { getToken } = useAuth();
  return useCallback(
    async (op, fields = {}, { refresh = true } = {}) => {
      try {
        const data = await sendAction(space, op, fields, {
          renew: async () => {
            await withTimeout(getToken({ skipCache: true }));
          },
        });
        if (refresh) router.refresh();
        return { ok: true, data };
      } catch (e) {
        const known = e instanceof ActionError ? e : new ActionError('LogMem had a problem. Try again.');
        // Another person may have answered first, or the write may be saved. Show the current state.
        if (refresh && (known.status === 409 || known.status >= 500 || known.unknown)) router.refresh();
        return { ok: false, error: known.message, code: known.code, status: known.status, unknown: known.unknown };
      }
    },
    [getToken, router, space],
  );
}
