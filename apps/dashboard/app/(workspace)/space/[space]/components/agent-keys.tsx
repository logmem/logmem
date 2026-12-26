'use client';

// Agent keys for an owner or admin. A new key is shown once and stays only in this screen's memory.
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { RetryButton, StatePanel } from '../../../../../components/ui';
import { relativeTime } from '../../../../../lib/inbox-model.mjs';
import type { AccessData } from '../../../../../lib/server/access';
import { ACTION_BUTTON } from './action-button';
import { EndAccessButton } from './end-access-button';
import { useSpaceAction } from './use-space-action';

const FOCUS =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]';
const INPUT = `min-h-[44px] w-full rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text)] ${FOCUS}`;
const PRIMARY = `min-h-[44px] rounded-[var(--radius-md)] bg-[var(--action)] px-4 text-sm font-semibold text-[var(--on-action)] hover:bg-[var(--action-hover)] disabled:opacity-50 ${FOCUS}`;

const NO_KEYS_HERE = {
  member: 'A workspace owner or admin manages the agent keys of this space.',
  fleet: 'This is a fleet space. Its agent keys are not managed on this page.',
  archived: 'This space is archived, so no agent can use a key here.',
};

export function AgentKeys({ space, keys, keyAccess, now }: { space: string } & Pick<AccessData, 'keys' | 'keyAccess' | 'now'>) {
  return (
    <section
      aria-labelledby="agent-keys-h"
      className="space-y-4 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-4"
    >
      <div>
        <h2 id="agent-keys-h" tabIndex={-1} className="font-heading text-base font-semibold text-[var(--text)] outline-none">Agent keys</h2>
        <p className="text-xs text-[var(--text-muted)]">
          {keyAccess === 'manage'
            ? 'A key lets one agent read and write in this space. It does not expire. Keep it in a password store, not in chat or in a file you share.'
            : NO_KEYS_HERE[keyAccess]}
        </p>
      </div>
      {keyAccess !== 'manage' ? null : (
        <>
          <NewKey space={space} />
          {keys === null ? (
            <StatePanel variant="error" title="Agent keys could not be read right now." detail="A key may exist although none is listed here." action={<RetryButton />} />
          ) : keys.length === 0 ? (
            <p className="text-sm text-[var(--text-muted)]">This space has no agent key.</p>
          ) : (
            <ul className="divide-y divide-[var(--border)]">
              {keys.map((key) => (
                <li key={key.id} className="flex items-center gap-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <h3 className="break-words font-mono text-sm font-medium text-[var(--text)]">{key.agent}</h3>
                    <p className="break-words text-xs text-[var(--text-muted)]">
                      {key.label ? `${key.label}. ` : ''}
                      {key.createdAt ? `Created ${relativeTime(key.createdAt, now)}.` : ''}
                    </p>
                    {key.state === 'no-access' && (
                      <p className="text-xs font-medium text-[var(--warning)]">This key is refused. The person who made it no longer manages this space.</p>
                    )}
                  </div>
                  <EndAccessButton
                    space={space}
                    op="revoke_key"
                    fields={{ id: key.id }}
                    label="Revoke"
                    name={`the key for ${key.agent}`}
                    question="The agent that uses this key loses access at once. You cannot undo this."
                    focusId="agent-keys-h"
                  />
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

function NewKey({ space }: { space: string }) {
  const run = useSpaceAction(space);
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fresh, setFresh] = useState<{ agent: string; key: string } | null>(null);
  const [copied, setCopied] = useState('');
  const keyField = useRef<HTMLInputElement>(null);
  const agentField = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (fresh) keyField.current?.focus();
  }, [fresh]);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget;
    const values = new FormData(form);
    setBusy(true);
    setError('');
    const result = await run('create_key', {
      agent: String(values.get('agent') || '').trim(),
      label: String(values.get('label') || '').trim(),
      request_id: crypto.randomUUID(),
    });
    setBusy(false);
    if (result.ok && typeof result.data.key === 'string') {
      form.reset();
      setCopied('');
      setFresh({ agent: result.data.agent, key: result.data.key });
      return;
    }
    // The key may be saved although it did not reach this screen. It cannot be shown again.
    router.refresh();
    setError(
      result.ok || result.unknown || result.status === 500
        ? 'The new key did not reach this page. If it is in the list, revoke it and create another one.'
        : result.error,
    );
  };

  if (fresh) {
    return (
      <div role="group" aria-label="New key" className="space-y-3 rounded-[var(--radius-md)] border border-[var(--brand)] bg-[var(--brand-subtle)] p-3">
        <p id="new-key-note" className="text-sm text-[var(--text)]">
          <strong className="break-words">New key for {fresh.agent}.</strong> Copy it now. It is not shown again. The agent sends it as a Bearer token to https://logmem.si/mcp.
        </p>
        <input
          ref={keyField}
          readOnly
          value={fresh.key}
          aria-label={`Key for ${fresh.agent}`}
          aria-describedby="new-key-note"
          onFocus={(e) => e.currentTarget.select()}
          className={`${INPUT} font-mono`}
        />
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className={PRIMARY}
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(fresh.key);
                setCopied('Copied.');
              } catch {
                keyField.current?.focus();
                setCopied('The browser blocked the copy. The key is selected, so copy it yourself.');
              }
            }}
          >
            Copy key
          </button>
          <button
            type="button"
            className={`${ACTION_BUTTON} min-h-[44px]`}
            onClick={() => {
              setFresh(null);
              requestAnimationFrame(() => agentField.current?.focus());
            }}
          >
            Done, hide it
          </button>
          <span role="status" className="text-sm text-[var(--text)]">{copied}</span>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <label className="block space-y-1 text-xs font-medium text-[var(--text-muted)]">
          <span>Agent name</span>
          <input
            ref={agentField}
            name="agent"
            required
            maxLength={64}
            placeholder="codex"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            aria-describedby={error ? 'new-key-error' : undefined}
            className={`${INPUT} font-mono`}
          />
        </label>
        <label className="block space-y-1 text-xs font-medium text-[var(--text-muted)]">
          <span>Where the key is used (optional)</span>
          <input name="label" maxLength={80} autoComplete="off" className={INPUT} />
        </label>
        <button type="submit" disabled={busy} className={PRIMARY}>
          {busy ? 'Creating…' : 'Create key'}
        </button>
      </div>
      {error && <p id="new-key-error" role="alert" className="text-sm text-[var(--danger)]">{error}</p>}
    </form>
  );
}
