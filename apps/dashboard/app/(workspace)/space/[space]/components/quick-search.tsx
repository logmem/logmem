'use client';

// Quick search: Cmd or Ctrl K. A native <dialog> traps focus, closes on Escape and returns focus.
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@clerk/nextjs';
import { usePageChange } from './page-change';
import { pageItems, searchRows } from '../../../../../lib/search-model.mjs';
import { withTimeout } from '../../../../../lib/live-model.mjs';

interface Item { kind: string; label: string; sub: string; href: string }
interface Row extends Omit<Item, 'href'> { key: string; href: string | null }
type Data = { items: Item[]; missed: number };

export function QuickSearch({ space, open, onOpen, onClose }: { space: string; open: boolean; onOpen: () => void; onClose: () => void }) {
  const latest = useRef({ open, onOpen, onClose });
  useEffect(() => { latest.current = { open, onOpen, onClose }; });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'k' || !(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey || e.repeat) return;
      const { open: isOpen, onOpen: show, onClose: hide } = latest.current;
      // Another dialog may hold typed text, so search does not open above it.
      if (!isOpen && document.querySelector('dialog[open], [aria-modal="true"]')) return;
      e.preventDefault();
      if (isOpen) hide();
      else show();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  // The last list stays between two searches, so the next one starts at once and is then brought up to date.
  const [data, setData] = useState<Data | null>(null);
  return open ? <SearchDialog space={space} data={data} setData={setData} onClose={onClose} /> : null;
}

