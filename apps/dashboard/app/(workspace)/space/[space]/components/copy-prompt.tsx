'use client';

// A prompt to paste into an AI: one button copies it, and the text can be opened and read.
import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { ACTION_BUTTON } from './action-button';

export function CopyPrompt({ text, label }: { text: string; label: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'blocked'>('idle');
  const [open, setOpen] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setState('copied');
    } catch {
      setState('blocked');
      setOpen(true);
    }
  };
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={copy} className={ACTION_BUTTON}>
          {state === 'copied' ? <Check aria-hidden="true" className="h-3.5 w-3.5 text-[var(--success)]" /> : <Copy aria-hidden="true" className="h-3.5 w-3.5" />}
          {label}
        </button>
        <button type="button" aria-expanded={open} aria-label={`${open ? 'Hide' : 'Read'} the text: ${label}`} onClick={() => setOpen(!open)} className="min-h-[34px] rounded-[var(--radius-sm)] px-1 text-xs font-medium text-[var(--link)] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]">
          {open ? 'Hide the text' : 'Read the text'}
        </button>
        <span role="status" className="text-xs text-[var(--text-muted)]">
          {state === 'copied' ? 'Copied.' : state === 'blocked' ? 'The browser blocked the copy. Select the text below.' : ''}
        </span>
      </div>
      {open && <pre tabIndex={0} className="max-h-64 overflow-auto whitespace-pre-wrap rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-sunken)] p-3 font-mono text-xs text-[var(--text)] break-words">{text}</pre>}
    </div>
  );
}
