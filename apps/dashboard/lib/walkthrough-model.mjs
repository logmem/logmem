// The draft of a walkthrough in the writer. Pure, so the writer, its preview and the tests share it.
import { safeHref } from './job-detail-model.mjs';

/** The same limits as src/core/blockers.mjs. A test compares them. */
export const MAX_STEPS = 7;
export const LIMITS = { title: 120, go: 300, detail: 1000, cmd: 500, see: 300, doneWhen: 300, reply: 1000 };

export const blankStep = () => ({ title: '', go: '', detail: '', cmd: '', see: '' });

/** The writer's form for a stored task. */
export function toDraft(rec) {
  const w = rec.walkthrough || {};
  return {
    summary: rec.summary || '',
    to: rec.to || '',
    doneWhen: w.done_when || '',
    reply: w.reply || '',
    steps: (w.steps || []).map((s) => ({ ...blankStep(), ...s })),
  };
}

const filled = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, String(v ?? '').trim()]).filter(([, v]) => v));

/** What the server stores. An empty field is left out. */
export function toWalkthrough(draft) {
  return {
    steps: draft.steps.map(({ title, go, detail, cmd, see }) => filled({ title, go, detail, cmd, see })),
    ...filled({ done_when: draft.doneWhen, reply: draft.reply }),
  };
}

/** The first thing that is missing, with the id of its field, or null. */
export function draftProblem(draft) {
  if (!draft.summary.trim()) return { field: 'walk-title', message: 'Give the walkthrough a title.' };
  if (!/^human:(?:[A-Za-z0-9][A-Za-z0-9_.-]{0,63}|user_[A-Za-z0-9]{60,64})$/.test(draft.to.trim())) return { field: 'walk-to', message: 'Say who it is for.' };
  const at = draft.steps.findIndex((s) => !s.title.trim());
  return at < 0 ? null : { field: `walk-step-${at}`, message: `Say what to do in step ${at + 1}.` };
}

/** The steps as the person will see them, for the preview. */
export function previewSteps(draft) {
  return toWalkthrough(draft).steps.map((s) => ({ title: s.title || '', go: s.go || null, href: safeHref(s.go), detail: s.detail || null, cmd: s.cmd || null, see: s.see || null, done: false }));
}

/** The first step with no tick. With every step ticked it is the reply, after the last step. */
export function firstOpen(steps) {
  const at = steps.findIndex((s) => !s.done);
  return at < 0 ? steps.length : at;
}
