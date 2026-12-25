'use client';

// The priority buttons of one plan. Pausing asks why first, because the server needs a reason.
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { ActionDialog, InboxUndoToast } from '../../../../../components/ui';
import { PRIORITIES, priorityNotice } from '../../../../../lib/plans-model.mjs';
import { useSpaceAction } from './use-space-action';

const TONE: Record<string, string> = {
  p0: 'bg-[var(--brand-subtle)] text-[var(--brand)]',
  parked: 'bg-[var(--warning-subtle)] text-[var(--warning)]',
};

export function PriorityBadge({ status, label }: { status: string; label: string }) {
  return (
    <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${TONE[status] ?? 'bg-[var(--surface-sunken)] text-[var(--text-muted)]'}`}>
      {label}
    </span>
  );
}

type Plan = { id: string; title: string; status: string };

/** Priority changes for one screen: one save at a time, one dialog and one notice. */
export function usePlanPriority(space: string) {
  const run = useSpaceAction(space);
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  const [saving, setSaving] = useState(false);
  const [pausing, setPausing] = useState<Plan | null>(null);
  const [notice, setNotice] = useState<{ text: string; error: boolean } | null>(null);
  // The change just saved. It shows until its own refresh lands: an older live refresh can still
  // bring the old value.
  const [sent, setSent] = useState<{ id: string; status: string } | null>(null);
  const statusOf = (plan: Plan) => (refreshing && sent?.id === plan.id ? sent.status : plan.status);

  const save = async (plan: Plan, status: string, why?: string) => {
    setSaving(true);
    setNotice(null);
    const res = await run('plan_priority', { plan: plan.id, status, ...(why ? { why } : {}) }, { refresh: false });
    setSaving(false);
    setSent(res.ok ? { id: plan.id, status } : null);
    // Also after an error: the change may be saved, or the plan may have changed.
    startRefresh(() => router.refresh());
    if (!res.ok) return res.error;
    setNotice({ text: priorityNotice(plan.title, status, res.data.demoted), error: false });
    return null;
  };
  const choose = async (plan: Plan, status: string) => {
    if (saving || status === statusOf(plan)) return;
    if (status === 'parked') return setPausing(plan);
    const problem = await save(plan, status);
    if (problem) setNotice({ text: problem, error: true });
  };

  return {
    saving,
    statusOf,
    choose,
    overlays: (
      <>
        {pausing && (
          <ActionDialog title={`Pause ${pausing.title}`} fieldLabel="Why does this plan wait?" submitLabel="Pause plan" required onSubmit={(why) => save(pausing, 'parked', why)} onClose={() => setPausing(null)} />
        )}
        <InboxUndoToast open={Boolean(notice)} message={notice?.text ?? ''} status={notice?.error ? 'error' : 'restored'} onUndo={() => {}} onDismiss={() => setNotice(null)} />
      </>
    ),
  };
}

export function PlanPriority({ plan, priority: { saving, statusOf, choose } }: { plan: Plan; priority: ReturnType<typeof usePlanPriority> }) {
  return (
    <div role="group" aria-label={`Priority of ${plan.title}`} className="inline-flex rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-sunken)] p-1">
      {PRIORITIES.map((p) => (
        <button
          key={p.id}
          type="button"
          aria-pressed={statusOf(plan) === p.id}
          // Not disabled: a disabled button loses keyboard focus. choose() ignores a press during a save.
          aria-disabled={saving}
          onClick={() => choose(plan, p.id)}
          className="min-h-[34px] rounded-[var(--radius-sm)] px-3 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text)] aria-pressed:bg-[var(--surface)] aria-pressed:text-[var(--text)] aria-pressed:shadow-xs aria-disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]"
        >
          {p.label}
        </button>
      ))}
    </div>
  );
}
