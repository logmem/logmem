'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowUp, BookOpen, Square } from 'lucide-react';
import { cn } from '../../lib/utils';

export type CitedStatus = 'idle' | 'reading' | 'answering' | 'done';

export interface CitedSource {
  id: string;
  title: string;
  domain?: string;
  href?: string;
  tone?: 1 | 2 | 3 | 4 | 5;
}

const REF_RE = /\b((?:job|agent|channel):[a-zA-Z0-9._-]+|trail:[a-zA-Z0-9._-]+)\b/g;

/** Extract real LogMem entity citations referenced in an assistant reply. Never invents sources. */
export function extractLogmemSources(text: string, space?: string): CitedSource[] {
  const seen = new Set<string>();
  const out: CitedSource[] = [];
  for (const match of text.matchAll(REF_RE)) {
    // A full stop after an id ends the sentence. It is not part of the id.
    const raw = match[1]?.replace(/[._-]+$/, '');
    if (!raw || seen.has(raw)) continue;
    seen.add(raw);
    const [kind, ...rest] = raw.split(':');
    const id = rest.join(':');
    let href: string | undefined;
    if (space) {
      const sp = encodeURIComponent(space);
      if (kind === 'agent') href = `/space/${sp}/agents/${encodeURIComponent(id)}`;
      else if (kind === 'job') href = `/space/${sp}/work/${encodeURIComponent(id)}`;
      else if (kind === 'channel') href = `/space/${sp}/knowledge/${encodeURIComponent(id)}`;
    }
    out.push({
      id: raw,
      title: raw,
      domain: kind,
      href,
      tone: (((out.length % 5) + 1) as 1 | 2 | 3 | 4 | 5),
    });
    if (out.length >= 6) break;
  }
  return out;
}

export function CitedSourcesBar({ sources }: { sources: CitedSource[] }) {
  if (sources.length === 0) return null;
  const chip = 'inline-flex min-h-[44px] max-w-full items-center gap-2 rounded-[var(--radius-md)] bg-[var(--surface-sunken)] px-3 py-1.5 font-mono text-xs text-[var(--text)] md:min-h-[34px]';
  return (
    <div data-slot="cited-sources" className="space-y-2">
      <p className="inline-flex items-center gap-1.5 text-[13px] text-[var(--text-muted)]">
        <BookOpen aria-hidden="true" className="size-3.5" />
        {sources.length} {sources.length === 1 ? 'referenced record' : 'referenced records'}
      </p>
      <ul className="flex flex-wrap gap-1.5">
        {sources.map((src, idx) => {
          const inner = (
            <>
              <span className="font-sans font-semibold text-[var(--brand)]">{idx + 1}</span>
              <span className="min-w-0 truncate">{src.title}</span>
            </>
          );
          return (
            <li key={src.id} className="min-w-0 max-w-full">
              {/* A trail has no page of its own, so it is text and not a button that does nothing. */}
              {src.href ? <Link prefetch={false} href={src.href} className={`${chip} hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]`}>{inner}</Link> : <span className={chip}>{inner}</span>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export interface CitedAnswerChatInputProps {
  value: string;
  onValueChange: (value: string) => void;
  onSubmit: (value: string) => void;
  onStop?: () => void;
  busy?: boolean;
  disabled?: boolean;
  placeholder?: string;
  footerNote?: string;
  maxLength?: number;
  className?: string;
}

export function CitedAnswerChatInput({
  value,
  onValueChange,
  onSubmit,
  onStop,
  busy = false,
  disabled = false,
  placeholder = 'Ask about your inbox, jobs, or agents…',
  footerNote = 'Reads space memory · Nothing runs without your approval',
  maxLength = 2000,
  className,
}: CitedAnswerChatInputProps) {
  const submit = () => {
    const trimmed = value.trim();
    if (!trimmed || busy || disabled) return;
    onSubmit(trimmed);
  };

  return (
    <form
      data-slot="cited-answer-chat-input"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className={cn(
        'lm-soft p-4 focus-within:outline focus-within:outline-2 focus-within:outline-[var(--focus)]',
        className,
      )}
    >
      <label htmlFor="chat-composer-input" className="sr-only">
        Ask about this space
      </label>
      <textarea
        id="chat-composer-input"
        rows={2}
        maxLength={maxLength}
        value={value}
        disabled={disabled}
        placeholder={placeholder}
        onChange={(e) => onValueChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            submit();
          }
        }}
        className="block min-h-[52px] w-full resize-none rounded-[var(--radius-sm)] bg-transparent px-1 py-0.5 text-base leading-6 text-[var(--text)] outline-none placeholder:text-[var(--text-muted)] disabled:opacity-50"
      />
      <div className="mt-2 flex items-center justify-between gap-3 border-t border-[var(--border)] pt-2">
        <span className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
          <BookOpen aria-hidden="true" className="size-3 shrink-0" />
          <span>{footerNote}</span>
        </span>
        <div className="flex items-center gap-2">
          <span className="hidden text-xs text-[var(--text-muted)] md:inline">
            Enter sends
          </span>
          {busy && onStop ? (
            <button
              type="button"
              aria-label="Stop generating"
              onClick={onStop}
              className="inline-flex size-11 cursor-pointer items-center justify-center rounded-[var(--radius-md)] bg-[var(--danger)] text-[var(--text-inverse)] transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus)]"
            >
              <Square aria-hidden="true" className="size-3.5 fill-current" />
            </button>
          ) : (
            <button
              type="submit"
              aria-label="Send message"
              disabled={disabled || busy || !value.trim()}
              className="inline-flex size-11 cursor-pointer items-center justify-center rounded-[var(--radius-md)] bg-[var(--action)] text-[var(--on-action)] transition-colors hover:bg-[var(--action-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus)] disabled:cursor-not-allowed disabled:opacity-35"
            >
              <ArrowUp aria-hidden="true" className="size-4" />
            </button>
          )}
        </div>
      </div>
    </form>
  );
}

export default CitedAnswerChatInput;
