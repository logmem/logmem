'use client';

import Link from 'next/link';
import { Search } from 'lucide-react';
import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { columnOf, filterWork, matchesShow, NO_FILTERS, ownerRef, readWorkFilters, showCounts, stageCounts, workChoices, workQuery, workSentence } from '../../../../../lib/work-model.mjs';
import { relativeTime, whoLabel } from '../../../../../lib/inbox-model.mjs';
import { isOverdue, todayISO } from '../../../../../lib/plans-model.mjs';
import type { WorkJob } from '../../../../../lib/server/work';
import { ACTION_BUTTON, MAIN_BUTTON } from './action-button';
import { BlockedJobButton, BlockedJobDialog, type BlockedDialog } from './job-actions';
import { MoveDialog, MoveMenu, STAGES, useJobMoves, type MoveNotice } from './move-job';
import { StageChip } from './stage-chip';
import { useSpaceAction } from './use-space-action';
import { WorkBar } from './work-bar';
import { ActionDialog, AgeBucketChips, AgentLogo, CopyId, InboxUndoToast, LiveList, PageHeader, StatePanel, StatusStrip } from '../../../../../components/ui';
import KanbanBoard, { type KanbanColumn, type KanbanTask } from '@/components/ui/kanban-board';

type Show = 'all' | 'attention' | 'late' | 'blocked' | 'active' | 'open' | 'done';
type Filters = { show: Show; plan: string; track: string; owner: string; q: string };

/** The filters live in the address, so a link, a reload and the back button keep them. */
function useWorkFilters() {
  const path = usePathname();
  const params = useSearchParams();
  const filters = useMemo(() => readWorkFilters((key: string) => params.get(key)) as Filters, [params]);
  // The box shows each letter at once. The address and the board follow when the person pauses.
  const [text, setText] = useState(filters.q);
  const written = useRef(filters.q);
  const latest = useRef(filters);
  useEffect(() => {
    latest.current = filters;
    if (filters.q !== written.current) setText(filters.q);
    written.current = filters.q;
  }, [filters]);
  const write = (next: Filters) => {
    written.current = next.q;
    latest.current = next;
    window.history.replaceState(null, '', path + workQuery(next));
  };
  useEffect(() => {
    if (text === latest.current.q) return;
    const timer = setTimeout(() => write({ ...latest.current, q: text }), 250);
    return () => clearTimeout(timer);
    // `write` changes only with the page.
  }, [text, path]);
  return {
    filters,
    text,
    setText,
    set: (part: Partial<Filters>) => write({ ...latest.current, q: text, ...part }),
    clear: (show: Show = 'all') => {
      setText('');
      write({ ...NO_FILTERS, show });
    },
  };
}

