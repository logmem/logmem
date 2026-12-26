'use client';

// Gives a job or a task to another owner. A manager names the new owner and says why.
import { useEffect, useRef, useState } from 'react';
import { useAuth } from '@clerk/nextjs';
import { ActionDialog } from '../../../../../components/ui';
import { shortName } from '../../../../../lib/inbox-model.mjs';
import { withTimeout } from '../../../../../lib/live-model.mjs';
import type { RunSpaceAction } from './use-space-action';

const FOCUS =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]';

export interface ReassignTarget {
  type: 'job' | 'task';
  id: string;
  title: string;
  /** The stored owner when the form opened. The server refuses the change when it is another one now. */
  owner: string;
}
interface Assignee {
  id: string;
  label: string;
}

export function ReassignDialog({
  space,
  target,
  run,
  refresh = true,
  onSaved,
  onClose,
}: {
  space: string;
  target: ReassignTarget;
  run: RunSpaceAction;
  /** False when the page closes after the change. */
  refresh?: boolean;
  onSaved: (message: string) => void;
  onClose: () => void;
}) {
  const { getToken } = useAuth();
  const [to, setTo] = useState('');
  const [list, setList] = useState<{ agents: Assignee[]; people: Assignee[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  // The same choice and reason keep their id, so a second try after a lost answer saves once.
  const request = useRef<{ key: string; id: string } | null>(null);

  useEffect(() => {
    let gone = false;
    setFailed(false);
    const read = () => fetch(`/api/space/${encodeURIComponent(space)}/assignees?type=${target.type}`, { cache: 'no-store', redirect: 'manual', signal: AbortSignal.timeout(30_000) });
    (async () => {
      let res = await read();
      // The sign-in token lives for a minute, so a stale one gets one renewal.
      if (res.type === 'opaqueredirect') {
        await withTimeout(getToken({ skipCache: true }));
        res = await read();
      }
      if (!res.ok) throw new Error(`assignees ${res.status}`);
      const next = await res.json();
      if (!gone) setList(next);
    })().catch(() => { if (!gone) setFailed(true); });
    return () => { gone = true; };
    // getToken may change on each render. The list is read once for each opening or retry.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [space, target.type, attempt]);

  const others = (rows: Assignee[] = []) => rows.filter((r) => r.id !== target.owner);
  const agents = others(list?.agents);
  const people = others(list?.people);
  const nobody = list !== null && agents.length + people.length === 0;
  const name = [...agents, ...people].find((r) => r.id === to)?.label ?? shortName(to);
  const options = (rows: Assignee[]) => rows.map((r) => <option key={r.id} value={r.id}>{r.label.replace(/^human:/, '')}</option>);

  return (
    <ActionDialog
      title={`Reassign: ${target.title}`}
      detail={
        <div className="space-y-3 text-sm text-[var(--text-muted)]">
          <p className="break-words">Now: {target.owner ? shortName(target.owner) : 'no owner'}. Progress and decision rights stay as they are.</p>
          <label className="block space-y-1">
            <span className="block text-xs font-medium">New owner</span>
            <select
              required
              value={to}
              disabled={!list}
              onChange={(e) => setTo(e.target.value)}
              className={`min-h-[44px] w-full rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text)] ${FOCUS}`}
            >
              <option value="">{list ? 'Choose an owner' : failed ? 'Not loaded' : 'Loading owners…'}</option>
              {people.length > 0 && <optgroup label="People">{options(people)}</optgroup>}
              {agents.length > 0 && <optgroup label="Agents">{options(agents)}</optgroup>}
            </select>
          </label>
          {nobody && <p>{target.type === 'task' ? 'No other person can edit this space. Invite one on the Team page.' : 'There is no other owner to choose.'}</p>}
          {failed && (
            <p role="alert" className="text-[var(--danger)]">
              The owners could not be read.{' '}
              <button type="button" onClick={() => setAttempt((n) => n + 1)} className={`min-h-[32px] font-medium underline ${FOCUS}`}>Try again</button>
            </p>
          )}
        </div>
      }
      fieldLabel="Why does it move?"
      submitLabel="Reassign"
      required
      maxLength={1000}
      onSubmit={async (reason) => {
        if (!to) return 'Choose an owner.';
        const key = JSON.stringify([to, reason]);
        if (request.current?.key !== key) request.current = { key, id: crypto.randomUUID() };
        const res = await run('reassign', { type: target.type, id: target.id, to, reason, expected_owner: target.owner, request_id: request.current.id }, { refresh });
        if (!res.ok) return res.error;
        onSaved(`Reassigned to ${name === 'You' ? 'you' : name.replace(/^human:/, '')}.`);
        return null;
      }}
      onClose={onClose}
    />
  );
}
