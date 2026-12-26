'use client';

import Link from 'next/link';
import { useState } from 'react';
import { StatePanel } from '../../../../../components/ui';
import { filterRequests } from '../../../../../lib/health-model.mjs';
import { buildPrompt, relativeTime } from '../../../../../lib/inbox-model.mjs';
import type { HealthData, HealthRequest } from '../../../../../lib/server/health';
import { ACTION_BUTTON } from './action-button';
import { FilterPills } from './filter-pills';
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
    <ul className="divide-y divide-[var(--border)] rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)]">
      {list.map((r) => (
        <RequestRow key={r.key} r={r} now={now} onCopy={() => copy(buildPrompt({ id: r.key, request_trail: r.trail, from: r.from, to: r.to, where: r.where, summary: r.summary }), 'Prompt copied. Paste it to the agent.')} />
      ))}
    </ul>
  );

  return (
    <section aria-labelledby="health-requests" className="space-y-3">
      {toast}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="health-requests" className="scroll-mt-16 font-heading text-base font-semibold text-[var(--text)]">Waiting requests</h2>
        <Link prefetch={false} href={`/space/${space}/inbox#inbox-agent-handoffs`} className="text-sm text-[var(--link)] hover:underline">Answer in the Inbox</Link>
      </div>
      {!complete && <p className="text-xs text-[var(--text-muted)]">The request index of this space is not complete. This list also reads the agent logs, so it may miss a request.</p>}
      {requests.length === 0 ? (
        <StatePanel variant="empty" title="No requests wait for an answer." />
      ) : (
        <>
          <FilterPills
            label="Filter requests"
            value={filter}
            onChange={setFilter}
            options={[
              ['all', 'All', requests.length],
              ['overdue', 'Overdue', filterRequests(requests, 'overdue').length],
              ['unindexed', 'Not indexed', filterRequests(requests, 'unindexed').length],
            ]}
          />
          {total > requests.length && <p className="text-xs text-[var(--text-muted)]">The first {requests.length} of {total} are loaded, the most overdue first.</p>}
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
        <p className="text-xs text-[var(--text-muted)]">Records with a problem: {dataErrors.map((e) => `${e.type} (${e.count})`).join(', ')}.</p>
      )}
    </section>
  );
}

function RequestRow({ r, now, onCopy }: { r: HealthRequest; now: number; onCopy: () => void }) {
  const link = 'text-xs font-medium text-[var(--link)] hover:underline';
  return (
    <li>
      <details className="group px-4 py-3">
        <summary className="cursor-pointer list-none space-y-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]">
          <span className="line-clamp-2 text-sm font-medium text-[var(--text)] break-words group-open:line-clamp-none">{r.summary}</span>
          <span className="flex flex-wrap gap-x-2 text-xs text-[var(--text-muted)]">
            <span className="break-all">{r.from} to {r.to}</span>
            <span>{r.type}</span>
            {r.createdAt && <span>sent {relativeTime(r.createdAt, now)}</span>}
            {r.overdue && <strong className="font-semibold text-[var(--danger)]">Overdue</strong>}
            {!r.indexed && <span>Not indexed</span>}
          </span>
        </summary>
        <div className="mt-3 space-y-2">
          <p className="text-xs text-[var(--text-muted)] break-all">
            Reply due {r.deadline ? new Date(r.deadline).toISOString().slice(0, 16).replace('T', ' ') + ' UTC' : 'not recorded'}
            {r.where && ` · ${r.where}`}
          </p>
          {!r.indexed && <p className="text-xs text-[var(--text-muted)]">This request comes from the agent log. The Inbox can settle it after the index is complete.</p>}
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={onCopy} className={ACTION_BUTTON}>Copy prompt</button>
            {r.href && <Link prefetch={false} href={r.href} className={link}>Open the job</Link>}
            {r.agentHref && <Link prefetch={false} href={r.agentHref} className={link}>Open {r.to}</Link>}
          </div>
        </div>
      </details>
    </li>
  );
}
