'use client';

// Setup on the Brief: connect an agent, save a first task, choose who works here. The space proves the first
// two. The browser keeps only what a person typed or chose, for this person and this space.
import Link from 'next/link';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Check } from 'lucide-react';
import type { SetupFacts } from '../../../../../lib/server/today';
import { CLIENTS, clientSetup, guidedLink, PHASES, readPrefs, setupProgress, taskAttempt } from '../../../../../lib/setup-model.mjs';
import { ACTION_BUTTON } from './action-button';
import { CopyPrompt } from './copy-prompt';
import { useSpaceAction } from './use-space-action';

const FOCUS =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]';
const MAIN = `inline-flex min-h-[44px] items-center rounded-[var(--radius-md)] bg-[var(--action)] px-4 text-sm font-semibold text-[var(--on-action)] hover:bg-[var(--action-hover)] disabled:opacity-50 ${FOCUS}`;
const LINK = `font-medium text-[var(--link)] underline ${FOCUS}`;

type Phase = 'agent' | 'task' | 'team';
type Prefs = { open: boolean | null; solo: boolean; client: string; title: string; job: { id: string; title: string } | null };
const LABEL: Record<Phase, string> = { agent: 'Connect an agent', task: 'Save a first task', team: 'Choose who works here' };
const SKILLS = [['logmem', 'Everyday work'], ['logmem-onboard-agent', 'Agent setup'], ['logmem-decisions', 'Decisions and approvals']];
const IDEAS = ['Write our product README', 'Draft social posts', 'Check my code'];

const out = (href: string, text: string) => <a href={href} target="_blank" rel="noopener noreferrer" className={LINK}>{text}</a>;

