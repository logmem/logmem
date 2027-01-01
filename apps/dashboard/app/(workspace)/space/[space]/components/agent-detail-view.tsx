'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  ActivityTimeline,
  AgentLogo,
  AgentStatus,
  AgentTrace,
  CopyId,
  KindChip,
  LiveList,
  PageHeader,
  StatTile,
  StatePanel,
  type ActivityTimelineEvent,
  type TraceSpan,
} from '../../../../../components/ui';
import { agentStatus } from '../../../../../lib/agents-model.mjs';
import { placeOf, relativeTime, shortName, whoLabel } from '../../../../../lib/inbox-model.mjs';
import { ACTION_BUTTON } from './action-button';
import type { AgentDetailModel, AgentDetailSpan } from '../../../../../lib/server/agent-detail';

const FOCUS =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]';
// The server reads at most this many shifts.
const SHIFT_READ = 50;
const SHIFTS_SHOWN = 5;
const startedAt = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' });
const CARD = 'lm-soft lm-brief-panel';
const CHIP = 'rounded-[var(--radius-pill)] bg-[var(--surface-sunken)] px-3 py-1 text-[13px] text-[var(--text-muted)] break-all';

interface AgentDetailViewProps {
  space: string;
  agent: AgentDetailModel;
  /** The log shows an older page. */
  older: boolean;
  person: string;
  now: number;
}

