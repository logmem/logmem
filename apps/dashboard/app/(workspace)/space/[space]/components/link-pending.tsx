'use client';

import { useLinkStatus } from 'next/link';

/** A dot inside a nav link while its page loads. The old page stays on screen, so the click needs an answer. */
export function LinkPending({ className = '' }: { className?: string }) {
  const { pending } = useLinkStatus();
  return (
    <span
      aria-hidden="true"
      data-pending={pending || undefined}
      className={`h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--brand)] transition-opacity duration-[var(--duration-fast)] motion-safe:data-pending:animate-pulse ${
        pending ? 'opacity-100' : 'opacity-0'
      } ${className}`}
    />
  );
}
