'use client';

import { useEffect, useMemo, useState } from 'react';
import { LayoutGrid, List, Plus } from 'lucide-react';
import { filterJobsByStage, stageCounts } from '../../../../../lib/work-model.mjs';
import { relativeTime } from '../../../../../lib/inbox-model.mjs';
import type { WorkJob } from '../../../../../lib/server/work';
import { blockedJobAction } from '../../../../../lib/actions-model.mjs';
import { useSpaceAction } from './use-space-action';
import { ActionDialog, AgeBucketChips, CopyId, InboxUndoToast, KindChip, StatePanel } from '../../../../../components/ui';
import KanbanBoard, { type KanbanColumn, type KanbanTask } from '@/components/ui/kanban-board';

type StageFilter = 'all' | 'active' | 'blocked' | 'open' | 'done';

const STAGE_KIND: Record<string, string> = {
  active: 'progress',
  blocked: 'stuck',
  open: 'assigned',
  done: 'done',
};

function toKanbanTask(j: WorkJob): KanbanTask {
  return {
    id: j.id,
    title: j.title,
    note: j.blockedNote ? `Blocked: ${j.blockedNote}` : j.lastSummary || undefined,
    priority: j.stage === 'blocked' ? 'urgent' : j.stage === 'active' ? 'high' : 'normal',
    category: j.plan || j.stage.toUpperCase(),
    icon: j.stage === 'done' ? 'dashboard' : j.stage === 'blocked' ? 'file' : 'monitor',
    assignees: j.owner ? [{ name: j.owner }] : undefined,
    due: j.due || undefined,
    dueSoon: j.stage === 'blocked',
    progress: j.stage === 'done' ? 100 : j.stage === 'active' ? 60 : undefined,
  };
}

type Dialog =
  | { kind: 'new'; id: string }
  | { kind: 'job'; job: WorkJob; action: NonNullable<ReturnType<typeof blockedJobAction>> };

const ACTION_BUTTON =
  'inline-flex min-h-[34px] items-center gap-1.5 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-semibold text-[var(--text)] hover:border-[var(--border-strong)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]';