export function SetupGuide({ space, person, facts, canManage }: { space: string; person: string; facts: SetupFacts; canManage: boolean }) {
  const store = `lm-setup:${person}:${space}`;
  // Null until the browser is read. The server cannot know what is kept there.
  const [prefs, setPrefs] = useState<Prefs | null>(null);
  // The newest notes, for a save that ends after the person chose something else.
  const latest = useRef<Prefs | null>(null);
  const [picked, setPicked] = useState<Phase | null>(null);
  const run = useSpaceAction(space);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // An empty space opens the guide. It stays open when the first entry arrives.
  const [startOpen] = useState(facts.fresh);

  const keep = (next: Prefs) => {
    latest.current = next;
    setPrefs(next);
    try {
      localStorage.setItem(store, JSON.stringify(next));
    } catch {
      // The guide still works. It only forgets on a reload.
    }
  };
  useEffect(() => {
    let raw = null;
    try {
      raw = localStorage.getItem(store);
    } catch {
      // Storage is off in this browser.
    }
    const saved = readPrefs(raw) as Prefs;
    const link = guidedLink(window.location.search);
    // A guide that was finished on an earlier visit does not come back.
    if (!setupProgress(facts, saved.solo).next) saved.open = false;
    if (link) {
      saved.open = true;
      saved.client = link.client || saved.client;
      setPicked('agent');
      window.history.replaceState(null, '', window.location.pathname);
      keep(saved);
    } else {
      latest.current = saved;
      setPrefs(saved);
    }
    // Only the first state is read here. Later changes come from this screen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store]);

  const { done, count, next } = setupProgress(facts, prefs?.solo ?? false) as { done: Record<Phase, boolean>; count: number; next: Phase | null };
  const open = prefs?.open ?? startOpen;
  if (!next && !open) return null;
  // With only the team step left, the browser may already know the answer.
  if (!prefs && next === 'team') return null;
  const change = (part: Partial<Prefs>) => latest.current && keep({ ...latest.current, open, ...part });
  const phase: Phase = picked ?? next ?? 'team';

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!prefs || busy) return;
    if (!prefs.title.trim()) {
      setError('Write what needs to happen.');
      return;
    }
    const job = taskAttempt(prefs.title, prefs.job, () => crypto.randomUUID()) as { id: string; title: string };
    change({ job });
    setBusy(true);
    setError('');
    const res = await run('create_job', { job: job.id, title: job.title });
    setBusy(false);
    // The same title and id: the first try saved it.
    if (!res.ok && res.code !== 'job_exists') {
      setError(res.error);
      return;
    }
    if (latest.current) keep({ ...latest.current, title: '', job: null });
    // A person who opened another step stays there.
    setPicked((p) => (p === null || p === 'task' ? 'team' : p));
  };

  return (
    <section aria-labelledby="setup-h" className="rounded-[var(--radius-md)] border border-[var(--brand)] bg-[var(--surface)] font-sans">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="min-w-0">
          <h2 id="setup-h" className="font-heading text-base font-semibold text-[var(--text)]">{facts.fresh ? 'Your space is ready' : 'Set up this space'}</h2>
          <p role="status" className="text-sm text-[var(--text-muted)]">
            {count} of {PHASES.length} steps done.{' '}
            {next ? `Next: ${LABEL[next].toLowerCase()}.` : 'Setup is complete.'}
          </p>
        </div>
        <button type="button" aria-expanded={open} aria-controls="setup-steps" disabled={!prefs} onClick={() => change({ open: !open })} className={ACTION_BUTTON}>{open ? 'Close' : 'Continue setup'}</button>
      </div>

      {open && (
        <div id="setup-steps" className="space-y-4 border-t border-[var(--border)] p-4">
          <ol className="flex flex-wrap gap-2">
            {(PHASES as Phase[]).map((p, i) => (
              <li key={p}>
                <button type="button" aria-current={p === phase ? 'step' : undefined} onClick={() => { setPicked(p); setError(''); }} className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-[var(--radius-pill)] border px-3 text-xs font-medium ${p === phase ? 'border-[var(--brand)] bg-[var(--brand-subtle)] font-semibold text-[var(--brand)]' : 'border-[var(--border)] text-[var(--text-muted)] hover:border-[var(--border-strong)]'} ${FOCUS}`}>
                  {done[p] ? <Check aria-hidden="true" className="h-3.5 w-3.5" /> : <span aria-hidden="true">{i + 1}</span>}
                  {LABEL[p]}
                  {done[p] && <span className="sr-only"> (done)</span>}
                </button>
              </li>
            ))}
          </ol>

          {phase === 'agent' && <AgentStep space={space} canManage={canManage} agents={facts.agents} client={prefs?.client ?? ''} onClient={(client) => { setPicked('agent'); change({ client }); }} />}

          {phase === 'task' && (
            <form noValidate onSubmit={save} className="space-y-3">
              {facts.task && <p className="text-sm text-[var(--text)]">This space has a task. <Link href={`/space/${space}/work`} className={LINK}>Open Work</Link></p>}
              <div className="space-y-1">
                <label htmlFor="setup-task" className="block text-xs font-medium text-[var(--text-muted)]">What should your team build or fix?</label>
                <input id="setup-task" type="text" autoComplete="off" maxLength={120} disabled={!prefs || busy} value={prefs?.title ?? ''} onChange={(e) => { setPicked('task'); setError(''); change({ title: e.target.value }); }} className={`min-h-[44px] w-full rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text)] ${FOCUS}`} />
              </div>
              <div role="group" aria-label="Ideas" className="flex flex-wrap gap-2">
                {IDEAS.map((idea) => <button key={idea} type="button" disabled={!prefs || busy} onClick={() => { setPicked('task'); setError(''); change({ title: idea }); }} className={ACTION_BUTTON}>{idea}</button>)}
              </div>
              {error && <p role="alert" className="text-sm text-[var(--danger)]">{error}</p>}
              <button type="submit" disabled={!prefs || busy} className={MAIN}>{busy ? 'Saving…' : 'Save task'}</button>
            </form>
          )}

          {phase === 'team' && (
            <div className="space-y-3 text-sm text-[var(--text)]">
              <p>{facts.collaborator ? 'Another member can open this space.' : prefs?.solo ? 'You work here alone. You can invite people later.' : 'Invite a teammate, or say that you work here alone. This step is done when the teammate joins, not when you send the invitation.'}</p>
              <div className="flex flex-wrap items-center gap-2">
                {canManage && <Link href={`/space/${space}/settings?tab=members`} className={ACTION_BUTTON}>Invite a teammate</Link>}
                {!facts.collaborator && <button type="button" disabled={!prefs} aria-pressed={prefs?.solo ?? false} onClick={() => { setPicked('team'); change({ solo: !prefs?.solo, open: true }); }} className={ACTION_BUTTON}>I work here alone</button>}
              </div>
              {!canManage && <p className="text-[var(--text-muted)]">A workspace owner or admin can invite people.</p>}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <li className="space-y-2">
      <h3 className="text-sm font-semibold text-[var(--text)]">{title}</h3>
      {children}
    </li>
  );
}

function AgentStep({ space, canManage, agents, client, onClient }: { space: string; canManage: boolean; agents: string[]; client: string; onClient: (id: string) => void }) {
  const c = client ? clientSetup(client) : null;
  const wrote = c?.agent ? agents.includes(c.agent) : agents.length > 0;
  return (
    <div className="space-y-4 text-sm text-[var(--text)]">
      <div role="group" aria-label="Which AI do you use?" className="space-y-2">
        <p>Which AI do you use?</p>
        <div className="flex flex-wrap gap-2">
          {CLIENTS.map((x) => (
            <button key={x.id} type="button" aria-pressed={x.id === client} onClick={() => onClient(x.id)} className={`min-h-[36px] rounded-[var(--radius-pill)] border px-3 text-xs font-medium ${x.id === client ? 'border-[var(--brand)] bg-[var(--brand-subtle)] font-semibold text-[var(--brand)]' : 'border-[var(--border)] text-[var(--text)] hover:border-[var(--border-strong)]'} ${FOCUS}`}>{x.name}</button>
          ))}
        </div>
      </div>
      {c && (
        <ol key={client} className="space-y-4">
          <Part title={`1. Connect ${c.name}`}>
            {c.how === 'web' && <p>ChatGPT connects on the web or in the desktop app, not on an iPhone. Follow the {out(c.steps, 'ChatGPT setup guide')}, then come back here.</p>}
            {c.how === 'key' && (
              <p>
                It connects with a key for this space.{' '}
                {canManage ? <><Link href={`/space/${space}/access`} className={LINK}>Make a key in Agent access</Link> and keep it in the agent’s own secret store.</> : 'Ask a workspace owner or admin for one.'}{' '}
                Never paste a key into a chat.
              </p>
            )}
            {c.prompt && <><p>Paste this into {c.name}. It asks you to approve what it needs.</p><CopyPrompt text={c.prompt} label={`Copy the setup prompt for ${c.name}`} /></>}
            {c.how === 'prompt' && <p className="text-[var(--text-muted)]">Or connect it by hand: {out(c.steps, c.listed ? `steps for ${c.name}` : 'the connect page')}.</p>}
          </Part>
          <Part title="2. Start its first shift">
            {c.start ? <><p>After it connects, paste this. The agent reads the Brief and writes its first entry.</p><CopyPrompt text={c.start} label="Copy the start prompt" /></> : <p>After it connects, ask the agent to call logmem_start.</p>}
            <p className="text-[var(--text-muted)]">
              The rules it follows:{' '}
              {SKILLS.map(([id, label], i) => <span key={id}>{i > 0 && ', '}{out(`https://logmem.si/skills/${id}/SKILL.md`, label)}</span>)}.
            </p>
          </Part>
          <Part title="3. Check">
            <p role="status">
              {wrote ? `${c.agent ?? (agents.length === 1 ? agents[0] : 'An agent')} wrote an entry in this space. This does not prove that it is running now.` : agents.length ? `No entry from ${c.agent} yet. ${agents.length === 1 ? `${agents[0]} wrote one.` : `${agents.length} other agents wrote here.`}` : 'No agent wrote an entry here yet. This page shows it by itself when one does.'}
            </p>
          </Part>
        </ol>
      )}
    </div>
  );
}
