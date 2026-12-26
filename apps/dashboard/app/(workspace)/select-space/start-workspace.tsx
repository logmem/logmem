'use client';

// The first steps of a new account: create a workspace, open an earlier personal space, or learn why not.
import { useRouter } from 'next/navigation';
import { useRef, useState, type FormEvent } from 'react';
import { SignOutButton } from '@clerk/nextjs';

const FOCUS =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]';
const FIELD = `min-h-[44px] w-full rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--text)] ${FOCUS}`;
const PRIMARY = `inline-flex min-h-[44px] items-center rounded-[var(--radius-md)] bg-[var(--action)] px-4 text-sm font-semibold text-[var(--on-action)] hover:bg-[var(--action-hover)] disabled:opacity-50 ${FOCUS}`;
const PANEL = 'space-y-3 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-sunken)] p-4';

const ERROR_TEXT: Record<string, string> = {
  signup_closed: 'Your email address is not invited to the beta yet.',
  workspace_limit: 'You own 3 workspaces, which is the limit.',
  invalid_name: 'Use a name of 1 to 80 characters.',
  idempotency_conflict: 'Your first try may have made the workspace. Reload the page to see it.',
  open_personal_space_first: 'You already have a personal space. Reload the page and open it first.',
  account_suspended: 'This account is suspended.',
  not_found: 'This space is not available any more. Reload the page.',
};

type Result = { open?: string; error?: string };

/** Sends one start action. The same request id makes a second try return the first workspace. */
async function send(body: Record<string, unknown>, page = '/select-space'): Promise<Result> {
  try {
    const res = await fetch('/api/workspaces', {
      method: 'POST',
      redirect: 'manual',
      headers: { 'content-type': 'application/json', 'x-logmem-intent': 'workspace' },
      body: JSON.stringify(body),
    });
    // The sign-in ended before anything was saved. This page renews it, or asks for it, and comes back.
    if (res.type === 'opaqueredirect') {
      window.location.assign(page);
      return {};
    }
    const data = await res.json().catch(() => null);
    if (res.ok && data?.open) return data;
    return { error: ERROR_TEXT[data?.error] || `LogMem had a problem${data?.ref ? ` (ref ${data.ref})` : ''}. Try again.` };
  } catch {
    return { error: 'LogMem did not answer. Check your connection and try again.' };
  }
}

/** next: the page to open in place of the new space. */
function useStart(next?: string) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const sending = useRef(false);
  const start = async (body: Record<string, unknown>) => {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setError('');
    const result = await send(body, next);
    if (result.open) {
      router.push(next || result.open);
      // Back must not show the start screen as it was before.
      router.refresh();
      return;
    }
    sending.current = false;
    setBusy(false);
    setError(result.error || '');
  };
  return { start, busy, error };
}

export function CreateWorkspaceForm({ onCancel, next }: { onCancel?: () => void; next?: string }) {
  const { start, busy, error } = useStart(next);
  const [type, setType] = useState('');
  const [requestId] = useState(() => crypto.randomUUID());

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    void start({
      action: 'create-workspace',
      name: f.get('name'),
      firstSpaceName: f.get('firstSpaceName'),
      businessType: type,
      withSample: type !== '' && f.get('withSample') === 'on',
      requestId,
    });
  };

  return (
    <form onSubmit={submit} aria-labelledby="create-workspace-h" className={PANEL}>
      <div>
        <h2 id="create-workspace-h" className="text-sm font-semibold">Create a workspace</h2>
        <p className="text-xs text-[var(--text-muted)]">A workspace holds your business or team. You can add more spaces later.</p>
      </div>
      <label className="block space-y-1 text-xs font-medium">
        <span>Workspace name</span>
        <input name="name" required maxLength={80} autoComplete="organization" className={FIELD} />
      </label>
      <label className="block space-y-1 text-xs font-medium">
        <span>First space name</span>
        <input name="firstSpaceName" required maxLength={80} defaultValue="Operations" autoComplete="off" className={FIELD} />
      </label>
      <label className="block space-y-1 text-xs font-medium">
        <span>Business type (optional)</span>
        <select value={type} onChange={(e) => setType(e.target.value)} className={FIELD}>
          <option value="">Choose later</option>
          <option value="solo">Solo operator</option>
          <option value="development">Development</option>
          <option value="trades">Trades</option>
          <option value="restaurant">Restaurant</option>
          <option value="sales">Sales team</option>
        </select>
      </label>
      {type && (
        <label className="flex min-h-[44px] items-center gap-2 text-sm">
          <input type="checkbox" name="withSample" className={`size-4 ${FOCUS}`} />
          <span>Add labeled sample work for this business type. It arrives in the space in the first minutes.</span>
        </label>
      )}
      {error && <p role="alert" className="text-sm text-[var(--danger)]">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={busy} className={PRIMARY}>{busy ? 'Creating…' : 'Create workspace'}</button>
        {onCancel && (
          <button type="button" disabled={busy} onClick={onCancel} className={`min-h-[44px] rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] px-4 text-sm ${FOCUS}`}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}

export function PersonalSpaceCard({ next }: { next?: string }) {
  const { start, busy, error } = useStart(next);
  return (
    <div className={PANEL}>
      <h2 className="text-sm font-semibold">You already have a personal space</h2>
      <p className="text-sm text-[var(--text-muted)]">An app you connected earlier writes to it. Open it here to see that work.</p>
      {error && <p role="alert" className="text-sm text-[var(--danger)]">{error}</p>}
      <button type="button" disabled={busy} onClick={() => void start({ action: 'open-personal-space' })} className={PRIMARY}>
        {busy ? 'Opening…' : 'Open my personal space'}
      </button>
    </div>
  );
}

export function NotInvited({ email }: { email: string }) {
  return (
    <div className={PANEL}>
      <h2 className="text-sm font-semibold">You cannot create a workspace yet</h2>
      <p className="text-sm text-[var(--text-muted)]">
        LogMem is in a closed beta, and <strong className="break-all text-[var(--text)]">{email || 'this account'}</strong> is not
        invited yet. Join the waitlist, or ask a workspace owner to invite you to their workspace.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <a href="https://logmem.si/#early-access" className={PRIMARY}>Join the waitlist</a>
        <SignOutButton redirectUrl="/sign-in">
          <button type="button" className={`min-h-[44px] text-sm text-[var(--link)] underline ${FOCUS}`}>Use another account</button>
        </SignOutButton>
      </div>
    </div>
  );
}
