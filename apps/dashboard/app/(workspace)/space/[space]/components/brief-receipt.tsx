'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Check, X } from 'lucide-react';
import { readReceipt, receiptKey } from '../../../../../lib/brief-model.mjs';

/** Confirms the answer this person just saved, until they close it or close the tab. */
export function BriefReceipt({ space }: { space: string }) {
  const [receipt, setReceipt] = useState<ReturnType<typeof readReceipt>>(null);
  useEffect(() => {
    try {
      setReceipt(readReceipt(sessionStorage.getItem(receiptKey(space))));
    } catch {
      // Storage is off, so there is nothing to confirm.
    }
  }, [space]);
  if (!receipt) return null;
  const close = () => {
    try {
      sessionStorage.removeItem(receiptKey(space));
    } catch {
      // It stays closed until the next load.
    }
    setReceipt(null);
  };
  return (
    <div className="lm-status-strip" data-tone={receipt.verdict === 'approve' ? 'success' : 'info'} role="status">
      <span className="lm-status-strip-text"><Check aria-hidden="true" className="mr-2 inline size-4" /><strong>{receipt.title}</strong> {receipt.summary}</span>
      <div className="lm-status-strip-actions">
        <Link href={`/space/${space}/decisions/${encodeURIComponent(receipt.trail)}`} className="lm-status-strip-btn">View</Link>
        <button type="button" onClick={close} aria-label="Dismiss this notice" className="lm-status-strip-btn"><X className="size-3.5" aria-hidden="true" /></button>
      </div>
    </div>
  );
}
