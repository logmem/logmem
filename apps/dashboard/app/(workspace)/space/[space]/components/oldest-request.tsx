import Link from 'next/link';
import { AgentLogo } from '../../../../../components/ui';
import { whoLabel } from '../../../../../lib/inbox-model.mjs';
import { requestHref } from '../../../../../lib/request-model.mjs';

export interface OldestRequestData {
  id: string; source: string | null; where: string | null; from: string | null; to: string | null;
  title: string; due: string; tone: string | null; opened: string | null;
}

/** The request that waits longest: who asked whom, when an answer was due, and a link to it. */
export function OldestRequest({ space, person, request, empty, link }: { space: string; person: string; request: OldestRequestData | null; empty: string; link?: React.ReactNode }) {
  const who = (ref: string | null) => whoLabel(ref, person) ?? 'unknown';
  return (
    <section aria-labelledby="request-h" className="lm-soft lm-brief-panel">
      <div className="lm-brief-head"><h2 id="request-h" className="font-heading text-[var(--text)]">Oldest open request</h2>{link}</div>
      {request ? (
        <div className="space-y-2.5">
          <p className="lm-route"><AgentLogo id={request.from} /><span>{who(request.from)}</span><i aria-hidden="true" /><span className="sr-only">to</span><AgentLogo id={request.to} /><span>{who(request.to)}</span></p>
          <Link href={requestHref(space, request).replace(/#comments$/, '')} className="block rounded-[var(--radius-sm)] text-base font-semibold text-[var(--text)] [overflow-wrap:anywhere] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]">{request.title}</Link>
          <p className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]"><span className="lm-due" data-tone={request.tone ?? undefined}>{request.due}</span>{request.opened}</p>
        </div>
      ) : <p className="text-sm text-[var(--text-muted)]">{empty}</p>}
    </section>
  );
}