export function WorkView({
  space,
  jobs: saved,
  quietUnknown,
  person,
  canWrite,
  now,
}: {
  space: string;
  jobs: WorkJob[];
  quietUnknown: boolean;
  person: string;
  canWrite: boolean;
  now: number;
}) {
  const run = useSpaceAction(space);
  // Job links do not prefetch: a board has hundreds, and each live refresh would ask for them again.
  const jobHref = (id: string) => `/space/${space}/work/${encodeURIComponent(id)}`;
  const [newId, setNewId] = useState('');
  const [blocked, setBlocked] = useState<BlockedDialog | null>(null);
  const [notice, setNotice] = useState<MoveNotice | null>(null);
  const say = (text: string) => setNotice({ text, status: 'restored' });
  const { jobs, move, dialog, isBusy } = useJobMoves(saved, run, setNotice);
  const { filters, text, setText, set, clear } = useWorkFilters();
  const { show } = filters;
  const [mode, setMode] = useState<'list' | 'board'>('board');
  useEffect(() => {
    if (!notice) return;
    // Undo and a failure need more time to read.
    const timer = setTimeout(() => setNotice(null), notice.status === 'restored' ? 6000 : 12_000);
    return () => clearTimeout(timer);
  }, [notice]);
  const counts = useMemo(() => stageCounts(jobs), [jobs]);
  const today = todayISO(now);
  const matching = useMemo(() => filterWork(jobs, filters) as WorkJob[], [jobs, filters]);
  const shown = useMemo(() => matching.filter((j) => matchesShow(j, show, today)), [matching, show, today]);
  const chips = useMemo(() => showCounts(matching, today) as Record<Show, number>, [matching, today]);
  const choices = useMemo(() => workChoices(jobs, filters) as { plans: string[]; tracks: [string, string][]; owners: string[] }, [jobs, filters]);
  const narrowed = Boolean(filters.plan || filters.track || filters.owner || filters.q);
  /** Another filter is another list. */
  const view = workQuery(filters) as string;
  const ownerName = (j: WorkJob) => whoLabel(ownerRef(j), person);

  const columns: KanbanColumn[] = useMemo(() => {
    const card = (j: WorkJob): KanbanTask => {
      const ref = ownerRef(j);
      return {
        id: j.id,
        title: j.title,
        href: jobHref(j.id),
        note: j.blockedNote ? `Blocked: ${j.blockedNote}` : j.lastSummary || undefined,
        priority: j.stage === 'blocked' ? 'urgent' : j.stage === 'active' ? 'high' : 'normal',
        category: j.plan || undefined,
        owner: ref ? { id: ref, name: whoLabel(ref, person)! } : undefined,
        due: j.due || undefined,
        late: isOverdue(j, today),
        busy: isBusy(j.id),
      };
    };
    const across = show === 'all' || show === 'attention' || show === 'late';
    return STAGES.filter(([id]) => (across ? show === 'all' || id !== 'done' : show === id)).map(([id, name]) => ({ id, name, tasks: shown.filter((j) => columnOf(j) === id).map(card) }));
    // jobHref changes only with the space.
  }, [shown, show, person, today, space]);

  const options = [
    { id: 'all' as Show, label: 'All', count: chips.all, alwaysEnabled: true },
    { id: 'attention' as Show, label: 'Needs attention', count: chips.attention },
    { id: 'late' as Show, label: 'Late', count: chips.late },
    { id: 'blocked' as Show, label: 'Blocked', count: chips.blocked },
    { id: 'active' as Show, label: 'Active', count: chips.active },
    { id: 'open' as Show, label: 'Open', count: chips.open },
    { id: 'done' as Show, label: 'Done', count: chips.done },
  ];

  // One id per open form: a second try after a lost answer cannot add the task twice.
  const newTask = () => setNewId(`task-${crypto.randomUUID()}`);
  const jobAction = (job: WorkJob | undefined) =>
    canWrite && job ? (
      <>
        {job.moving ? null : <BlockedJobButton job={job} onOpen={setBlocked} />}
        <MoveMenu job={job} disabled={isBusy(job.id)} onMove={move} />
      </>
    ) : null;

  const overlays = (
    <>
      {newId && (
        <ActionDialog
          title="Add a task"
          fieldLabel="What needs to happen?"
          submitLabel="Add task"
          required
          maxLength={120}
          onSubmit={async (title) => {
            const res = await run('create_job', { job: newId, title });
            if (!res.ok && res.code !== 'job_exists') return res.error;
            // The new task is open, with no plan. Another filter would hide it.
            if (narrowed || (show !== 'all' && show !== 'open')) clear();
            say('Task added. You own it, and it is in Open.');
            return null;
          }}
          onClose={() => setNewId('')}
        />
      )}
      {blocked && <BlockedJobDialog dialog={blocked} run={run} onSaved={say} onClose={() => setBlocked(null)} />}
      {dialog && <MoveDialog key={dialog.ask.job.id + dialog.ask.kind} space={space} dialog={dialog} />}
      <InboxUndoToast
        open={Boolean(notice)}
        message={notice?.text ?? ''}
        status={notice?.status}
        onUndo={() => {
          setNotice(null);
          notice?.undo?.();
        }}
        onDismiss={() => setNotice(null)}
      />
    </>
  );

  // The dialogs keep one place in the tree. The first job to arrive must not replace an open form.
  return (
    <div className="space-y-3.5 font-sans">
      <PageHeader
        title="Work"
        subtitle={workSentence(counts)}
        actions={canWrite ? <button type="button" onClick={newTask} className={MAIN_BUTTON}>New task</button> : undefined}
      />
      <WorkBar
        space={space}
        current="work"
        parts={counts}
        end={jobs.length > 0 ? (
          <div role="group" aria-label="Work view mode" className="lm-brief-switch" data-size="lg">
            <button type="button" aria-pressed={mode === 'board'} onClick={() => setMode('board')}>Board</button>
            <button type="button" aria-pressed={mode === 'list'} onClick={() => setMode('list')}>List</button>
          </div>
        ) : undefined}
      >
        {jobs.length > 0 ? (
          <>
            <AgeBucketChips options={options} value={show} onChange={(next) => set({ show: next })} ariaLabel="Filter jobs by state" at={now} />
            <div role="group" aria-label="Narrow the jobs" className="lm-bar-fields">
              <label className="lm-bar-search">
                <Search aria-hidden="true" className="size-4 shrink-0" />
                <span className="sr-only">Search jobs</span>
                <input id="next-work-search" type="search" placeholder="Search jobs" maxLength={200} value={text} onChange={(e) => setText(e.target.value)} />
              </label>
              <select aria-label="Plan" className="lm-form-field" value={filters.plan} onChange={(e) => set({ plan: e.target.value, track: '' })}>
                <option value="">All plans</option>
                {choices.plans.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
              <select aria-label="Track" className="lm-form-field" value={filters.track} onChange={(e) => set({ track: e.target.value })}>
                <option value="">All tracks</option>
                {choices.tracks.map(([key, name]) => <option key={key} value={key}>{name}</option>)}
              </select>
              <select aria-label="Owner" className="lm-form-field" value={filters.owner} onChange={(e) => set({ owner: e.target.value })}>
                <option value="">All owners</option>
                {choices.owners.map((o) => <option key={o} value={o}>{whoLabel(o, person)}</option>)}
              </select>
              {narrowed ? <button type="button" onClick={() => clear(show)} className={ACTION_BUTTON}>Clear</button> : null}
            </div>
          </>
        ) : null}
      </WorkBar>

      {quietUnknown ? <StatusStrip tone="warning" dismissible={false} message="Quiet jobs could not be checked. Needs attention shows blocked and overdue jobs only." /> : null}

      {jobs.length === 0 ? (
        <StatePanel
          variant="empty"
          title="No jobs in this space yet."
          detail="Agents open jobs with logmem_assign. Once created, jobs appear here with their owner, plan, and stage."
        />
      ) : shown.length === 0 && (narrowed || mode === 'list' || show === 'attention' || show === 'late') ? (
        <StatePanel
          variant="empty"
          title={narrowed ? 'No job matches these filters.' : { attention: 'Nothing needs attention.', late: 'No job is late.' }[show as string] ?? `No ${show} jobs right now.`}
          action={<button type="button" onClick={() => clear()} className={ACTION_BUTTON}>Show all jobs</button>}
        />
      ) : mode === 'board' ? (
        <KanbanBoard
          columns={columns}
          label="Space Work Board"
          at={now}
          view={view}
          onMove={canWrite ? move : undefined}
          renderActions={(task) => jobAction(jobs.find((j) => j.id === task.id))}
          addTask={canWrite ? { columnId: 'open', onAdd: newTask } : undefined}
        />
      ) : (
        <LiveList ids={shown.map((j) => j.id)} at={now} view={view} className="lm-soft lm-brief-panel lm-list">
          {shown.map((j) => (
            <li key={j.id} className="lm-item">
              <AgentLogo id={ownerRef(j)} size="lg" />
              <div className="lm-item-main">
                <h2 data-title={jobHref(j.id)} className="lm-item-title">
                  <Link prefetch={false} href={jobHref(j.id)} className="rounded-[var(--radius-sm)] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]">
                    {j.title}
                  </Link>
                </h2>
                {j.blockedNote ? (
                  <p className="mt-1 text-[13px] text-[var(--danger)] [overflow-wrap:anywhere]">Blocked: {j.blockedNote}</p>
                ) : j.lastSummary ? (
                  <p className="mt-1 line-clamp-2 text-[13px] text-[var(--text-muted)] [overflow-wrap:anywhere]">{j.lastSummary}</p>
                ) : null}
                <p className="lm-item-meta">
                  {[ownerName(j) ?? 'No owner', j.plan, j.track, j.updatedAt ? `updated ${relativeTime(j.updatedAt, now)}` : null].filter(Boolean).join(' · ')}
                  {j.due ? <span className={isOverdue(j, today) ? 'font-medium text-[var(--danger)]' : undefined}> · {isOverdue(j, today) ? 'overdue' : 'due'} {j.due}</span> : null}
                </p>
              </div>
              <div className="lm-item-actions">
                <StageChip stage={j.stage} />
                {jobAction(j)}
                <CopyId id={`job:${j.id}`} label={`Copy job:${j.id}`} />
              </div>
            </li>
          ))}
        </LiveList>
      )}
      {overlays}
    </div>
  );
}
