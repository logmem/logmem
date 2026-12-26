'use client';

// One small form in a native <dialog>: the browser traps focus, closes on Escape and returns focus.
// It stays open with the typed text when the action fails.
import * as React from 'react';

export interface ActionDialogProps {
  title: string;
  detail?: React.ReactNode;
  /** Label of the text field. The text goes to onSubmit. Leave it out for a question with no text. */
  fieldLabel?: string;
  submitLabel: string;
  required?: boolean;
  maxLength?: number;
  /** The person must type this word before the action can run. */
  confirmWord?: string;
  /** Resolve with an error to show, or null when the action is saved. */
  onSubmit: (text: string) => Promise<string | null>;
  onClose: () => void;
}

const FOCUS =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]';

export function ActionDialog({
  title,
  detail,
  fieldLabel,
  submitLabel,
  required = false,
  maxLength = 300,
  confirmWord,
  onSubmit,
  onClose,
}: ActionDialogProps) {
  const ref = React.useRef<HTMLDialogElement>(null);
  const [text, setText] = React.useState('');
  const [error, setError] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const id = React.useId();

  React.useEffect(() => {
    const el = ref.current;
    if (el && !el.open) el.showModal();
    return () => el?.close();
  }, []);

  const typed = text.trim();
  const ready = confirmWord ? typed.toLowerCase() === confirmWord : !required || typed.length > 0;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || !ready) return;
    setBusy(true);
    setError('');
    const problem = await onSubmit(typed);
    setBusy(false);
    if (problem) setError(problem);
    else onClose();
  };

  return (
    <dialog
      ref={ref}
      aria-labelledby={`${id}-title`}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
      onClose={(e) => {
        // The browser lets a page cancel only the first Escape. A save that still runs must stay
        // visible, so its error is not lost.
        if (e.currentTarget.open) return;
        if (busy) e.currentTarget.showModal();
        else onClose();
      }}
      className="m-auto w-[min(480px,calc(100vw-2rem))] rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-0 text-[var(--text)] shadow-[var(--shadow-3)] backdrop:bg-black/40"
    >
      <form onSubmit={submit} className="space-y-3 p-4">
        <h2 id={`${id}-title`} className="font-heading text-base font-semibold break-words">
          {title}
        </h2>
        {detail}
        {fieldLabel && <label htmlFor={`${id}-text`} className="block text-xs font-medium text-[var(--text-muted)]">
          {fieldLabel}
        </label>}
        {fieldLabel && <input
          id={`${id}-text`}
          type="text"
          autoFocus
          autoComplete="off"
          value={text}
          maxLength={maxLength}
          required={required || Boolean(confirmWord)}
          aria-describedby={error ? `${id}-error` : undefined}
          onChange={(e) => setText(e.target.value)}
          className={`min-h-[44px] w-full rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text)] ${FOCUS}`}
        />}
        {error && (
          <p id={`${id}-error`} role="alert" className="text-sm text-[var(--danger)]">
            {error}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className={`min-h-[44px] rounded-[var(--radius-md)] border border-[var(--border)] px-4 text-sm font-medium hover:border-[var(--border-strong)] disabled:opacity-50 ${FOCUS}`}
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy || !ready}
            className={`min-h-[44px] rounded-[var(--radius-md)] bg-[var(--action)] px-4 text-sm font-semibold text-[var(--on-action)] hover:bg-[var(--action-hover)] disabled:opacity-50 ${FOCUS}`}
          >
            {busy ? 'Saving…' : submitLabel}
          </button>
        </div>
      </form>
    </dialog>
  );
}