export function WorkView({
  space,
  jobs,
  canWrite,
  now,
}: {
  space: string;
  jobs: WorkJob[];
  canWrite: boolean;
  now: number;
}) {
  const run = useSpaceAction(space);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [notice, setNotice] = useState('');
  const [stage, setStage] = useState<StageFilter>('all');
  const [mode, setMode] = useState<'list' | 'board'>('board');
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 6000);
    return () => clearTimeout(timer);
  }, [notice]);
  const counts = useMemo(() => stageCounts(jobs), [jobs]);
  const shown = useMemo(() => filterJobsByStage(jobs, stage) as WorkJob[], [jobs, stage]);

  const columns: KanbanColumn[] = useMemo(
    () => [
      { id: 'open', name: 'Open', accent: 'slate', tasks: jobs.filter((j) => j.stage === 'open').map(toKanbanTask) },
      { id: 'active', name: 'Active', accent: 'amber', tasks: jobs.filter((j) => j.stage === 'active').map(toKanbanTask) },
      { id: 'blocked', name: 'Blocked', accent: 'violet', tasks: jobs.filter((j) => j.stage === 'blocked').map(toKanbanTask) },
      { id: 'done', name: 'Done', accent: 'emerald', tasks: jobs.filter((j) => j.stage === 'done').map(toKanbanTask) },
    ],
    [jobs],
  );

  const options = [
    { id: 'all' as StageFilter, label: 'All', count: counts.all, alwaysEnabled: true },
    { id: 'blocked' as StageFilter, label: 'Blocked', count: counts.blocked },
    { id: 'active' as StageFilter, label: 'Active', count: counts.active },
    { id: 'open' as StageFilter, label: 'Open', count: counts.open },
    { id: 'done' as StageFilter, label: 'Done', count: counts.done },
  ];

  // One id per open form: a second try after a lost answer cannot add the task twice.
  const newTask = () => setDialog({ kind: 'new', id: `task-${crypto.randomUUID()}` });

  const jobAction = (job: WorkJob | undefined) => {
    const action = canWrite && job ? blockedJobAction(job) : null;
    if (!job || !action) return null;
    return (
      <button
        type="button"
        aria-label={`${action.label}: ${job.title}`}
        onClick={() => setDialog({ kind: 'job', job, action })}
        className={ACTION_BUTTON}
      >
        {action.label}
      </button>
    );
  };

  const overlays = (
    <>
      {dialog?.kind === 'new' && (
        <ActionDialog
          title="Add a task"
          fieldLabel="What needs to happen?"
          submitLabel="Add task"
          required
          maxLength={120}
          onSubmit={async (title) => {
            const res = await run('create_job', { job: dialog.id, title });
            if (!res.ok && res.code !== 'job_exists') return res.error;
            setNotice('Task added. You own it, and it is in Open.');
            return null;
          }}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === 'job' && (
        <ActionDialog
          title={`${dialog.action.label}: ${dialog.job.title}`}
          detail={
            <p className="text-sm text-[var(--text-muted)] break-words">
              {dialog.job.blockedNote ? `Blocked: ${dialog.job.blockedNote}` : 'Blocked with no reason given.'}
            </p>
          }
          fieldLabel={dialog.action.op === 'unblock' ? 'Why can the job move now?' : 'Note (optional)'}
          submitLabel={dialog.action.op === 'unblock' ? 'Unblock' : 'Send nudge'}
          required={dialog.action.op === 'unblock'}
          onSubmit={async (note) => {
            const { op, agent } = dialog.action;
            const res = await run(op, { job: dialog.job.id, ...(note ? { note } : {}), ...(agent ? { agent } : {}) });
            if (!res.ok) return res.error;
            setNotice(op === 'unblock' ? 'Unblocked. The owner sees it in the next Brief.' : `Nudged ${res.data.to}.`);
            return null;
          }}
          onClose={() => setDialog(null)}
        />
      )}
      <InboxUndoToast
        open={Boolean(notice)}
        message={notice}
        status="restored"
        onUndo={() => {}}
        onDismiss={() => setNotice('')}
      />
    </>
  );

  if (jobs.length === 0) {
    return (
      <>
        <StatePanel
          variant="empty"
          title="No jobs in this space yet."
          detail="Agents open jobs with logmem_assign. Once created, jobs appear here with their owner, plan, and stage."
          action={
            canWrite ? (
              <button type="button" onClick={newTask} className={ACTION_BUTTON}>
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                New task
              </button>
            ) : undefined
          }
        />
        {overlays}
      </>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <AgeBucketChips options={options} value={stage} onChange={setStage} ariaLabel="Filter jobs by stage" />
        <div className="flex flex-wrap items-center gap-2">
          {canWrite && (
            <button type="button" onClick={newTask} className={ACTION_BUTTON}>
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              New task
            </button>
          )}
          <div
            className="inline-flex rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-sunken)] p-1"
            role="tablist"
            aria-label="Work view mode"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'board'}
              onClick={() => setMode('board')}
              className={`inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] px-3 py-1.5 text-xs font-semibold transition-colors ${
                mode === 'board'
                  ? 'bg-[var(--surface)] text-[var(--text)] shadow-xs'
                  : 'text-[var(--text-muted)] hover:text-[var(--text)]'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
              Board
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'list'}
              onClick={() => setMode('list')}
              className={`inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] px-3 py-1.5 text-xs font-semibold transition-colors ${
                mode === 'list'
                  ? 'bg-[var(--surface)] text-[var(--text)] shadow-xs'
                  : 'text-[var(--text-muted)] hover:text-[var(--text)]'
              }`}
            >
              <List className="h-3.5 w-3.5" aria-hidden="true" />
              List
            </button>
          </div>
        </div>
      </div>

      {mode === 'board' ? (
        <KanbanBoard
          columns={columns}
          label="Space Work Board"
          renderActions={(task) => {
            const button = jobAction(jobs.find((j) => j.id === task.id));
            return button ? <div className="mt-3">{button}</div> : null;
          }}
          addTask={canWrite ? { columnId: 'open', onAdd: newTask } : undefined}
        />
      ) : shown.length === 0 ? (
        <StatePanel variant="empty" title={`No ${stage} jobs right now.`} />
      ) : (
        <ul className="divide-y divide-[var(--border)] rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)]">
          {shown.map((j) => (
            <li key={j.id} className="space-y-1.5 px-4 py-3 transition-colors hover:bg-[var(--surface-sunken)]">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <KindChip kind={STAGE_KIND[j.stage] || j.stage} />
                    <h2 className="break-words text-sm font-semibold text-[var(--text)]">{j.title}</h2>
                  </div>
                  {j.blockedNote ? (
                    <p className="text-xs text-[var(--danger)]">Blocked: {j.blockedNote}</p>
                  ) : j.lastSummary ? (
                    <p className="line-clamp-2 text-xs text-[var(--text-muted)]">{j.lastSummary}</p>
                  ) : null}
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  {j.updatedAt ? (
                    <span className="font-mono text-xs tabular-nums text-[var(--text-subtle)] whitespace-nowrap">
                      {relativeTime(j.updatedAt, now)}
                    </span>
                  ) : null}
                  {jobAction(j)}
                  <CopyId id={`job:${j.id}`} label={`Copy job:${j.id}`} />
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-xs text-[var(--text-subtle)]">
                <span>owner: {j.owner || 'Unassigned'}</span>
                {j.plan ? <span>plan: {j.plan}</span> : null}
                {j.track ? <span>track: {j.track}</span> : null}
                {j.due ? <span>due: {j.due}</span> : null}
              </div>
            </li>
          ))}
        </ul>
      )}
      {overlays}
    </div>
  );
}
