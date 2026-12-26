'use client';

// Moves a job to another stage from the board or the list. The card moves at once. The server holds
// the rules, and refuses the move when the job changed since this screen read it.
import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ActionDialog, ROW_BUTTON } from '../../../../../components/ui';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { applyMoves, columnOf } from '../../../../../lib/work-model.mjs';
import type { WorkJob } from '../../../../../lib/server/work';
import type { RunSpaceAction } from './use-space-action';

export const STAGES = [['open', 'Open'], ['active', 'Active'], ['blocked', 'Blocked'], ['done', 'Done']] as const;
export type Stage = (typeof STAGES)[number][0];
const nameOf = (stage: string) => STAGES.find(([id]) => id === stage)?.[1] ?? stage;

type Moves = Record<string, { to: Stage; at?: number }>;
type BlockedOn = { type: string; ref?: string; note: string };
type Ask = { kind: 'blocked' | 'done' | 'waits'; job: WorkJob; to: Stage };
export type MoveNotice = { text: string; status: 'pending' | 'restored' | 'error'; undo?: () => void };

/** Focus goes back to the menu of the job when its card came back in another place. */
function refocus(id: string) {
  setTimeout(() => {
    if (document.querySelector('dialog[open]') || (document.activeElement && document.activeElement !== document.body)) return;
    document.querySelector<HTMLElement>(`[data-move="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
  }, 80);
}

export function useJobMoves(saved: WorkJob[], run: RunSpaceAction, notify: (notice: MoveNotice) => void) {
  const [moves, setMoves] = React.useState<Moves>({});
  const [ask, setAsk] = React.useState<Ask | null>(null);
  /** The jobs with a move that is not finished. A second drop of the same card does nothing. */
  const busy = React.useRef(new Set<string>());
  const jobs = React.useMemo(() => applyMoves(saved, moves) as WorkJob[], [saved, moves]);

  const show = (id: string, to: Stage) => {
    busy.current.add(id);
    setMoves((m) => ({ ...m, [id]: { to } }));
  };
  // `kept` is an earlier move that is saved, but that the server data does not show yet.
  const putBack = (job: WorkJob) => {
    busy.current.delete(job.id);
    setMoves(({ [job.id]: _, ...rest }) => (job.moving ? { ...rest, [job.id]: { to: columnOf(job) as Stage, at: job.stageAt } } : rest));
    refocus(job.id);
  };

  /** Sends one move. Resolves with the refusal to show, or null. */
  const save = async (job: WorkJob, to: Stage, fields: Record<string, unknown> = {}, undoing = false) => {
    const res = await run('move_job', { job: job.id, stage: to, from: job.stage, seen_at: job.stageAt, ...fields });
    if (!res.ok) return res;
    const { stage_at: at, was } = res.data as { stage_at: number; was: { stage: string; blocked_on: BlockedOn | null } };
    busy.current.delete(job.id);
    setMoves((m) => ({ ...m, [job.id]: { to, at } }));
    refocus(job.id);
    const now: WorkJob = { ...job, stage: to, stageAt: at, moving: true };
    const back = columnOf(was) as Stage;
    const undo = () => {
      if (busy.current.has(job.id)) return;
      // The job had no reason, so nothing can be put back. The person gives one.
      if (back === 'blocked' && !was.blocked_on?.note) return void start(now, 'blocked');
      show(job.id, back);
      void finish(now, back, {
        note: `Undo of the move to ${nameOf(to)}`,
        ...(back === 'blocked' ? { blocked_on: was.blocked_on, note: undefined } : {}),
        ...(back === 'done' ? { open_ok: true } : {}),
      }, true);
    };
    if (undoing) notify({ text: `Undone. ${job.title} is in ${nameOf(to)} again.`, status: 'restored' });
    else {
      const wait = back === 'blocked' && was.blocked_on?.note ? ` It no longer waits on: ${was.blocked_on.note}` : '';
      // With a decision or a task open, only its answer moves a blocked job. So there is no Undo to offer.
      if (to === 'blocked' && job.waits.length > 0) notify({ text: `${job.title} is in Blocked. Only the answer it waits for can move it.`, status: 'restored' });
      else notify({ text: `${job.title} is in ${nameOf(to)}.${wait}`, status: 'pending', undo });
    }
    return null;
  };

  const finish = async (job: WorkJob, to: Stage, fields?: Record<string, unknown>, undoing?: boolean) => {
    const failed = await save(job, to, fields, undoing);
    if (!failed) return;
    putBack(job);
    // After a server error the stage can be saved, for example when only the log entry failed.
    const text = failed.unknown ? failed.error : failed.status >= 500 ? `LogMem had a problem. The move of ${job.title} may not be saved. The board shows its current stage.` : `${job.title} was not moved. ${failed.error}`;
    notify({ text, status: 'error' });
  };

  const start = (job: WorkJob, to: Stage) => {
    // Only the answer ends a wait on a decision or a task.
    if (columnOf(job) === 'blocked' && job.waits.length > 0) return setAsk({ kind: 'waits', job, to });
    show(job.id, to);
    if (to === 'blocked' || to === 'done') setAsk({ kind: to, job, to });
    else void finish(job, to);
  };

  const move = (id: string, to: string, from?: string) => {
    const job = jobs.find((j) => j.id === id);
    if (!job || busy.current.has(id)) return;
    const col = columnOf(job);
    if (from && col !== from) return notify({ text: `${job.title} is in ${nameOf(col)} now. It changed while you moved it, so nothing was saved.`, status: 'error' });
    if (to !== col) start(job, to as Stage);
  };

  const dialog = ask && {
    ask,
    agents: [...new Set(saved.filter((j) => j.owner && !j.ownerIsPerson).map((j) => j.owner!))].sort(),
    onClose: () => {
      setAsk(null);
      // A saved move is no longer busy, so only a cancelled one goes back.
      if (busy.current.has(ask.job.id)) putBack(ask.job);
      else refocus(ask.job.id);
    },
    onSave: async (fields: Record<string, unknown>) => {
      const failed = await save(ask.job, ask.to, fields);
      if (!failed) return null;
      // The text stays, so the person can try again. A changed job cannot be saved from this form.
      if (failed.status !== 409) return failed.error;
      notify({ text: `${ask.job.title} was not moved. ${failed.error}`, status: 'error' });
      return null;
    },
  };
  return { jobs, move, dialog, isBusy: (id: string) => id in moves && !moves[id].at };
}

export function MoveMenu({ job, disabled, onMove }: { job: WorkJob; disabled: boolean; onMove: (id: string, to: string) => void }) {
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger data-move={job.id} disabled={disabled} aria-label={`Move to: ${job.title}`} className={ROW_BUTTON}>
        Move to
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="lm-move-menu">
        {STAGES.filter(([id]) => id !== columnOf(job)).map(([id, name]) => (
          <DropdownMenuItem key={id} onSelect={() => onMove(job.id, id)}>
            <i aria-hidden="true" data-stage={id} />
            {name}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function MoveDialog({ space, dialog }: { space: string; dialog: NonNullable<ReturnType<typeof useJobMoves>['dialog']> }) {
  const { ask: { kind, job }, agents, onClose, onSave } = dialog;
  const router = useRouter();
  const [waitsOn, setWaitsOn] = React.useState('');
  const id = React.useId();
  const href = (w: WorkJob['waits'][number]) =>
    w.ref ? `/space/${space}/${w.type === 'decision' ? 'decisions' : 'tasks'}/${encodeURIComponent(w.ref)}` : `/space/${space}/work/${encodeURIComponent(job.id)}`;
  const waits = job.waits.length > 0 && (
    <ul className="space-y-1.5">
      {job.waits.map((w, i) => (
        <li key={w.ref ?? i} className="text-sm [overflow-wrap:anywhere]">
          <Link prefetch={false} href={href(w)} className="inline-flex min-h-[44px] items-center text-[var(--link)] underline md:min-h-0">
            {w.type === 'decision' ? 'Decision' : 'Task'}: {w.note || 'Open it'}
          </Link>
        </li>
      ))}
    </ul>
  );

  if (kind === 'waits') {
    const [first] = job.waits;
    return (
      <ActionDialog
        title={`${job.title} still waits for an answer`}
        detail={<><p className="text-sm text-[var(--text-muted)]">Only the answer can move this job. Nothing was changed.</p>{waits}</>}
        submitLabel={first.type === 'decision' ? 'Open the decision' : 'Open the task'}
        onSubmit={async () => {
          router.push(href(first));
          return null;
        }}
        onClose={onClose}
      />
    );
  }
  if (kind === 'done') {
    return (
      <ActionDialog
        title={`Move to Done: ${job.title}`}
        detail={waits ? <><p className="text-sm font-medium text-[var(--warning)]">This job still has {job.waits.length === 1 ? `an open ${job.waits[0].type}` : `${job.waits.length} open decisions or tasks`}. It stays open.</p>{waits}</> : undefined}
        fieldLabel="Evidence or note (optional)"
        submitLabel="Move to Done"
        onSubmit={(note) => onSave({ ...(note ? { note } : {}), ...(waits ? { open_ok: true } : {}) })}
        onClose={onClose}
      />
    );
  }
  return (
    <ActionDialog
      title={`Move to Blocked: ${job.title}`}
      detail={
        <div className="space-y-1.5">
          {waits && <><p className="text-sm font-medium text-[var(--warning)]">This job also waits for an answer. In Blocked, only that answer can move it.</p>{waits}</>}
          <label htmlFor={id} className="block text-xs font-medium text-[var(--text-muted)]">What does it wait on?</label>
          <select id={id} value={waitsOn} onChange={(e) => setWaitsOn(e.target.value)} className="min-h-[44px] w-full rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]">
            <option value="">Something outside the team</option>
            {agents.map((a) => <option key={a} value={a}>Agent {a}</option>)}
          </select>
        </div>
      }
      fieldLabel="What is needed?"
      submitLabel="Move to Blocked"
      required
      onSubmit={(note) => onSave({ blocked_on: { type: waitsOn ? 'agent' : 'external', ...(waitsOn ? { ref: waitsOn } : {}), note } })}
      onClose={onClose}
    />
  );
}
