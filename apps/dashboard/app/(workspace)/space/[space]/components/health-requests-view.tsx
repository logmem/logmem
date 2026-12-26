'use client';

import Link from 'next/link';
import { useState } from 'react';
import { AgeBucketChips, AgentLogo, ROW_BUTTON, StatePanel } from '../../../../../components/ui';
import { filterRequests } from '../../../../../lib/health-model.mjs';
import { buildPrompt, relativeTime } from '../../../../../lib/inbox-model.mjs';
import type { HealthData, HealthRequest } from '../../../../../lib/server/health';
import { useCopy } from './use-copy';

const FIRST = 20;
type Filter = 'all' | 'overdue' | 'unindexed';

export function WaitingRequests({ space, requests, total, complete, dataErrors, now }: Pick<HealthData, 'requests' | 'total' | 'complete' | 'dataErrors'> & { space: string; now: number }) {
  const [filter, setFilter] = useState<Filter>('all');
  const [showAll, setShowAll] = useState(false);
  const { copy, toast } = useCopy();
  const shown = filterRequests(requests, filter) as HealthRequest[];
  const recent = shown.filter((r) => !r.old);
  const old = shown.filter((r) => r.old);
  const rows = (list: HealthRequest[]) => (
    <ul className="lm-soft lm-brief-panel lm-list lm-list-short">
      {list.map((r) => (
        <RequestRow key={r.key} r={r} now={now} onCopy={() => copy(buildPrompt({ id: r.key, request_trail: r.trail, from: r.from, to: r.to, where: r.where, summary: r.summary }), 'Prompt copied. Paste it to the agent.')} />
      ))}
    </ul>
  );

  return (
    <section aria-labelledby="health-requests" className="space-y-3.5 pt-3">
      {toast}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="health-requests" className="scroll-mt-16 font-heading text-[var(--text)]">Waiting requests</h2>
        <Link prefetch={false} href={`/space/${space}/inbox#inbox-agent-handoffs`} className="inline-flex min-h-[44px] items-center text-sm text-[var(--link)] hover:underline md:min-h-0">Answer in the Inbox</Link>
      </div>
      {!complete && <p className="text-[13px] text-[var(--text-muted)]">The request index of this space is not complete. This list also reads the agent logs, so it may miss a request.</p>}
      {requests.length === 0 ? (
        <StatePanel variant="empty" title="No requests wait for an answer." />
      ) : (
        <>
          <div className="lm-bar">
            <AgeBucketChips
              ariaLabel="Filter requests"
              value={filter}
              onChange={setFilter}
              options={([['all', 'All'], ['overdue', 'Overdue'], ['unindexed', 'Not indexed']] as Array<[Filter, string]>).map(([id, label]) => ({ id, label, count: id === 'all' ? requests.length : filterRequests(requests, id).length, alwaysEnabled: true }))}
            />
          </div>
          {total > requests.length && <p className="text-[13px] text-[var(--text-muted)]">The first {requests.length} of {total} are loaded, the most overdue first.</p>}
          {recent.length > 0 ? rows(showAll ? recent : recent.slice(0, FIRST)) : <StatePanel variant="empty" title={old.length ? 'No recent requests wait.' : 'No requests match this filter.'} detail={old.length ? 'Older ones are below.' : undefined} />}
          {recent.length > FIRST && (
            <button type="button" aria-expanded={showAll} onClick={() => setShowAll((v) => !v)} className="min-h-[44px] text-sm font-medium text-[var(--link)] hover:underline">
              {showAll ? `Show the first ${FIRST}` : `Show all ${recent.length}`}
            </button>
          )}
          {old.length > 0 && (
            <details>
              <summary className="inline-flex min-h-[44px] cursor-pointer items-center text-sm font-semibold text-[var(--text)]">Overdue by more than 2 days ({old.length})</summary>
              {rows(old)}
            </details>
          )}
        </>
      )}
      {dataErrors.length > 0 && (
        <p className="text-[13px] text-[var(--text-muted)]">Records with a problem: {dataErrors.map((e) => `${e.type} (${e.count})`).join(', ')}.</p>
      )}
    </section>
  );
}

function RequestRow({ r, now, onCopy }: { r: HealthRequest; now: number; onCopy: () => void }) {
  const link = 'inline-flex min-h-[44px] items-center text-[13px] font-medium md:min-h-[38px] text-[var(--link)] hover:underline';
  return (
    <li className="lm-item">
      <AgentLogo id={r.from} size="lg" />
      <details className="lm-item-main group">
        <summary className="cursor-pointer list-none space-y-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]">
          <span className="lm-item-title line-clamp-2 group-open:line-clamp-none">{r.summary}</span>
          <span className="lm-item-meta flex flex-wrap gap-x-2">
            <span className="break-all">{r.from} to {r.to}</span>
            <span>{r.type}</span>
            {r.createdAt && <span>sent {relativeTime(r.createdAt, now)}</span>}
            {r.overdue && <strong className="font-semibold text-[var(--danger)]">Overdue</strong>}
            {!r.indexed && <span>Not indexed</span>}
          </span>
        </summary>
        <div className="mt-3 space-y-2">
          <p className="text-[13px] text-[var(--text-muted)] break-all">
            Reply due {r.deadline ? new Date(r.deadline).toISOString().slice(0, 16).replace('T', ' ') + ' UTC' : 'not recorded'}
            {r.where && ` · ${r.where}`}
          </p>
          {!r.indexed && <p className="text-[13px] text-[var(--text-muted)]">This request comes from the agent log. The Inbox can settle it after the index is complete.</p>}
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={onCopy} className={ROW_BUTTON}>Copy prompt</button>
            {r.href && <Link prefetch={false} href={r.href} className={link}>Open the job</Link>}
            {r.agentHref && <Link prefetch={false} href={r.agentHref} className={link}>Open {r.to}</Link>}
          </div>
        </div>
      </details>
    </li>
  );
}