export function AgentDetailView({ space, agent, older, person, now }: AgentDetailViewProps) {
  const [selectedSpan, setSelectedSpan] = React.useState<AgentDetailSpan | null>(null);
  const [allShifts, setAllShifts] = React.useState(false);
  const [logFilter, setLogFilter] = React.useState<'all' | 'handoffs' | 'problems'>('all');

  const filteredLog = React.useMemo(() => {
    if (logFilter === 'handoffs') {
      return agent.log.filter((e) => e.kind === 'handoff' || e.kind === 'accepted' || e.kind === 'approval');
    }
    if (logFilter === 'problems') {
      return agent.log.filter((e) => e.kind === 'stuck' || e.kind === 'problem' || e.kind === 'alert');
    }
    return agent.log;
  }, [agent.log, logFilter]);

  const handleSelectSpan = React.useCallback(
    (span: TraceSpan) => {
      const full = agent.trace.spans.find((s) => s.id === span.id) ?? (span as AgentDetailSpan);
      setSelectedSpan(full);
    },
    [agent.trace.spans],
  );

  const base = `/space/${encodeURIComponent(space)}`;
  const here = `${base}/agents/${encodeURIComponent(agent.id)}`;
  const shifts = allShifts ? agent.shifts : agent.shifts.slice(0, SHIFTS_SHOWN);
  const status = agentStatus(agent);
  const job = agent.job ? shortName(agent.job) : null;

  return (
    <div className="space-y-3.5 font-sans">
      <PageHeader
        back={{ href: `${base}/agents`, label: 'Back to Agents' }}
        logo={<AgentLogo id={agent.id} size="xl" />}
        title={agent.name}
        subtitle={
          agent.role ||
          `agent:${agent.id} in space:${space} · reporting activity, not runtime reachability.`
        }
        actions={<CopyId id={`agent:${agent.id}`} label={`Copy agent:${agent.id}`} />}
      >
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-[var(--text-muted)]">
          <span className="lm-presence-dot" data-state={status.state}>{status.label}</span>
          {job ? <span className="min-w-0 break-words">On <Link prefetch={false} href={`${base}/work/${encodeURIComponent(job)}`} className={`font-medium text-[var(--link)] hover:underline ${FOCUS}`}>{job}</Link></span> : <span>No open job</span>}
        </p>
      </PageHeader>

      <section aria-label="Agent summary metrics" className="lm-stat-grid">
        <StatTile label="Status" value={agent.statusLabel} note={agent.surface ? `via ${agent.surface}` : 'reporting status'} />
        <StatTile label="Open handoffs" value={agent.handoffs.length} note="waiting for reply" />
        <StatTile label="Owned jobs" value={agent.ownedJobs.length} note="in this space" />
        <StatTile label="Recent shifts" value={agent.shifts.length === SHIFT_READ ? `${SHIFT_READ}+` : agent.shifts.length} note="recorded sessions" />
      </section>

      <div className="grid gap-3.5 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-5">
          <AgentStatus
            title={agent.doing || 'No active task recorded'}
            detail={
              agent.next
                ? `Next: ${agent.next}`
                : agent.job
                  ? `Active job: ${agent.job}`
                  : 'Waiting for next shift or assignment.'
            }
            badge={agent.blocked ? 'Blocked' : agent.statusLabel}
            tasks={agent.statusTasks}
          />
        </div>

        <div className="min-w-0 space-y-3.5 lg:col-span-7">
          {agent.trace.spans.length > 0 ? (
            <>
              <AgentTrace
                spans={agent.trace.spans}
                duration={agent.trace.duration}
                runId={agent.trace.runId}
                model={agent.trace.model ?? undefined}
                autoPlay={false}
                showTokens={false}
                onSpanSelect={handleSelectSpan}
              />
              {selectedSpan ? (
                <div className="lm-soft px-5 py-4 text-[13px]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      {selectedSpan.entryKind ? <KindChip kind={selectedSpan.entryKind} /> : null}
                      <span className="font-mono font-semibold text-[var(--text)]">{selectedSpan.label}</span>
                      {selectedSpan.ts ? (
                        <span className="text-[var(--text-muted)]">
                          {relativeTime(selectedSpan.ts, now)}
                        </span>
                      ) : null}
                    </div>
                    {selectedSpan.trail ? <CopyId id={selectedSpan.trail} label="Copy trail" /> : null}
                  </div>
                  {selectedSpan.summary ? (
                    <p className="mt-1.5 leading-relaxed text-[var(--text-muted)]">{selectedSpan.summary}</p>
                  ) : null}
                </div>
              ) : null}
            </>
          ) : (
            <StatePanel
              variant="empty"
              title="No shift trace entries yet."
              detail="When this agent records shift entries in LogMem, its scrubbable run trace appears here."
            />
          )}
        </div>
      </div>

      {agent.recap?.summary ? (
        <section aria-labelledby="agent-recap-h" className={CARD}>
          <div className="lm-brief-head">
            <h2 id="agent-recap-h" className="font-heading text-[var(--text)]">
              Last recap{agent.recap.mode ? ` (${agent.recap.mode})` : ''}
            </h2>
            {agent.recap.endedAt ? <span className="text-[13px] text-[var(--text-muted)]">{relativeTime(agent.recap.endedAt, now)}</span> : null}
          </div>
          <p className="max-w-[75ch] text-[15px] leading-relaxed text-[var(--text)] break-words">{agent.recap.summary}</p>
          {agent.recap.next.length > 0 ? (
            <ul className="mt-3 max-w-[75ch] list-disc space-y-1 pl-5 text-sm text-[var(--text-muted)]">
              {agent.recap.next.map((item, i) => <li key={i} className="break-words">{item}</li>)}
            </ul>
          ) : null}
        </section>
      ) : null}

      {agent.handoffs.length > 0 ? (
        <section aria-labelledby="agent-handoffs-h" className={CARD}>
          <h2 id="agent-handoffs-h" className="font-heading text-[var(--text)]">Open handoffs ({agent.handoffs.length})</h2>
          <LiveList ids={agent.handoffs.map((h) => h.id)} at={now} className="lm-list mt-3">
            {agent.handoffs.map((h) => {
              const place = placeOf(h.where, base);
              return (
                <li key={h.id} className="lm-item">
                  <AgentLogo id={h.byRef} size="lg" />
                  <div className="lm-item-main">
                    <p className="lm-item-title">{h.summary}</p>
                    <p className="lm-item-meta">
                      from {whoLabel(h.byRef, person) ?? 'unknown'}
                      {place ? <> · <Link prefetch={false} href={place.href} className={`text-[var(--link)] hover:underline ${FOCUS}`}>{place.label}</Link></> : h.where ? ` · ${h.where}` : null}
                      {h.ts ? ` · ${relativeTime(h.ts, now)}` : null}
                    </p>
                  </div>
                </li>
              );
            })}
          </LiveList>
        </section>
      ) : null}

      {agent.follows.length > 0 || agent.skills.length > 0 ? (
        <section aria-label="Profile context" className="grid gap-3.5 md:grid-cols-2">
          {agent.follows.length > 0 ? (
            <div className={CARD}>
              <h2 className="font-heading text-[var(--text)]">Follows ({agent.follows.length})</h2>
              <ul className="mt-3 flex flex-wrap gap-1.5">
                {agent.follows.map((ref) => <li key={ref} className={`${CHIP} font-mono`}>{ref}</li>)}
              </ul>
            </div>
          ) : null}
          {agent.skills.length > 0 ? (
            <div className={CARD}>
              <h2 className="font-heading text-[var(--text)]">Capabilities</h2>
              <ul className="mt-3 flex flex-wrap gap-1.5">
                {agent.skills.map((skill) => <li key={skill} className={CHIP}>{skill}</li>)}
              </ul>
            </div>
          ) : null}
        </section>
      ) : null}

      {agent.shifts.length > 0 ? (
        <section aria-labelledby="agent-shifts-h" className={CARD}>
          <div className="lm-brief-head">
            <h2 id="agent-shifts-h" className="font-heading text-[var(--text)]">Shifts</h2>
            <span className="text-[13px] text-[var(--text-muted)]">
              {agent.shifts.length === SHIFT_READ ? `The newest ${SHIFT_READ}` : `${agent.shifts.length} recorded`}
            </span>
          </div>
          <LiveList id="agent-shift-list" ids={shifts.map((s) => s.id)} at={now} view={String(allShifts)} capped className="lm-list lm-list-short">
            {shifts.map((s) => (
              <li key={s.id} className="lm-item">
                <div className="lm-item-main">
                  <p className="lm-item-title">{s.startedAt ? `${startedAt.format(s.startedAt)} ET` : 'Unknown start'}</p>
                  <p className="lm-item-meta">
                    {[s.startedAt ? relativeTime(s.startedAt, now) : null, `via ${s.surface}`, s.model, s.auto ? 'opened by LogMem at the first write' : null].filter(Boolean).join(' · ')}
                  </p>
                </div>
                <CopyId id={s.id} label="Copy shift id" />
              </li>
            ))}
          </LiveList>
          {agent.shifts.length > SHIFTS_SHOWN ? (
            <button type="button" aria-expanded={allShifts} aria-controls="agent-shift-list" onClick={() => setAllShifts((v) => !v)} className={`${ACTION_BUTTON} mt-3`}>
              {allShifts ? 'Show fewer shifts' : `Show all ${agent.shifts.length} shifts`}
            </button>
          ) : null}
        </section>
      ) : null}

      <section aria-labelledby="agent-log-h" className="space-y-3 pt-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="agent-log-h" className="scroll-mt-16 font-heading text-[var(--text)]">
            {older ? 'Older entries' : 'Recent entries'} ({filteredLog.length})
          </h2>
          <div role="group" aria-label="Filter agent entries" className="flex flex-wrap gap-1.5">
            {(
              [
                ['all', 'All'],
                ['handoffs', 'Handoffs & asks'],
                ['problems', 'Stuck & alerts'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                aria-pressed={logFilter === key}
                onClick={() => setLogFilter(key)}
                className="lm-choice"
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {filteredLog.length === 0 ? (
          <StatePanel
            variant="empty"
            title={agent.log.length ? 'No entries match this filter.' : older ? 'No older entries.' : 'No entries yet.'}
            detail={agent.log.length ? 'Switch back to All, or open an older page.' : older ? 'This is the end of the log.' : 'Entries appear here when this agent writes.'}
          />
        ) : (
          <ActivityTimeline
            label={`${older ? 'Older' : 'Recent'} entries for ${agent.name}`}
            now={now}
            view={`${logFilter}|${older}|${agent.nextCursor && older ? agent.nextCursor : ''}`}
            timeZone="America/New_York"
            headingLevel={3}
            events={filteredLog.map((e): ActivityTimelineEvent => {
              return {
                id: e.key,
                at: e.ts || now,
                by: `agent:${agent.id}`,
                actor: agent.name,
                title: e.summary,
                meta: <><KindChip kind={e.kind} />{e.where}{e.via ? <span>via {e.via}</span> : null}</>,
                detail: e.trail ? (
                  <span className="inline-flex items-center gap-1.5">Trail <CopyId id={e.trail} label="Copy trail" /></span>
                ) : undefined,
              };
            })}
          />
        )}
        {older || agent.nextCursor ? (
          <nav aria-label="Pages of the log" className="flex flex-wrap gap-2">
            {older ? <Link prefetch={false} href={`${here}#agent-log-h`} className={ACTION_BUTTON}>Newest entries</Link> : null}
            {agent.nextCursor ? <Link prefetch={false} href={`${here}?before=${agent.nextCursor}#agent-log-h`} className={ACTION_BUTTON}>Older entries</Link> : null}
          </nav>
        ) : null}
      </section>
    </div>
  );
}
