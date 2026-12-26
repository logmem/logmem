'use client';

import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { ACTION_BUTTON } from './action-button';
import type { ConnectSnippet } from '../../../../../lib/server/access';


export function ConnectSnippetPanel({ snippets }: { snippets: ConnectSnippet[] }) {
  const [activeId, setActiveId] = useState(snippets[0]?.id || 'claude-code');
  const [copied, setCopied] = useState(false);

  const current = snippets.find((s) => s.id === activeId) || snippets[0];
  if (!current) return null;

  async function onCopy() {
    try {
      await navigator.clipboard.writeText(current.command);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked.
    }
  }

  return (
    <section
      aria-labelledby="connect-snippet-h"
      className="lm-soft lm-brief-panel space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="connect-snippet-h" className="font-heading text-[var(--text)]">
          Connect an agent
        </h2>
        <div role="tablist" aria-label="Agent clients" className="lm-brief-switch" data-size="lg">
          {snippets.map((s) => {
            const active = s.id === current.id;
            return (
              <button
                key={s.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setActiveId(s.id);
                  setCopied(false);
                }}
              >
                {s.label}
              </button>
            );
          })}
        </div>
      </div>

      <pre tabIndex={0} aria-label={`Setup text for ${current.label}`} className="lm-tint overflow-x-auto font-mono text-[13px] leading-relaxed text-[var(--text)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--focus)]">
        <code>{current.command}</code>
      </pre>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] text-[var(--text-muted)]">{current.note}</p>
        <button
          type="button"
          onClick={onCopy}
          className={ACTION_BUTTON}
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-[var(--success)]" aria-hidden="true" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Copy snippet</span>
            </>
          )}
        </button>
      </div>
    </section>
  );
}
