'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  KeyRound,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
  UserPlus,
} from 'lucide-react';
import type { SpaceSettingsData } from '../../../../../lib/server/portability';
import type { BillingOverviewData } from '../../../../../lib/server/billing';
import { ROW_BUTTON } from '../../../../../components/ui/row-button';
import { ACTION_BUTTON, MAIN_BUTTON } from './action-button';
import { BillingTab } from './billing-tab';
import {
  BUNDLE_MODES,
  RBAC_CHEATSHEET,
  SECURITY_GUARANTEES,
  buildBundleFilename,
  formatBytes,
  presetById,
  shortHash,
  visiblePresets,
} from '../../../../../lib/portability-model.mjs';


function arrayBufferToBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToBlob(b64: string, type: string): Blob {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type });
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function formatWhen(ts: number): string {
  if (!ts) return '—';
  const sec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (sec < 60) return 'Just now';
  if (sec < 3600) return `${Math.floor(sec / 60)}m ago`;
  if (sec < 86400) return `${Math.floor(sec / 3600)}h ago`;
  return `${Math.floor(sec / 86400)}d ago`;
}

export function SpaceSettingsView({
  initial,
  billing,
}: {
  initial: SpaceSettingsData;
  billing: BillingOverviewData;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const canManage = initial.permissions.canManageMembers;
  const canExport = initial.permissions.canExport || canManage;
  const canImport = initial.permissions.canImport || canManage;
  const isOwner = initial.viewerRole === 'owner';
  const paramTab = searchParams?.get('tab');
  const defaultTab =
    paramTab === 'billing'
      ? 'billing'
      : paramTab === 'export' && canExport
        ? 'export'
        : paramTab === 'import' && canImport
          ? 'import'
          : 'members';

  const [tab, setTab] = useState<'members' | 'billing' | 'export' | 'import'>(defaultTab);
  const [members, setMembers] = useState(initial.members);
  const [invitations, setInvitations] = useState(initial.invitations);
  const [auditHistory, setAuditHistory] = useState(initial.auditHistory);

  // Invite form state
  const presets = visiblePresets({ isOwner });
  const [inviteEmail, setInviteEmail] = useState('');
  const [invitePreset, setInvitePreset] = useState(presets[0]?.id || 'client_viewer');
  const [inviting, setInviting] = useState(false);
  const [inviteResult, setInviteResult] = useState<{ link: string; note: string; emailed: boolean } | null>(null);
  const [inviteError, setInviteError] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  // Invite scope: only the ticked spaces, or the entire workspace (every space, including later ones).
  const workspaceSpaces = initial.workspaceSpaces || [];
  const [inviteScope, setInviteScope] = useState<'selected' | 'all'>('selected');
  const [inviteSpaces, setInviteSpaces] = useState<string[]>([initial.spaceId]);

  // Access editor: the admin view to grant or revoke spaces for an existing member.
  const [editingUser, setEditingUser] = useState<string | null>(null);
  const [editAll, setEditAll] = useState(false);
  const [editSpaces, setEditSpaces] = useState<string[]>([]);
  const [savingAccess, setSavingAccess] = useState(false);
  const [accessError, setAccessError] = useState('');

  // Export state
  const [exportMode, setExportMode] = useState<'blueprint' | 'full'>('full');
  const [clientSafe, setClientSafe] = useState(false);
  const [preflight, setPreflight] = useState<any>(null);
  const [loadingPreflight, setLoadingPreflight] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState('');
  const [lastExport, setLastExport] = useState<{
    filename: string;
    checksum: string;
    sizeBytes: number;
    secretsRedacted?: number;
    internalFiltered?: number;
  } | null>(null);
  const [copiedHash, setCopiedHash] = useState(false);

  // Claim Link state (owner-only transfer-space)
  const [claims, setClaims] = useState(initial.claims || []);
  const [claimEmail, setClaimEmail] = useState('');
  const [claimTtl, setClaimTtl] = useState(7);
  const [claimClientSafe, setClaimClientSafe] = useState(true);
  const [creatingClaim, setCreatingClaim] = useState(false);
  const [freshClaim, setFreshClaim] = useState<{ url: string; checksum: string; expiresAt: number } | null>(null);
  const [claimError, setClaimError] = useState('');
  const [copiedClaim, setCopiedClaim] = useState(false);

  // Import state
  const [fileName, setFileName] = useState('');
  const [bundlePayload, setBundlePayload] = useState<string | null>(null);
  const [bundleEncoding, setBundleEncoding] = useState<'gzip-base64' | 'json' | null>(null);
  const [planning, setPlanning] = useState(false);
  const [applying, setApplying] = useState(false);
  const [plan, setPlan] = useState<any>(null);
  const [destination, setDestination] = useState<'new' | 'current'>('new');
  const [newSpaceName, setNewSpaceName] = useState('');
  const [conflictMode, setConflictMode] = useState<'skip' | 'overwrite'>('skip');
  const [confirmHash, setConfirmHash] = useState('');
  const [importError, setImportError] = useState('');
  const [importDone, setImportDone] = useState<any>(null);

  function selectTab(next: 'members' | 'billing' | 'export' | 'import') {
    if (next === 'export' && !canExport) return;
    if (next === 'import' && !canImport) return;
    setTab(next);
    const url = next === 'members' ? `/space/${initial.spaceId}/settings` : `/space/${initial.spaceId}/settings?tab=${next}`;
    window.history.replaceState(null, '', url);
  }

  async function loadPreflight(mode: 'blueprint' | 'full', safe = clientSafe) {
    if (!canExport) return;
    setLoadingPreflight(true);
    setExportError('');
    try {
      const [preRes, histRes] = await Promise.all([
        fetch(`/api/space/${initial.spaceId}/portability`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-logmem-intent': 'space-io' },
          body: JSON.stringify({ action: 'export-space', mode, clientSafe: safe, dryRun: true }),
        }),
        fetch(`/api/space/${initial.spaceId}/portability`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-logmem-intent': 'space-io' },
          body: JSON.stringify({ action: 'audit-history' }),
        }),
      ]);
      const pre = await preRes.json();
      if (!preRes.ok) throw new Error(pre.message || pre.error || 'Preflight failed');
      setPreflight(pre);
      if (histRes.ok) {
        const h = await histRes.json();
        if (Array.isArray(h.history)) setAuditHistory(h.history);
      }
    } catch (e: any) {
      setExportError(e?.message || 'Could not compute preflight counts.');
    } finally {
      setLoadingPreflight(false);
    }
  }

  useEffect(() => {
    if (tab === 'export' && canExport) {
      loadPreflight(exportMode, clientSafe);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, exportMode, clientSafe]);

  async function handleExport() {
    if (exporting) return;
    setExporting(true);
    setExportError('');
    try {
      const res = await fetch(`/api/space/${initial.spaceId}/portability`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-logmem-intent': 'space-io' },
        body: JSON.stringify({
          action: 'export-space',
          mode: exportMode,
          clientSafe,
          gzip: true,
          dryRun: false,
          approved: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || data.error || 'Export failed');
      const filename = buildBundleFilename(initial.spaceName, exportMode, Boolean(data.bufferBase64));
      if (data.bufferBase64) {
        triggerDownload(base64ToBlob(data.bufferBase64, 'application/gzip'), filename);
      } else if (data.json) {
        triggerDownload(new Blob([data.json], { type: 'application/json' }), filename);
      }
      setLastExport({
        filename,
        checksum: data.checksum,
        sizeBytes: data.sizeBytes,
        secretsRedacted: data.redaction?.secretsRedacted,
        internalFiltered: data.redaction?.internalFilteredCount,
      });
      await loadPreflight(exportMode, clientSafe);
    } catch (e: any) {
      setExportError(e?.message || 'Export failed.');
    } finally {
      setExporting(false);
    }
  }

  async function handleCreateClaim(e: React.FormEvent) {
    e.preventDefault();
    if (creatingClaim) return;
    setCreatingClaim(true);
    setClaimError('');
    setFreshClaim(null);
    try {
      const res = await fetch(`/api/space/${initial.spaceId}/claims`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-logmem-intent': 'space-claims' },
        body: JSON.stringify({
          action: 'create',
          mode: exportMode,
          clientSafe: claimClientSafe,
          recipientEmail: claimEmail.trim(),
          ttlDays: claimTtl,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || data.error || 'Could not create claim link');
      setFreshClaim({ url: data.claimUrl, checksum: data.checksum, expiresAt: data.expiresAt });
      setClaimEmail('');
      setClaims((prev) => [
        {
          id: data.id,
          spaceId: initial.spaceId,
          spaceName: initial.spaceName,
          mode: data.mode,
          clientSafe: data.clientSafe,
          checksum: data.checksum,
          sizeBytes: data.sizeBytes,
          recipientEmailMask: data.recipientEmailMask,
          createdAt: Date.now(),
          expiresAt: data.expiresAt,
          status: 'pending',
        },
        ...prev,
      ]);
    } catch (err: any) {
      setClaimError(err?.message || 'Could not create claim link.');
    } finally {
      setCreatingClaim(false);
    }
  }

  async function handleRevokeClaim(claimId: string) {
    try {
      const res = await fetch(`/api/space/${initial.spaceId}/claims`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-logmem-intent': 'space-claims' },
        body: JSON.stringify({ action: 'revoke', claimId }),
      });
      if (res.ok) {
        setClaims((prev) => prev.map((c) => (c.id === claimId ? { ...c, status: 'revoked' } : c)));
      }
    } catch {
      // ignore
    }
  }

  async function runPlan(
    payload: string,
    encoding: 'gzip-base64' | 'json',
    dest: 'new' | 'current',
    cMode: 'skip' | 'overwrite',
  ) {
    setPlanning(true);
    setImportError('');
    try {
      const endpoint =
        dest === 'new'
          ? '/api/workspaces/import'
          : `/api/space/${initial.spaceId}/portability`;
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-logmem-intent': 'space-io' },
        body: JSON.stringify({
          workspaceId: initial.workspaceId,
          action: 'import-plan',
          bundle: payload,
          bundleEncoding: encoding,
          overwrite: cMode === 'overwrite',
          skipConflicts: cMode === 'skip',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || data.error || 'Bundle verification failed');
      setPlan(data);
      setNewSpaceName((prev) => prev || String(data.sourceSpaceName || data.sourceSpace || 'Imported space').slice(0, 80));
    } catch (e: any) {
      setPlan(null);
      setImportError(e?.message || 'Could not verify bundle.');
    } finally {
      setPlanning(false);
    }
  }

  async function onPickFile(file: File | undefined) {
    if (!file) return;
    setFileName(file.name);
    setImportDone(null);
    setImportError('');
    setPlan(null);
    setPlanning(true);
    try {
      const buf = await file.arrayBuffer();
      const bytes = new Uint8Array(buf);
      const isGz = bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;
      const payload = isGz ? arrayBufferToBase64(buf) : new TextDecoder().decode(bytes);
      const encoding = isGz ? 'gzip-base64' : 'json';
      setBundlePayload(payload);
      setBundleEncoding(encoding);
      await runPlan(payload, encoding, destination, conflictMode);
    } catch (e: any) {
      setImportError(e?.message || 'Could not read file.');
      setPlanning(false);
    }
  }

  async function handleImportApply() {
    if (!plan || !bundlePayload || !bundleEncoding || applying) return;
    const needsConfirm =
      destination === 'current' && conflictMode === 'overwrite' && (plan.wouldOverwrite || 0) > 0;
    if (needsConfirm && confirmHash.trim() !== shortHash(plan.checksum, 12)) {
      setImportError(`Type ${shortHash(plan.checksum, 12)} to confirm overwriting existing keys.`);
      return;
    }
    setApplying(true);
    setImportError('');
    try {
      const endpoint =
        destination === 'new'
          ? '/api/workspaces/import'
          : `/api/space/${initial.spaceId}/portability`;
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-logmem-intent': 'space-io' },
        body: JSON.stringify(
          destination === 'new'
            ? {
                workspaceId: initial.workspaceId,
                action: 'import-create-space',
                name: newSpaceName || plan.sourceSpaceName || 'Imported space',
                bundle: bundlePayload,
                bundleEncoding,
                checksum: plan.checksum,
                approved: true,
                requestId: crypto.randomUUID(),
              }
            : {
                action: 'import-apply',
                bundle: bundlePayload,
                bundleEncoding,
                approved: true,
                overwrite: conflictMode === 'overwrite',
                skipConflicts: conflictMode === 'skip',
                recordReceipt: true,
              },
        ),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || data.error || 'Import failed');
      setImportDone(data);
      if (data.spaceRecord?.id) {
        router.push(`/space/${data.spaceRecord.id}/today`);
        router.refresh();
      } else {
        router.refresh();
      }
    } catch (e: any) {
      setImportError(e?.message || 'Import failed.');
    } finally {
      setApplying(false);
    }
  }

  async function handleInvite(e: React.FormEvent) {
    e.preventDefault();
    if (inviting || !inviteEmail.trim()) return;
    setInviting(true);
    setInviteError('');
    setInviteResult(null);
    try {
      const email = inviteEmail.trim();
      const preset = presetById(invitePreset);
      const grant = { role: preset.spaceRole, canApprove: preset.canApprove };
      const allSpaces = inviteScope === 'all';
      // An entire-workspace invite still names the current space to open first.
      const chosen = allSpaces ? [initial.spaceId] : inviteSpaces;
      if (!chosen.length) throw new Error('Tick at least one space, or choose Entire workspace.');
      const res = await fetch(`/api/space/${initial.spaceId}/members`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-logmem-intent': 'memberships' },
        body: JSON.stringify({
          action: 'invite',
          email,
          role: preset.workspaceRole,
          spaces: Object.fromEntries(chosen.map((sid) => [sid, grant])),
          allSpaces,
          requestId: crypto.randomUUID(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not send invitation');
      setInviteEmail('');
      if (data.inviteLink) {
        setInviteResult({
          link: data.inviteLink,
          emailed: data.emailSent === true,
          note: data.emailSent
            ? `Invitation emailed to ${email} (${preset.label}). The link expires in 7 days.`
            : `No email was sent. Copy this link and send it to ${email} yourself (${preset.label}). It works only for that address and expires in 7 days.`,
        });
      }
      if (data.id) {
        setInvitations((prev) => [
          ...prev,
          {
            id: data.id,
            role: preset.workspaceRole,
            expiresAt: data.expiresAt || Date.now() + 7 * 86400e3,
            spaceRole: preset.spaceRole as 'editor' | 'viewer',
            canApprove: preset.canApprove,
            allSpaces,
            spaceCount: chosen.length,
          },
        ]);
      }
      router.refresh();
    } catch (err: any) {
      setInviteError(err?.message || 'Could not create invitation.');
    } finally {
      setInviting(false);
    }
  }

  async function handleRevokeInvite(invitationId: string) {
    try {
      const res = await fetch(`/api/space/${initial.spaceId}/members`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-logmem-intent': 'memberships' },
        body: JSON.stringify({
          action: 'revoke-invitation',
          invitationId,
          requestId: crypto.randomUUID(),
        }),
      });
      if (res.ok) {
        setInvitations((prev) => prev.filter((i) => i.id !== invitationId));
        router.refresh();
      }
    } catch {
      // ignore
    }
  }

  async function handleRemoveMember(userId: string) {
    try {
      const res = await fetch(`/api/space/${initial.spaceId}/members`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-logmem-intent': 'memberships' },
        body: JSON.stringify({
          action: 'remove',
          userId,
          requestId: crypto.randomUUID(),
        }),
      });
      if (res.ok) {
        setMembers((prev) => prev.filter((m) => m.userId !== userId));
        router.refresh();
      }
    } catch {
      // ignore
    }
  }

  function startEditAccess(m: (typeof members)[number]) {
    setEditingUser(m.userId);
    setEditAll(Boolean(m.allSpaces));
    setEditSpaces(Object.keys(m.spaces || {}));
    setAccessError('');
  }

  async function handleSaveAccess(m: (typeof members)[number]) {
    if (savingAccess) return;
    setSavingAccess(true);
    setAccessError('');
    try {
      const fresh = { role: m.role === 'viewer' ? 'viewer' : 'editor', canApprove: false };
      // Keep the existing grant (and its approve right) on every space that stays ticked.
      const spaces = Object.fromEntries(editSpaces.map((sid) => [sid, m.spaces?.[sid] || fresh]));
      const res = await fetch(`/api/space/${initial.spaceId}/members`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-logmem-intent': 'memberships' },
        body: JSON.stringify({
          action: 'set',
          userId: m.userId,
          role: m.role,
          spaces,
          allSpaces: editAll,
          requestId: crypto.randomUUID(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not save access.');
      setMembers((prev) =>
        prev.map((x) =>
          x.userId === m.userId
            ? {
                ...x,
                allSpaces: editAll,
                spaces: spaces as typeof x.spaces,
                spaceRole: (spaces[initial.spaceId]?.role as 'editor' | 'viewer') || (editAll ? (fresh.role as 'editor' | 'viewer') : null),
              }
            : x,
        ),
      );
      setEditingUser(null);
      router.refresh();
    } catch (err: any) {
      setAccessError(err?.message || 'Could not save access.');
    } finally {
      setSavingAccess(false);
    }
  }

  const noQuota = destination === 'new' && plan?.quota && !plan.quota.hasQuota;
  const needsConfirm =
    destination === 'current' && conflictMode === 'overwrite' && (plan?.wouldOverwrite || 0) > 0;

  return (
    <div className="lm-overlap space-y-3.5 font-sans">
      <div className="lm-bar">
        <div role="tablist" aria-label="Space settings sections" className="lm-brief-switch" data-size="lg">
          <button type="button" role="tab" aria-selected={tab === 'members'} onClick={() => selectTab('members')}>
            Members &amp; RBAC
          </button>
          <button type="button" role="tab" aria-selected={tab === 'billing'} onClick={() => selectTab('billing')}>
            Plan &amp; Billing
          </button>
          {canExport ? (
            <button type="button" role="tab" aria-selected={tab === 'export'} onClick={() => selectTab('export')}>
              Export &amp; Handoff
            </button>
          ) : null}
          {canImport ? (
            <button type="button" role="tab" aria-selected={tab === 'import'} onClick={() => selectTab('import')}>
              Import
            </button>
          ) : null}
        </div>
      </div>

      {tab === 'billing' ? <BillingTab space={initial.spaceId} initial={billing} /> : null}

      {tab === 'members' ? (
        <div className="space-y-3.5">
          <section className="lm-soft lm-brief-panel space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[13px] text-[var(--text-muted)]">
                  Workspace · {initial.workspaceName}
                </p>
                <h2 className="font-heading text-[var(--text)]">
                  Access overview
                </h2>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link
                  href={`/space/${initial.spaceId}/access`}
                  className={ACTION_BUTTON}
                >
                  <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Agent access ({initial.activeKeyCount} keys)</span>
                </Link>
                {canExport ? (
                  <button
                    type="button"
                    onClick={() => selectTab('export')}
                    className={ACTION_BUTTON}
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Export space</span>
                  </button>
                ) : null}
              </div>
            </div>
            <p className="text-sm text-[var(--text-muted)]">
              Your role: <strong className="text-[var(--text)]">{initial.viewerRole}</strong> · Active spaces:{' '}
              <span className="font-mono">{initial.quota.activeSpaces}/{initial.quota.maxSpaces}</span>
            </p>
          </section>

          {canManage ? (
            <section className="lm-soft lm-brief-panel space-y-4">
              <div>
                <h2 className="font-heading text-[var(--text)]">
                  Invite a teammate or client
                </h2>
                <p className="text-sm text-[var(--text-muted)]">
                  They see only the spaces you grant. Pick a plain-English role preset. You get a link to copy. LogMem also emails it when email is set up.
                </p>
              </div>
              <form onSubmit={handleInvite} className="grid gap-3 md:grid-cols-12">
                <label className="lm-form-label md:col-span-5">
                  <span>Email</span>
                  <input
                    type="email"
                    required
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="client@company.com"
                    className="lm-form-field"
                  />
                </label>
                <label className="lm-form-label md:col-span-5">
                  <span>
                    Role preset for {initial.spaceName}
                  </span>
                  <select
                    value={invitePreset}
                    onChange={(e) => setInvitePreset(e.target.value)}
                    className="lm-form-field"
                  >
                    {presets.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="flex items-end md:col-span-2">
                  <button
                    type="submit"
                    disabled={inviting}
                    className={`${MAIN_BUTTON} w-full justify-center`}
                  >
                    <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{inviting ? 'Sending…' : 'Invite'}</span>
                  </button>
                </div>
                <fieldset className="space-y-2 md:col-span-12">
                  <legend className="text-[13px] font-medium text-[var(--text-muted)]">Which spaces can they see?</legend>
                  <label className="lm-form-check">
                    <input
                      type="radio"
                      name="invite-scope"
                      checked={inviteScope === 'selected'}
                      onChange={() => setInviteScope('selected')}
                    />
                    Only the spaces I tick
                  </label>
                  {inviteScope === 'selected' ? (
                    <div className="flex flex-wrap gap-x-5 pl-7">
                      {workspaceSpaces.map((sp) => (
                        <label key={sp.id} className="lm-form-check">
                          <input
                            type="checkbox"
                            checked={inviteSpaces.includes(sp.id)}
                            onChange={(e) =>
                              setInviteSpaces((prev) =>
                                e.target.checked ? [...prev, sp.id] : prev.filter((x) => x !== sp.id),
                              )
                            }
                          />
                          {sp.name}
                        </label>
                      ))}
                    </div>
                  ) : null}
                  {initial.viewerSeesAllSpaces ? (
                    <label className="lm-form-check">
                      <input
                        type="radio"
                        name="invite-scope"
                        checked={inviteScope === 'all'}
                        onChange={() => setInviteScope('all')}
                      />
                      Entire workspace: every space, including spaces made later
                    </label>
                  ) : null}
                </fieldset>
              </form>
              <p className="text-[13px] text-[var(--text-muted)]">{presetById(invitePreset).description}</p>
              {inviteError ? (
                <p role="alert" className="lm-note" data-tone="danger">
                  {inviteError}
                </p>
              ) : null}
              {inviteResult ? (
                <div role="status" className="lm-note space-y-2" data-tone={inviteResult.emailed ? 'success' : 'warning'}>
                  <p className="break-words font-medium text-[var(--text)]">{inviteResult.note}</p>
                  <div className="flex flex-wrap gap-2">
                    <input
                      readOnly
                      value={inviteResult.link}
                      aria-label="Invitation link"
                      className="lm-form-field flex-1 font-mono"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(inviteResult.link);
                          setCopiedLink(true);
                          window.setTimeout(() => setCopiedLink(false), 1800);
                        } catch {
                          // ignore
                        }
                      }}
                      className={ACTION_BUTTON}
                    >
                      {copiedLink ? <Check className="h-3.5 w-3.5 text-[var(--success)]" /> : <Copy className="h-3.5 w-3.5" />}
                      <span>{copiedLink ? 'Copied' : 'Copy link'}</span>
                    </button>
                  </div>
                </div>
              ) : null}
            </section>
          ) : (
            <div className="lm-soft lm-brief-panel text-sm text-[var(--text-muted)]">
              Workspace owners and admins manage invitations, role changes, and space exports.
            </div>
          )}

          <section className="lm-soft lm-brief-panel space-y-4">
            <h2 className="font-heading text-[var(--text)]">
              People with access ({members.length})
            </h2>
            <ul className="lm-list">
              {members.map((m) => (
                <li key={m.userId} className="lm-item items-center">
                  <div className="lm-item-main">
                    <h3 className="lm-item-title">
                      {m.label || m.userId}
                      {m.userId === initial.viewerUserId ? <span className="lm-due ml-2" data-tone="info">You</span> : null}
                    </h3>
                    <p className="lm-item-meta">
                      Workspace role: {m.role} · Space access: {m.allSpaces ? 'Entire workspace' : m.spaceRole || '—'}
                    </p>
                  </div>
                  <div className="lm-item-actions">
                    {/* This names the right to answer decisions, and nothing else. */}
                    <span className="lm-due" data-tone={m.canApprove ? 'success' : undefined}>Decisions: {m.canApprove ? 'Approver' : 'Read-only'}</span>
                    {canManage && m.userId !== initial.viewerUserId && m.role !== 'owner' ? (
                      <>
                        <button
                          type="button"
                          onClick={() => (editingUser === m.userId ? setEditingUser(null) : startEditAccess(m))}
                          aria-expanded={editingUser === m.userId}
                          aria-label={`Edit access of ${m.label || m.userId}`}
                          className={ROW_BUTTON}
                        >
                          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Edit access</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveMember(m.userId)}
                          aria-label={`Remove ${m.label || m.userId}`}
                          className={`${ROW_BUTTON} hover:text-[var(--danger)]`}
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Remove</span>
                        </button>
                      </>
                    ) : null}
                  </div>
                  {canManage && editingUser === m.userId ? (
                    <div className="lm-tint basis-full space-y-2">
                    <p className="text-sm font-semibold text-[var(--text)]">Spaces {m.label || m.userId} can see</p>
                    <label className="lm-form-check">
                      <input
                        type="checkbox"
                        checked={editAll}
                        disabled={!initial.viewerSeesAllSpaces && !m.allSpaces}
                        onChange={(e) => setEditAll(e.target.checked)}
                      />
                      Entire workspace: every space, including spaces made later
                    </label>
                    <p className="text-[13px] text-[var(--text-muted)]">
                      {editAll
                        ? 'Untick to limit access to the spaces ticked below.'
                        : 'Only the ticked spaces. Unticking a space removes access at once, and stops agent keys this person made for it.'}
                    </p>
                    <div className="flex flex-wrap gap-3">
                      {workspaceSpaces.map((sp) => (
                        <label key={sp.id} className="lm-form-check">
                          <input
                            type="checkbox"
                            checked={editSpaces.includes(sp.id)}
                            onChange={(e) =>
                              setEditSpaces((prev) =>
                                e.target.checked ? [...prev, sp.id] : prev.filter((x) => x !== sp.id),
                              )
                            }
                          />
                          {sp.name}
                        </label>
                      ))}
                    </div>
                    {accessError ? (
                      <p role="alert" className="text-[13px] text-[var(--danger)]">{accessError}</p>
                    ) : null}
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={savingAccess}
                        onClick={() => handleSaveAccess(m)}
                        className={ROW_BUTTON}
                      >
                        {savingAccess ? 'Saving…' : 'Save access'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingUser(null)}
                        className={ROW_BUTTON}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                  ) : null}
                </li>
              ))}
            </ul>

            {canManage && invitations.length > 0 ? (
              <div className="space-y-2 border-t border-[var(--border)] pt-4">
                <h3 className="text-base font-semibold text-[var(--text)]">
                  Pending invitations ({invitations.length})
                </h3>
                <ul className="lm-list">
                  {invitations.map((inv) => (
                    <li
                      key={inv.id}
                      className="lm-item items-center"
                    >
                      <span className="lm-item-main text-sm text-[var(--text)] [overflow-wrap:anywhere]">
                        {inv.id.slice(0, 12)} · {inv.role} · {inv.allSpaces ? 'Entire workspace' : `${inv.spaceCount || 1} space(s)`}
                        {inv.canApprove ? ' · Approver' : ''}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRevokeInvite(inv.id)}
                        className={`${ROW_BUTTON} hover:text-[var(--danger)]`}
                      >
                        Revoke
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </section>

          <details className="lm-soft lm-brief-panel">
            <summary className="lm-summary">
              Role permissions matrix (built-in RBAC)
            </summary>
            <div className="mt-3 overflow-x-auto">
              <table className="lm-grid-table">
                <thead>
                  <tr>
                    <th>Capability</th>
                    <th>Owner</th>
                    <th>Admin</th>
                    <th>Client Approver</th>
                    <th>Team Editor</th>
                    <th>Client Viewer</th>
                  </tr>
                </thead>
                <tbody>
                  {RBAC_CHEATSHEET.map((r) => {
                    const fmt = (v: boolean | string) => (v === true ? '✓' : v === false ? '—' : v);
                    return (
                      <tr key={r.capability}>
                        <th scope="row" className="font-medium text-[var(--text)]">
                          {r.capability}
                        </th>
                        <td>{fmt(r.owner)}</td>
                        <td>{fmt(r.admin)}</td>
                        <td>{fmt(r.approver)}</td>
                        <td>{fmt(r.editor)}</td>
                        <td>{fmt(r.viewer)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </details>
        </div>
      ) : null}

      {tab === 'export' && canExport ? (
        <div className="space-y-3.5">
          <section className="lm-soft lm-brief-panel space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-[13px] text-[var(--text-muted)]">
                  Step 1 · Package mode
                </p>
                <h2 className="font-heading text-[var(--text)]">
                  Choose what to include
                </h2>
              </div>
              <span className="lm-due" data-tone="info">
                {initial.spaceName}
              </span>
            </div>

            <div role="radiogroup" aria-label="Export bundle mode" className="grid gap-3 md:grid-cols-2">
              {BUNDLE_MODES.map((m) => {
                const selected = exportMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => {
                      setExportMode(m.id as 'blueprint' | 'full');
                      setLastExport(null);
                    }}
                    className="lm-pick"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[var(--text)]">{m.title}</span>
                      <span className="lm-due">
                        {m.badge}
                      </span>
                    </div>
                    <p className="text-[13px] leading-relaxed text-[var(--text-muted)]">{m.summary}</p>
                    <span className="text-[13px] text-[var(--text-subtle)]">Best for: {m.bestFor}</span>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="lm-soft lm-brief-panel space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[13px] text-[var(--text-muted)]">
                  Step 2 · Preflight manifest
                </p>
                <h2 className="font-heading text-[var(--text)]">Ready to pack</h2>
              </div>
              <button
                type="button"
                disabled={loadingPreflight}
                onClick={() => loadPreflight(exportMode)}
                className={ACTION_BUTTON}
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loadingPreflight ? 'animate-spin' : ''}`} aria-hidden="true" />
                <span>Refresh counts</span>
              </button>
            </div>

            {loadingPreflight ? (
              <p className="text-[13px] text-[var(--text-muted)]">Scanning space keys…</p>
            ) : preflight?.manifest ? (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-6">
                {[
                  ['Agents', preflight.manifest.agents],
                  ['Plans', preflight.manifest.plans],
                  ['Jobs', preflight.manifest.jobs],
                  ['Decisions', preflight.manifest.decisions],
                  ['Log streams', preflight.manifest.traces],
                  ['Est. raw', formatBytes(preflight.estimatedBytes)],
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
            ) : null}

            <label className="lm-tint lm-form-check">
              <input
                type="checkbox"
                checked={clientSafe}
                onChange={(e) => setClientSafe(e.target.checked)}
              />
              <span>
                <strong>Client-safe filter:</strong> exclude internal channels (<code>internal-*</code>,{' '}
                <code>ops-*</code>, <code>agency-*</code>) and records marked <code>visibility: internal</code>
              </span>
            </label>

            <ul
              aria-label="Security guarantees"
              className="space-y-1.5 lm-tint text-[var(--text-muted)]"
            >
              {SECURITY_GUARANTEES.map((g) => (
                <li key={g} className="flex items-start gap-2">
                  <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--success)]" aria-hidden="true" />
                  <span>{g}</span>
                </li>
              ))}
            </ul>

            {exportError ? (
              <p role="alert" className="lm-note" data-tone="danger">
                {exportError}
              </p>
            ) : null}

            <button
              type="button"
              disabled={exporting || loadingPreflight}
              onClick={handleExport}
              className={MAIN_BUTTON}
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>
                {exporting
                  ? 'Packing redacted bundle…'
                  : `Export ${exportMode === 'blueprint' ? 'Blueprint' : 'Full + Traces'} (.logmem.json.gz)`}
              </span>
            </button>

            {lastExport ? (
              <div role="status" className="lm-note space-y-2" data-tone="success">
                <p className="font-semibold text-[var(--text)]">
                  Bundle downloaded: <code className="font-mono">{lastExport.filename}</code>
                </p>
                <div className="flex flex-wrap items-center gap-3 text-[var(--text-muted)]">
                  <span>
                    SHA-256: <code className="font-mono text-[var(--text)]">{shortHash(lastExport.checksum, 16)}…</code>
                  </span>
                  <span>Size: {formatBytes(lastExport.sizeBytes)}</span>
                  {lastExport.secretsRedacted ? <span>Redacted: {lastExport.secretsRedacted} secrets</span> : null}
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(lastExport.checksum);
                        setCopiedHash(true);
                        window.setTimeout(() => setCopiedHash(false), 1800);
                      } catch {
                        // ignore
                      }
                    }}
                    className={ROW_BUTTON}
                  >
                    {copiedHash ? <Check className="h-3.5 w-3.5 text-[var(--success)]" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copiedHash ? 'Copied' : 'Copy SHA-256'}</span>
                  </button>
                </div>
              </div>
            ) : null}
          </section>

          {initial.permissions.canTransfer ? (
            <section className="lm-soft lm-brief-panel space-y-4">
              <div>
                <p className="text-[13px] text-[var(--text-muted)]">
                  Client delivery · Owner only
                </p>
                <h2 className="font-heading text-[var(--text)]">
                  1-Click Client Claim Link
                </h2>
                <p className="text-sm text-[var(--text-muted)]">
                  Generate a single-use signed link so a client can import this {exportMode === 'blueprint' ? 'Blueprint' : 'Full + Traces'} space directly into their own LogMem workspace with zero file downloads.
                </p>
              </div>
              <form onSubmit={handleCreateClaim} className="grid gap-3 md:grid-cols-12">
                <label className="lm-form-label md:col-span-6">
                  <span>
                    Lock to recipient email (optional)
                  </span>
                  <input
                    type="email"
                    value={claimEmail}
                    onChange={(e) => setClaimEmail(e.target.value)}
                    placeholder="client@company.com"
                    className="lm-form-field"
                  />
                </label>
                <label className="lm-form-label md:col-span-3">
                  <span>Expires in</span>
                  <select
                    value={claimTtl}
                    onChange={(e) => setClaimTtl(Number(e.target.value))}
                    className="lm-form-field"
                  >
                    <option value={7}>7 days</option>
                    <option value={14}>14 days</option>
                    <option value={30}>30 days</option>
                  </select>
                </label>
                <div className="flex items-end md:col-span-3">
                  <button
                    type="submit"
                    disabled={creatingClaim}
                    className={`${ACTION_BUTTON} w-full justify-center`}
                  >
                    {creatingClaim ? 'Creating…' : 'Create claim link'}
                  </button>
                </div>
              </form>
              <label className="lm-form-check">
                <input
                  type="checkbox"
                  checked={claimClientSafe}
                  onChange={(e) => setClaimClientSafe(e.target.checked)}
                />
                <span>Apply client-safe filter (strip internal channels &amp; notes)</span>
              </label>
              {claimError ? (
                <p role="alert" className="lm-note" data-tone="danger">
                  {claimError}
                </p>
              ) : null}
              {freshClaim ? (
                <div role="status" className="lm-note space-y-2" data-tone="success">
                  <p className="font-semibold text-[var(--text)]">
                    Claim link created (single-use · SHA-256 <code className="font-mono">{shortHash(freshClaim.checksum, 12)}</code>). Copy now — the raw token is shown once.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <input
                      readOnly
                      value={freshClaim.url}
                      aria-label="Client claim link"
                      className="lm-form-field flex-1 font-mono"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(freshClaim.url);
                          setCopiedClaim(true);
                          window.setTimeout(() => setCopiedClaim(false), 1800);
                        } catch {
                          // ignore
                        }
                      }}
                      className={ACTION_BUTTON}
                    >
                      {copiedClaim ? <Check className="h-3.5 w-3.5 text-[var(--success)]" /> : <Copy className="h-3.5 w-3.5" />}
                      <span>{copiedClaim ? 'Copied' : 'Copy link'}</span>
                    </button>
                  </div>
                </div>
              ) : null}
              {claims.length > 0 ? (
                <div className="overflow-x-auto border-t border-[var(--border)] pt-3">
                  <table className="lm-grid-table">
                    <thead>
                      <tr>
                        <th>Status</th>
                        <th>Mode</th>
                        <th>Lock</th>
                        <th>Checksum</th>
                        <th className="text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {claims.map((c) => (
                        <tr key={c.id}>
                          <td className="font-mono text-[var(--text)]">{c.status}</td>
                          <td className="text-[var(--text-muted)]">
                            {c.mode}{c.clientSafe ? ' · client-safe' : ''}
                          </td>
                          <td className="text-[var(--text-muted)]">{c.recipientEmailMask || 'Any email'}</td>
                          <td className="font-mono text-[var(--text-subtle)]">{shortHash(c.checksum, 10)}</td>
                          <td className="text-right">
                            {c.status === 'pending' ? (
                              <button
                                type="button"
                                onClick={() => handleRevokeClaim(c.id)}
                                className={`${ROW_BUTTON} hover:text-[var(--danger)]`}
                              >
                                Revoke
                              </button>
                            ) : (
                              <span className="text-[var(--text-subtle)]">—</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}
            </section>
          ) : null}

          <section className="lm-soft lm-brief-panel space-y-4">
            <h2 className="font-heading text-[var(--text)]">
              Export &amp; import audit trail
            </h2>
            {auditHistory.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="lm-grid-table">
                  <thead>
                    <tr>
                      <th>Event</th>
                      <th>Mode</th>
                      <th>Checksum</th>
                      <th>Details</th>
                      <th>When</th>
                    </tr>
                  </thead>
                  <tbody>
                    {auditHistory.map((row, idx) => (
                      <tr key={`${row.at}-${idx}`}>
                        <td className="font-medium text-[var(--text)]">
                          {row.kind === 'space-exported' ? 'Exported' : 'Imported'}
                        </td>
                        <td className="text-[var(--text-muted)]">{row.mode || 'full'}</td>
                        <td className="font-mono text-[var(--text-muted)]">
                          {shortHash(row.checksum || '', 12)}
                        </td>
                        <td className="text-[var(--text-muted)]">
                          {row.kind === 'space-exported'
                            ? formatBytes(row.sizeBytes || 0)
                            : `${row.created || 0} keys from ${row.sourceSpace || 'bundle'}`}
                        </td>
                        <td className="text-[var(--text-subtle)]">{formatWhen(row.at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-sm text-[var(--text-muted)]">No exports or imports recorded for this space yet.</p>
            )}
          </section>
        </div>
      ) : null}

      {tab === 'import' && canImport ? (
        <div className="space-y-3.5">
          <section className="lm-soft lm-brief-panel space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[13px] text-[var(--text-muted)]">
                  Step 1 · Upload &amp; verify
                </p>
                <h2 className="font-heading text-[var(--text)]">
                  Select a LogMem space bundle
                </h2>
              </div>
              {plan ? (
                <span className="lm-due" data-tone="success">
                  ✓ Checksum verified
                </span>
              ) : null}
            </div>

            <label
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                onPickFile(e.dataTransfer?.files?.[0]);
              }}
              className="flex min-h-[112px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-[var(--radius-lg)] border border-dashed border-[var(--border-strong)] bg-[var(--surface-sunken)] p-5 text-center transition-colors hover:border-[var(--brand)] focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--focus)]"
            >
              <input
                type="file"
                accept=".gz,.json,.logmem.json,.logmem.json.gz"
                className="sr-only"
                onChange={(e) => onPickFile(e.target.files?.[0])}
              />
              <Upload className="h-5 w-5 text-[var(--brand)]" aria-hidden="true" />
              <span className="text-[13px] font-semibold text-[var(--text)]">
                {fileName || 'Drop a .logmem.json.gz or .json bundle here, or click to browse'}
              </span>
              <span className="text-[13px] text-[var(--text-muted)]">
                Supports v1 and v2 bundles up to 15 MB. SHA-256 verified before any write.
              </span>
            </label>

            {planning ? <p className="text-[13px] text-[var(--text-muted)]">Verifying SHA-256 checksum and planning import…</p> : null}
            {importError ? (
              <p role="alert" className="lm-note" data-tone="danger">
                {importError}
              </p>
            ) : null}
          </section>

          {plan ? (
            <section className="lm-soft lm-brief-panel space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-[13px] text-[var(--text-muted)]">
                    Step 2 · Dry-run preview
                  </p>
                  <h2 className="font-heading text-[var(--text)]">
                    Inspect before writing
                  </h2>
                </div>
                <span className="lm-due font-mono">
                  {plan.mode || 'full'} · {shortHash(plan.checksum, 12)}
                </span>
              </div>

              <p className="text-sm text-[var(--text-muted)]">
                Source: <strong className="text-[var(--text)]">{plan.sourceSpaceName || plan.sourceSpace}</strong> · Format:{' '}
                <code className="font-mono">{plan.format}</code>
              </p>

              {plan.manifest ? (
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                  {[
                    ['Agents', plan.manifest.agents],
                    ['Plans', plan.manifest.plans],
                    ['Jobs', plan.manifest.jobs],
                    ['Decisions', plan.manifest.decisions],
                    ['Traces', plan.manifest.traces],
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
              ) : null}

              {plan.manifest?.sampleAgents?.length || plan.manifest?.samplePlans?.length ? (
                <details className="lm-tint">
                  <summary className="lm-summary">
                    Peek inside bundle ({plan.manifest.sampleAgents?.length || 0} sample agents,{' '}
                    {plan.manifest.samplePlans?.length || 0} sample plans)
                  </summary>
                  <div className="mt-3 grid gap-4 sm:grid-cols-2">
                    {plan.manifest.sampleAgents?.length ? (
                      <div>
                        <p className="mb-1.5 text-[13px] text-[var(--text-muted)]">
                          Agents
                        </p>
                        <ul className="space-y-1">
                          {plan.manifest.sampleAgents.map((a: any) => (
                            <li key={a.id} className="text-[var(--text)]">
                              <code className="font-mono">{a.id}</code>
                              {a.role ? <span className="text-[var(--text-muted)]"> — {a.role}</span> : null}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                    {plan.manifest.samplePlans?.length ? (
                      <div>
                        <p className="mb-1.5 text-[13px] text-[var(--text-muted)]">
                          Plans
                        </p>
                        <ul className="space-y-1">
                          {plan.manifest.samplePlans.map((pl: any) => (
                            <li key={pl.id} className="font-medium text-[var(--text)]">
                              {pl.title}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                  </div>
                </details>
              ) : null}

              <div className="flex flex-wrap gap-3">
                <label className="lm-tint lm-form-check">
                  <input
                    type="radio"
                    name="dest"
                    checked={destination === 'new'}
                    onChange={() => {
                      setDestination('new');
                      if (bundlePayload && bundleEncoding) runPlan(bundlePayload, bundleEncoding, 'new', conflictMode);
                    }}
                  />
                  <span>Create a new space (recommended)</span>
                </label>
                <label className="lm-tint lm-form-check">
                  <input
                    type="radio"
                    name="dest"
                    checked={destination === 'current'}
                    onChange={() => {
                      setDestination('current');
                      if (bundlePayload && bundleEncoding) runPlan(bundlePayload, bundleEncoding, 'current', conflictMode);
                    }}
                  />
                  <span>Merge into {initial.spaceName}</span>
                </label>
              </div>

              {destination === 'new' ? (
                <div className="space-y-1.5">
                  <label className="block text-[13px] font-medium text-[var(--text-muted)]" htmlFor="new-space-name">
                    New space name
                  </label>
                  <input
                    id="new-space-name"
                    maxLength={80}
                    value={newSpaceName}
                    onChange={(e) => setNewSpaceName(e.target.value)}
                    className="lm-form-field max-w-md"
                  />
                  {plan.quota ? (
                    <p className="text-[13px] text-[var(--text-muted)]">
                      Workspace space quota: {plan.quota.activeSpaces} / {plan.quota.maxSpaces} active spaces.
                    </p>
                  ) : null}
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex flex-wrap gap-4 text-[13px] text-[var(--text-muted)]">
                    <span>
                      Would create: <strong className="font-mono text-[var(--text)]">{plan.wouldCreate}</strong>
                    </span>
                    <span>
                      Conflicts: <strong className="font-mono text-[var(--text)]">{plan.conflicts?.length || 0}</strong>
                    </span>
                    <span>
                      Would overwrite: <strong className="font-mono text-[var(--text)]">{plan.wouldOverwrite || 0}</strong>
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-3">
                    <label className="lm-tint lm-form-check">
                      <input
                        type="radio"
                        name="conflict-mode"
                        checked={conflictMode === 'skip'}
                        onChange={() => {
                          setConflictMode('skip');
                          if (bundlePayload && bundleEncoding) runPlan(bundlePayload, bundleEncoding, 'current', 'skip');
                        }}
                      />
                      <span>Skip existing keys (safe)</span>
                    </label>
                    <label className="lm-tint lm-form-check">
                      <input
                        type="radio"
                        name="conflict-mode"
                        checked={conflictMode === 'overwrite'}
                        onChange={() => {
                          setConflictMode('overwrite');
                          if (bundlePayload && bundleEncoding) runPlan(bundlePayload, bundleEncoding, 'current', 'overwrite');
                        }}
                      />
                      <span>Overwrite existing keys</span>
                    </label>
                  </div>
                  {needsConfirm ? (
                    <label className="lm-form-label">
                      <span className="text-[var(--text-muted)]">
                        Type <code className="font-mono text-[var(--text)]">{shortHash(plan.checksum, 12)}</code> to confirm overwrite
                      </span>
                      <input
                        value={confirmHash}
                        onChange={(e) => setConfirmHash(e.target.value)}
                        className="lm-form-field max-w-xs font-mono"
                      />
                    </label>
                  ) : null}
                </div>
              )}

              {noQuota ? (
                <p role="alert" className="lm-note" data-tone="warning">
                  Workspace is at its active space limit ({plan.quota.activeSpaces}/{plan.quota.maxSpaces}). Archive a space or merge into an existing space.
                </p>
              ) : null}

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={applying || planning || noQuota}
                  onClick={handleImportApply}
                  className={MAIN_BUTTON}
                >
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {applying
                      ? 'Importing space…'
                      : destination === 'new'
                        ? `Create "${newSpaceName || 'Imported space'}" & import`
                        : 'Apply import'}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={applying}
                  onClick={() => {
                    setFileName('');
                    setBundlePayload(null);
                    setBundleEncoding(null);
                    setPlan(null);
                    setImportError('');
                    setConfirmHash('');
                  }}
                  className={ACTION_BUTTON}
                >
                  Choose different file
                </button>
              </div>
            </section>
          ) : null}

          {importDone ? (
            <div role="status" className="lm-note" data-tone="success">
              <strong>Import complete.</strong> Created {importDone.written?.created || 0} keys
              {importDone.written?.overwritten ? `, updated ${importDone.written.overwritten}` : ''}. Connect fresh agent keys in{' '}
              <Link href={`/space/${importDone.spaceRecord?.id || initial.spaceId}/access`} className="font-semibold underline">
                Agent access
              </Link>
              .
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
