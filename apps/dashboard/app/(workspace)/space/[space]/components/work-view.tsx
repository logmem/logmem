'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { filterJobsByStage, stageCounts, workSentence } from '../../../../../lib/work-model.mjs';
import { relativeTime, whoLabel } from '../../../../../lib/inbox-model.mjs';
import { isOverdue, todayISO } from '../../../../../lib/plans-model.mjs';
import type { WorkJob } from '../../../../../lib/server/work';
import { MAIN_BUTTON } from './action-button';
import { BlockedJobButton, BlockedJobDialog, type BlockedDialog } from './job-actions';
import { MoveDialog, MoveMenu, STAGES, useJobMoves, type MoveNotice } from './move-job';
import { StageChip } from './stage-chip';
import { useSpaceAction } from './use-space-action';
import { WorkBar } from './work-bar';
import { ActionDialog, AgeBucketChips, AgentLogo, CopyId, InboxUndoToast, PageHeader, StatePanel } from '../../../../../components/ui';
import KanbanBoard, { type KanbanColumn, type KanbanTask } from '@/components/ui/kanban-board';

type StageFilter = 'all' | 'active' | 'blocked' | 'open' | 'done';

const ownerRef = (j: WorkJob) => (j.owner ? `${j.ownerIsPerson ? 'human' : 'agent'}:${j.owner}` : null);

export function WorkView({
  space,
  jobs: saved,
  person,
  canWrite,
  now,
}: {
  space: string;
  jobs: WorkJob[];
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
  const [stage, setStage] = useState<StageFilter>('all');
  const [mode, setMode] = useState<'list' | 'board'>('board');
  useEffect(() => {
    if (!notice) return;
    // Undo and a failure need more time to read.
    const timer = setTimeout(() => setNotice(null), notice.status === 'restored' ? 6000 : 12_000);
    return () => clearTimeout(timer);
  }, [notice]);
  const counts = useMemo(() => stageCounts(jobs), [jobs]);
  const shown = useMemo(() => filterJobsByStage(jobs, stage) as WorkJob[], [jobs, stage]);

  const today = todayISO(now);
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
    return STAGES.filter(([id]) => stage === 'all' || stage === id).map(([id, name]) => ({ id, name, tasks: (filterJobsByStage(jobs, id) as WorkJob[]).map(card) }));
    // jobHref changes only with the space.
  }, [jobs, stage, person, today, space]);

  const options = [
    { id: 'all' as StageFilter, label: 'All', count: counts.all, alwaysEnabled: true },
    { id: 'blocked' as StageFilter, label: 'Blocked', count: counts.blocked },
    { id: 'active' as StageFilter, label: 'Active', count: counts.active },
    { id: 'open' as StageFilter, label: 'Open', count: counts.open },
    { id: 'done' as StageFilter, label: 'Done', count: counts.done },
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
            // The new task is open. A filter on another stage would hide it.
            setStage((kept) => (kept === 'open' ? kept : 'all'));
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
        {jobs.length > 0 ? <AgeBucketChips options={options} value={stage} onChange={setStage} ariaLabel="Filter jobs by stage" /> : null}
      </WorkBar>

      {jobs.length === 0 ? (
        <StatePanel
          variant="empty"
          title="No jobs in this space yet."
          detail="Agents open jobs with logmem_assign. Once created, jobs appear here with their owner, plan, and stage."
        />
      ) : mode === 'board' ? (
        <KanbanBoard
          columns={columns}
          label="Space Work Board"
          onMove={canWrite ? move : undefined}
          renderActions={(task) => jobAction(jobs.find((j) => j.id === task.id))}
          addTask={canWrite ? { columnId: 'open', onAdd: newTask } : undefined}
        />
      ) : shown.length === 0 ? (
        <StatePanel variant="empty" title={`No ${stage} jobs right now.`} />
      ) : (
        <ul className="lm-soft lm-brief-panel lm-list">
          {shown.map((j) => (
            <li key={j.id} className="lm-item">
              <AgentLogo id={ownerRef(j)} size="lg" />
              <div className="lm-item-main">
                <h2 className="lm-item-title">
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
        </ul>
      )}
      {overlays}
    </div>
  );
}
