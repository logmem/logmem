'use client';

import { useEffect, useState } from 'react';
import { InboxUndoToast } from '../../../../../components/ui';

/** Copies text and says so. Render `toast` once on the screen. */
export function useCopy() {
  const [notice, setNotice] = useState<{ text: string; failed: boolean } | null>(null);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 6000);
    return () => clearTimeout(timer);
  }, [notice]);

  const copy = async (text: string, done: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setNotice({ text: done, failed: false });
    } catch {
      setNotice({ text: 'The browser blocked the copy.', failed: true });
    }
  };
  const toast = <InboxUndoToast open={Boolean(notice)} message={notice?.text ?? ''} status={notice?.failed ? 'error' : 'restored'} onUndo={() => {}} onDismiss={() => setNotice(null)} />;
  return { copy, toast };
}
