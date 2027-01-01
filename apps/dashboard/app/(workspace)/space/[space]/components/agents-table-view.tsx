'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Search } from 'lucide-react';
import { AgeBucketChips, AgentLogo, CopyId, LiveList, ROW_BUTTON, StatePanel } from '../../../../../components/ui';
import { AGENT_FILTERS, agentStatus, filterAgents } from '../../../../../lib/agents-model.mjs';
import { relativeTime, shortName } from '../../../../../lib/inbox-model.mjs';
import type { AgentRow } from '../../../../../lib/server/agents';

const FOCUS =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]';
const CELL = 'px-4 py-3.5 align-middle';

export function AgentsTableView({ space, agents, now }: { space: string; agents: AgentRow[]; now: number }) {
  const [view, setView] = useState<'cards' | 'table'>('cards');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');

  if (agents.length === 0) {
    return (
      <StatePanel
        variant="empty"
        title="No agents have written to this space yet."
        detail="Connect an agent and call logmem_start to register its shift here."
      />
    );
  }

  const base = `/space/${encodeURIComponent(space)}`;
  const shown = filterAgents(agents, { filter, query }) as AgentRow[];
  const options = AGENT_FILTERS.map(([id, label]) => ({
    id: String(id),
    label: String(label),
    count: filterAgents(agents, { filter: String(id) }).length,
    alwaysEnabled: id === 'all',
  }));
  const list = { ids: shown.map((a) => a.id), at: now, view: `${filter}|${query}` };
  const about = (a: AgentRow) => (a.surface ? `via ${a.surface}` : a.role || `agent:${a.id}`);

  return (
    <>
      <div className="lm-bar">
        <AgeBucketChips options={options} value={filter} onChange={setFilter} ariaLabel="Filter agents" at={now} />
        <label className="lm-bar-search">
          <Search aria-hidden="true" className="size-4 shrink-0" />
          <span className="sr-only">Search agents</span>
          <input id="next-agents-search" type="search" placeholder="Search agents" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <div role="group" aria-label="Roster layout" className="lm-brief-switch" data-size="lg">
          <button type="button" aria-pressed={view === 'cards'} onClick={() => setView('cards')}>Roster</button>
          <button type="button" aria-pressed={view === 'table'} onClick={() => setView('table')}>Table</button>
        </div>
      </div>

      {shown.length === 0 ? (
        <StatePanel variant="empty" title="No agents match." detail="Clear the search or pick All." />
      ) : view === 'cards' ? (
        <LiveList {...list} at={now} aria-label="Agent roster" className="lm-agent-grid">
          {shown.map((a) => {
            const status = agentStatus(a);
            return (
              <li key={a.id} className="lm-soft lm-agent-card">
                <div className="flex items-start gap-3.5">
                  <AgentLogo id={a.id} size="xl" />
                  <div className="min-w-0 flex-1">
                    <h2><Link prefetch={false} href={`${base}/agents/${encodeURIComponent(a.id)}`} className="lm-open-all"><span data-title={`${base}/agents/${encodeURIComponent(a.id)}`} className="lm-marked">{a.name}</span></Link></h2>
                    <p className="mt-0.5 text-xs text-[var(--text-muted)] break-words">{[a.lastTs ? `updated ${relativeTime(a.lastTs, now)}` : null, about(a)].filter(Boolean).join(' · ')}</p>
                  </div>
                  <span className="lm-presence-dot shrink-0 pt-1 text-[13px]" data-state={status.state}>{status.label}</span>
                </div>
                <p className="line-clamp-3 text-[15px] leading-snug text-[var(--text)] break-words">
                  {a.doing || (a.recapSummary ? <><span className="text-[var(--text-muted)]">Last recap: </span>{a.recapSummary}</> : <span className="text-[var(--text-muted)]">No work or recap recorded yet.</span>)}
                </p>
                <div className="lm-agent-card-foot">
                  {a.job ? <span className="min-w-0 break-words">On <Link prefetch={false} href={`${base}/work/${encodeURIComponent(shortName(a.job))}`} className={`text-[var(--link)] hover:underline ${FOCUS}`}>{shortName(a.job)}</Link></span> : <span>No open job</span>}
                  <CopyId id={`agent:${a.id}`} label={`Copy agent:${a.id}`} />
                </div>
              </li>
            );
          })}
        </LiveList>
      ) : (
        <section aria-label="Agent table" className="lm-soft overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] border-collapse text-left text-sm">
              <thead>
                <tr className="text-[13px] text-[var(--text-muted)]">
                  {['Agent', 'Status', 'Current work', 'Last recap', 'Updated', 'Actions'].map((h) => <th key={h} scope="col" className="px-4 pb-2 pt-4 font-medium">{h}</th>)}
                </tr>
              </thead>
              <LiveList as="tbody" {...list} at={now}>
                {shown.map((a) => {
                  const status = agentStatus(a);
                  return (
                    <tr key={a.id} className="border-t border-[var(--border)]">
                      <td className={CELL}>
                        <div className="flex items-center gap-3">
                          <AgentLogo id={a.id} />
                          <div className="min-w-0">
                            <Link prefetch={false} href={`${base}/agents/${encodeURIComponent(a.id)}`} className={`font-medium text-[var(--text)] hover:underline ${FOCUS}`}><span data-title={`${base}/agents/${encodeURIComponent(a.id)}`} className="lm-marked">{a.name}</span></Link>
                            <span className="block text-xs text-[var(--text-muted)]">{about(a)}</span>
                          </div>
                        </div>
                      </td>
                      <td className={`${CELL} whitespace-nowrap`}><span className="lm-presence-dot text-[13px]" data-state={status.state}>{a.blocked ? 'Blocked' : a.statusLabel}</span></td>
                      <td className={`${CELL} max-w-xs text-[13px]`}>{a.doing ? <span className="line-clamp-2 text-[var(--text)]">{a.doing}</span> : <span className="text-[var(--text-muted)]">No active task</span>}</td>
                      <td className={`${CELL} max-w-xs text-[13px] text-[var(--text-muted)]`}><span className="line-clamp-2">{a.recapSummary || 'No recap yet'}</span></td>
                      <td className={`${CELL} whitespace-nowrap text-[13px] tabular-nums text-[var(--text-muted)]`}>{a.lastTs ? relativeTime(a.lastTs, now) : '—'}</td>
                      <td className={`${CELL} whitespace-nowrap`}>
                        <div className="inline-flex items-center gap-2">
                          <Link prefetch={false} aria-label={`Open ${a.name}`} href={`${base}/agents/${encodeURIComponent(a.id)}`} className={ROW_BUTTON}>Open</Link>
                          <CopyId id={`agent:${a.id}`} label={`Copy agent:${a.id}`} />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </LiveList>
            </table>
          </div>
        </section>
      )}
    </>
  );
}
