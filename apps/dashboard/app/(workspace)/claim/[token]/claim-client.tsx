'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { CheckCircle2, ShieldCheck } from 'lucide-react';
import { Gate } from '../../../../components/ui/gate';
import { ACTION_BUTTON, MAIN_BUTTON } from '../../space/[space]/components/action-button';
import { SECURITY_GUARANTEES, formatBytes, shortHash } from '../../../../lib/portability-model.mjs';

interface ClaimWorkspaceOption {
  id: string;
  name: string;
  role: string;
}


export function ClaimSpaceClient({
  token,
  preview,
  workspaces,
  signedInEmail,
}: {
  token: string;
  preview: any;
  workspaces: ClaimWorkspaceOption[];
  signedInEmail: string;
}) {
  const router = useRouter();
  const [targetWorkspaceId, setTargetWorkspaceId] = useState(workspaces[0]?.id || '');
  const [spaceName, setSpaceName] = useState(String(preview.sourceSpaceName || 'Claimed space').slice(0, 80));
  const [claiming, setClaiming] = useState(false);
  const [error, setError] = useState('');

  async function onClaim(e: React.FormEvent) {
    e.preventDefault();
    if (!targetWorkspaceId || claiming) return;
    setClaiming(true);
    setError('');
    try {
      const res = await fetch('/api/claims', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-logmem-intent': 'space-claims' },
        body: JSON.stringify({
          action: 'accept',
          token,
          targetWorkspaceId,
          spaceName: spaceName.trim() || preview.sourceSpaceName,
          requestId: crypto.randomUUID(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || data.error || 'Could not claim space');
      router.push(`/space/${data.spaceRecord.id}/today`);
      router.refresh();
    } catch (err: any) {
      setError(err?.message || 'Could not claim space.');
      setClaiming(false);
    }
  }

  const m = preview.manifest || {};

  return (
    <Gate wide>
      <div className="space-y-2.5">
        <span className="inline-flex items-center gap-1.5 lm-due" data-tone="success">
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>SHA-256 verified · {preview.mode === 'blueprint' ? 'Blueprint' : 'Full Space + Traces'}</span>
        </span>
        <h1 className="font-heading">
          {preview.sourceWorkspaceName} prepared a LogMem space for you
        </h1>
        <p className="lm-gate-text">
          Space: <strong className="text-[var(--text)]">{preview.sourceSpaceName}</strong> · Size:{' '}
          {formatBytes(preview.sizeBytes)} · Checksum:{' '}
          <code className="font-mono">{shortHash(preview.checksum, 12)}</code>
          {preview.clientSafe ? ' · Client-safe filtered' : ''}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
        {[
          ['Agents', m.agents || 0],
          ['Plans', m.plans || 0],
          ['Jobs', m.jobs || 0],
          ['Decisions', m.decisions || 0],
          ['Traces', m.traces || 0],
        ].map(([label, val]) => (
          <div
            key={String(label)}
            className="lm-tint"
          >
            <div className="lm-fact">{val}</div>
            <div className="text-[13px] text-[var(--text-muted)]">{label}</div>
          </div>
        ))}
      </div>

      {m.sampleAgents?.length || m.samplePlans?.length ? (
        <details className="lm-tint">
          <summary className="lm-summary">
            Peek inside space ({m.sampleAgents?.length || 0} sample agents, {m.samplePlans?.length || 0} sample plans)
          </summary>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {m.sampleAgents?.length ? (
              <div>
                <p className="mb-1 text-[13px] text-[var(--text-muted)]">Agents</p>
                <ul className="space-y-1">
                  {m.sampleAgents.map((a: any) => (
                    <li key={a.id}>
                      <code className="font-mono">{a.id}</code>
                      {a.role ? <span className="text-[var(--text-muted)]"> — {a.role}</span> : null}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {m.samplePlans?.length ? (
              <div>
                <p className="mb-1 text-[13px] text-[var(--text-muted)]">Plans</p>
                <ul className="space-y-1">
                  {m.samplePlans.map((p: any) => (
                    <li key={p.id} className="font-medium">
                      {p.title}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        </details>
      ) : null}

      <ul className="space-y-1.5 lm-tint text-[var(--text-muted)]">
        {SECURITY_GUARANTEES.map((g) => (
          <li key={g} className="flex items-start gap-2">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--success)]" aria-hidden="true" />
            <span>{g}</span>
          </li>
        ))}
      </ul>

      {workspaces.length === 0 ? (
        <div className="lm-note" data-tone="warning">
          You need to be an owner or admin of a LogMem workspace to claim this space.
        </div>
      ) : (
        <form onSubmit={onClaim} className="space-y-3">
          {workspaces.length > 1 ? (
            <label className="lm-form-label">
              <span>Target workspace</span>
              <select
                value={targetWorkspaceId}
                onChange={(e) => setTargetWorkspaceId(e.target.value)}
                className="lm-form-field"
              >
                {workspaces.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} ({w.role})
                  </option>
                ))}
              </select>
            </label>
          ) : null}

          <label className="lm-form-label">
            <span>Space name in your workspace</span>
            <input
              required
              maxLength={80}
              value={spaceName}
              onChange={(e) => setSpaceName(e.target.value)}
              className="lm-form-field"
            />
          </label>

          {error ? (
            <p role="alert" className="lm-note" data-tone="danger">
              {error}
            </p>
          ) : null}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="submit"
              disabled={claiming}
              className={MAIN_BUTTON}
            >
              {claiming ? 'Claiming space…' : 'Claim into my workspace'}
            </button>
            <Link
              href="/select-space"
              className={ACTION_BUTTON}
            >
              Not now
            </Link>
          </div>
          {signedInEmail ? (
            <p className="text-[13px] text-[var(--text-muted)]">Signed in as {signedInEmail}.</p>
          ) : null}
        </form>
      )}
    </Gate>
  );
}