function SearchDialog({ space, data, setData, onClose }: { space: string; data: Data | null; setData: (d: Data) => void; onClose: () => void }) {
  const router = useRouter();
  const { start } = usePageChange();
  const { getToken } = useAuth();
  const ref = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState('');
  // The key of the picked row, not its number: the rows move when the list arrives.
  const [picked, setPicked] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [attempt, setAttempt] = useState(0);
  const [opening, setOpening] = useState<string | null>(null);
  const [pending, startOpen] = useTransition();
  const id = useId();

  // A layout effect closes the dialog while it is still in the page. Only then does the browser return the focus.
  useLayoutEffect(() => {
    const el = ref.current;
    if (el && !el.open) el.showModal();
    return () => el?.close();
  }, []);

  useEffect(() => {
    let gone = false;
    const read = () => fetch(`/api/space/${encodeURIComponent(space)}/search`, { cache: 'no-store', redirect: 'manual', signal: AbortSignal.timeout(30_000) });
    (async () => {
      let res = await read();
      // The sign-in token lives for a minute, so a stale one gets one renewal.
      if (res.type === 'opaqueredirect') {
        await withTimeout(getToken({ skipCache: true }));
        res = await read();
      }
      if (!res.ok) throw new Error(`search ${res.status}`);
      const next = await res.json();
      if (gone) return;
      setData(next);
      setState('ready');
    })().catch(() => { if (!gone) setState('failed'); });
    return () => { gone = true; };
    // getToken may change on each render. The list is read once for each opening or retry.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [space, attempt]);

  // The box stays until the next page is ready, then it closes.
  useEffect(() => {
    if (opening && !pending) onClose();
  }, [opening, pending, onClose]);

  const items = useMemo(() => [...pageItems(space), ...(data?.items ?? [])], [data, space]);
  const rows = useMemo(() => searchRows(items, query, { space, showAll, keep: picked ?? '' }) as Row[], [items, query, space, showAll, picked]);
  // Without a pick, the first row. A picked row that is gone gives none, so Enter never opens another item.
  const at = picked === null ? Math.min(0, rows.length - 1) : rows.findIndex((r) => r.key === picked);

  useEffect(() => {
    document.getElementById(`${id}-${at}`)?.scrollIntoView({ block: 'nearest' });
  }, [at, id, rows]);

  const choose = (row: Row | undefined) => {
    if (!row || opening) return;
    if (!row.href) {
      // The first row that was hidden takes the place of this one.
      setPicked((searchRows(items, query, { space, showAll: true }) as Row[])[at]?.key ?? null);
      setShowAll(true);
      return;
    }
    const { href } = row;
    setOpening(row.key);
    startOpen(() => router.push(href));
    // The outline of the page is the answer, so the box does not have to stay.
    if (start(href)) onClose();
  };

  return (
    <dialog
      ref={ref}
      aria-label="Search this space"
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClose={(e) => { if (!e.currentTarget.open) onClose(); }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      className="mx-auto mb-auto mt-[10vh] w-[min(560px,calc(100vw-2rem))] rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-0 text-[var(--text)] shadow-[var(--shadow-3)] backdrop:bg-black/40"
    >
      <div className="flex max-h-[75vh] flex-col">
        <input
          autoFocus
          type="text"
          role="combobox"
          aria-expanded="true"
          aria-controls={`${id}-list`}
          aria-activedescendant={at >= 0 ? `${id}-${at}` : undefined}
          aria-autocomplete="list"
          aria-label="Search jobs, agents, plans and pages"
          placeholder="Jump to a job, agent, plan or page"
          autoComplete="off"
          spellCheck={false}
          maxLength={200}
          value={query}
          onChange={(e) => { setQuery(e.target.value); setPicked(null); setShowAll(false); }}
          onKeyDown={(e) => {
            // Enter that ends an input method, as for Japanese, is not a choice.
            if (e.nativeEvent.isComposing) return;
            if (e.key === 'ArrowDown') { e.preventDefault(); setPicked(rows[at + 1]?.key ?? rows[at]?.key ?? null); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setPicked(rows[Math.max(0, at - 1)]?.key ?? null); }
            else if (e.key === 'Enter') { e.preventDefault(); choose(rows[at]); }
          }}
          className="min-h-[52px] w-full shrink-0 border-b border-[var(--border)] bg-transparent px-4 text-base text-[var(--text)] outline-none placeholder:text-[var(--text-subtle)] md:text-sm"
        />
        <ul id={`${id}-list`} role="listbox" aria-label="Results" className="min-h-0 flex-1 overflow-y-auto p-2">
          {rows.map((row, n) => (
            <li
              key={row.key}
              id={`${id}-${n}`}
              role="option"
              aria-selected={n === at}
              onMouseMove={() => { if (n !== at) setPicked(row.key); }}
              onClick={() => choose(row)}
              className={`flex min-h-[44px] cursor-pointer items-center gap-3 rounded-[var(--radius-md)] px-3 py-2 text-sm ${n === at ? 'bg-[var(--brand-subtle)]' : ''}`}
            >
              <span className="w-12 shrink-0 text-xs text-[var(--text-muted)]">{row.kind}</span>
              <span className="min-w-0 flex-1">
                <span className="block font-medium break-words">{row.label}</span>
                {row.sub && <span className="block truncate text-xs text-[var(--text-muted)]">{row.sub}</span>}
              </span>
              {opening === row.key && <span className="shrink-0 text-xs text-[var(--text-muted)]">Opening</span>}
            </li>
          ))}
        </ul>
        <div role="status" className="shrink-0 border-t border-[var(--border)] px-4 py-2 text-xs text-[var(--text-muted)]">
          {state === 'failed' ? (
            <span className="flex flex-wrap items-center gap-x-2">
              <span>{data ? 'The list could not be updated, so it may be old.' : 'Jobs, agents and plans could not be read. Only pages are listed.'}</span>
              <button type="button" onClick={() => { setState('loading'); setAttempt((n) => n + 1); }} className="min-h-[44px] font-medium text-[var(--link)] underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--focus)]">
                Try again
              </button>
            </span>
          ) : !data ? 'Reading jobs, agents and plans' : data.missed > 0 ? 'Some names could not be read, so a match can be missing.' : query.trim() && !rows.some((r) => r.key !== 'recall') ? 'No job, agent, plan or page matches.' : 'Arrow keys move. Enter opens. Esc closes.'}
        </div>
      </div>
    </dialog>
  );
}
