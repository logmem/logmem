'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Copy,
  ExternalLink,
  X,
  Network,
  CheckCheck,
  Search,
} from 'lucide-react';
import {
  buildFleetChips,
  buildPrompt,
  classify,
  filterArchiveEntries,
  filterItems,
  handoffMap,
  inboxSentence,
  paginate,
  relativeTime,
  shortName,
  sortDecisionsUrgency,
  splitHandoffs,
  tabCounts,
  whoLabel,
} from '../../../../../lib/inbox-model.mjs';
import type {
  InboxAgent,
  InboxArchiveEntry,
  InboxDecision,
  InboxItem,
  InboxReview,
  InboxTask,
} from '../../../../../lib/server/inbox';
import { toTrayItem } from '../../../../../lib/decisions-model.mjs';
import { requestHref } from '../../../../../lib/request-model.mjs';
import { ACTION_BUTTON } from './action-button';
import { OldestRequest, type OldestRequestData } from './oldest-request';
import { BatchFailures } from './batch-failures';
import { useDecisionAnswer, useDecisionBatch } from './use-decision-answer';
import { NudgeRequestDialog } from './nudge-request-dialog';
import { useRefresh } from './use-refresh';
import { useSpaceAction } from './use-space-action';
import {
  Count,
  LiveList,
  LiveMotion,
  useLiveRows,
  AgeBucketChips,
  AgentCombobox,
  AgentLogo,
  CopyId,
  DecisionApprovalTray,
  HeatMapXL,
  InboxUndoToast,
  KindChip,
  KnowledgeGraph,
  PageHeader,
  ROW_BUTTON,
  ROW_MAIN,
  ROW_QUIET,
  StatePanel,
  StatusStrip,
} from '../../../../../components/ui';
import type { HeatMapCell, KnowledgeGraphLink, KnowledgeGraphNode } from '../../../../../components/ui';

type BucketTab = 'all' | 'overdue' | 'awaiting';
type View = 'all' | 'decisions' | 'tasks' | 'reviews' | 'overdue' | 'archive';
type ArchiveWindow = 'all' | '1' | '7' | '30';

const PAGE_SIZE = 10;
const UNDO_MS = 4500;
const ARCHIVE_SHOWN = 40;
const STATE_LABEL: Record<string, string> = { active: 'Active', blocked: 'Blocked', silent: 'Silent', idle: 'Idle' };
const FOCUS =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]';

interface Props {
  space: string;
  oldest: OldestRequestData | null;
  items: InboxItem[];
  total: number;
  coverage: string;
  dataErrors: Array<{ type: string; id?: string }>;
  unavailable: boolean;
  decisions: InboxDecision[];
  tasks: InboxTask[];
  reviews: InboxReview[];
  agents: InboxAgent[];
  archive: InboxArchiveEntry[];
  sectionErrors?: {
    decisions?: string;
    fleet?: string;
    archive?: string;
  };
  person: string;
  canWrite: boolean;
  canApprove: boolean;
  now: number;
}

const when = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});

const jobOf = (entry: InboxArchiveEntry) => entry.where?.replace(/^job:/, '') || '';

function isEditableElement(target: EventTarget | null): boolean {
  if (!target || !(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toUpperCase();
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

export function InboxView({
  space,
  oldest,
  items,
  total,
  coverage,
  dataErrors,
  unavailable,
  decisions,
  tasks,
  reviews,
  agents,
  archive,
  sectionErrors = {},
  person,
  canWrite,
  canApprove,
  now,
}: Props) {
  const refresh = useRefresh();
  const run = useSpaceAction(space);
  const [view, setView] = useState<View>('all');
  const [agentFilter, setAgentFilter] = useState('');
  const [tab, setTab] = useState<BucketTab>('all');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState<InboxItem | null>(null);
  const [mapOpen, setMapOpen] = useState(false);
  const [mapMode, setMapMode] = useState<'network' | 'matrix'>('network');
  const [copied, setCopied] = useState('');

  const [showAllDecisions, setShowAllDecisions] = useState(false);
  const [agentSectionOpen, setAgentSectionOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);

  const [expandedText, setExpandedText] = useState<Set<string>>(new Set());

  // Optimistic review acknowledgement + Undo toast state
  const [selectedReviews, setSelectedReviews] = useState<Set<string>>(new Set());
  const [ackedJobs, setAckedJobs] = useState<Set<string>>(new Set());
  const [localArchive, setLocalArchive] = useState<InboxArchiveEntry[]>([]);
  const [undoState, setUndoState] = useState<{
    open: boolean;
    items: InboxReview[];
    message: string;
    status: 'pending' | 'restored' | 'error';
  }>({ open: false, items: [], message: '', status: 'pending' });
  const pendingRef = useRef<{ items: InboxReview[]; timer: ReturnType<typeof setTimeout> } | null>(null);
  const [notice, setNotice] = useState<{ message: string; error: boolean } | null>(null);
  const [savingJobs, setSavingJobs] = useState<Set<string>>(new Set());
  const [nudging, setNudging] = useState<InboxItem | null>(null);

  useEffect(() => {
    // An error stays until the person closes it.
    if (!notice || notice.error) return;
    const timer = setTimeout(() => setNotice(null), 6000);
    return () => clearTimeout(timer);
  }, [notice]);

  // Once the server no longer lists a review, its real entry is in the archive.
  useEffect(() => {
    const listed = new Set(reviews.map((r) => r.job));
    setAckedJobs((prev) => ([...prev].every((j) => listed.has(j)) ? prev : new Set([...prev].filter((j) => listed.has(j)))));
    setLocalArchive((prev) => (prev.every((a) => listed.has(jobOf(a))) ? prev : prev.filter((a) => listed.has(jobOf(a)))));
  }, [reviews]);

  // Archive filters
  const [archiveQuery, setArchiveQuery] = useState('');
  const [archiveAgent, setArchiveAgent] = useState('');
  const [archiveWindow, setArchiveWindow] = useState<ArchiveWindow>('all');

  // Keyboard navigation
  const comboboxInputRef = useRef<HTMLInputElement>(null);

  const agentOptions = useMemo(() => {
    const set = new Set<string>();
    items.forEach((i) => {
      if (i.to) set.add(shortName(i.to));
      if (i.from) set.add(shortName(i.from));
    });
    agents.forEach((a) => {
      if (a.id) set.add(shortName(a.id));
    });
    [...archive, ...decisions, ...tasks].forEach((e) => {
      if (e.by) set.add(shortName(e.by));
    });
    reviews.forEach((r) => {
      if (r.owner) set.add(shortName(r.owner));
    });
    return [...set].filter((s) => s && s !== 'unknown').sort((a, b) => a.localeCompare(b));
  }, [items, agents, archive, decisions, tasks, reviews]);

  // One filter for every list on the page.
  const byAgent = useCallback(
    (...refs: Array<string | undefined>) => {
      const q = agentFilter.trim().toLowerCase();
      return !q || refs.some((ref) => shortName(ref).toLowerCase() === q);
    },
    [agentFilter],
  );
  const agentFilteredItems = useMemo(() => items.filter((i) => byAgent(i.to, i.from)), [items, byAgent]);
  const shownTasks = useMemo(() => tasks.filter((t) => byAgent(t.by)), [tasks, byAgent]);

  const { human: humanQueueAll, agentToAgent: agentQueueAll } = useMemo(
    () => splitHandoffs(agentFilteredItems),
    [agentFilteredItems],
  );

  const counts = useMemo(() => tabCounts(agentFilteredItems, now), [agentFilteredItems, now]);
  // The age choice belongs to the handoffs between agents. Only the Overdue view narrows both lists.
  const shownHumanQueue = useMemo(() => filterItems(humanQueueAll, view === 'overdue' ? 'overdue' : 'all', now), [humanQueueAll, view, now]);
  const shownAgentQueue = useMemo(() => filterItems(agentQueueAll, tab, now), [agentQueueAll, tab, now]);
  const pg = useMemo(() => paginate(shownAgentQueue, page, PAGE_SIZE), [shownAgentQueue, page]);
  const map = useMemo(() => handoffMap(items), [items]);
  const requestMapData = useMemo(() => {
    const DAY_MS = 86_400_000;
    const H_MS = 3_600_000;
    const ageBandOf = (ms: number): 'fresh' | 'slow' | 'stale' =>
      ms > 7 * DAY_MS ? 'stale' : ms > DAY_MS ? 'slow' : 'fresh';
    const ageLabelOf = (ms: number): string =>
      ms >= DAY_MS ? `${Math.round(ms / DAY_MS)} d` : `${Math.max(1, Math.round(ms / H_MS))} h`;

    const agentSet = new Set<string>();
    const waitMap = new Map<string, { waiting: number; late: number }>();
    const cells: Record<string, HeatMapCell & { maxAge: number }> = {};
    let delayedCount = 0;
    let oldestAge = 0;

    for (const item of items) {
      const from = shortName(item.from);
      const to = shortName(item.to);
      if (!from || !to || from === to) continue;
      agentSet.add(from);
      agentSet.add(to);
      const age = Math.max(0, now - Number(item.created_at || now));
      const band = ageBandOf(age);
      if (band !== 'fresh') delayedCount += 1;
      if (age > oldestAge) oldestAge = age;

      const w = waitMap.get(to) || { waiting: 0, late: 0 };
      w.waiting += 1;
      if (band !== 'fresh') w.late += 1;
      waitMap.set(to, w);

      const key = `${from}>${to}`;
      const existing = cells[key];
      if (!existing) {
        cells[key] = { from, to, count: 1, band, label: ageLabelOf(age), maxAge: age };
      } else {
        existing.count += 1;
        if (age >= existing.maxAge) {
          existing.maxAge = age;
          existing.band = band;
          existing.label = ageLabelOf(age);
        }
      }
    }

    const agentsList = [...agentSet].sort((a, b) => a.localeCompare(b));
    const nodes: KnowledgeGraphNode[] = agentsList.map((id) => ({
      id,
      label: id,
      waiting: waitMap.get(id)?.waiting ?? 0,
      late: waitMap.get(id)?.late ?? 0,
    }));
    const links: KnowledgeGraphLink[] = Object.values(cells).map((c) => ({
      source: c.from,
      target: c.to,
      count: c.count,
      label: c.label,
      band: c.band,
    }));

    return {
      agents: agentsList,
      cells,
      nodes,
      links,
      delayedCount,
      oldestLabel: oldestAge > 0 ? ageLabelOf(oldestAge) : '0 h',
    };
  }, [items, now]);

  const sortedDecisions = useMemo(() => sortDecisionsUrgency(decisions.filter((d) => byAgent(d.by))) as InboxDecision[], [decisions, byAgent]);
  const visibleDecisions = showAllDecisions ? sortedDecisions : sortedDecisions.slice(0, 3);

  const visibleReviews = useMemo(
    () => reviews.filter((r) => !ackedJobs.has(r.job) && byAgent(r.owner)),
    [reviews, ackedJobs, byAgent],
  );

  const fleet = useMemo(() => buildFleetChips(agents, now, 8), [agents, now]);

  const combinedArchive = useMemo(() => {
    const seen = new Set<string>();
    const merged: InboxArchiveEntry[] = [];
    for (const entry of [...localArchive, ...archive]) {
      if (!entry.id || seen.has(entry.id)) continue;
      seen.add(entry.id);
      if (byAgent(entry.by)) merged.push(entry);
    }
    return merged.sort((a, b) => (b.ts || 0) - (a.ts || 0));
  }, [localArchive, archive, byAgent]);

  const filteredArchive = useMemo(
    () =>
      filterArchiveEntries(
        combinedArchive,
        { query: archiveQuery, agent: archiveAgent, windowDays: archiveWindow },
        now,
      ) as InboxArchiveEntry[],
    [combinedArchive, archiveQuery, archiveAgent, archiveWindow, now],
  );

  const scrollToSection = useCallback((sectionId: string) => {
    const el = document.getElementById(sectionId);
    if (!el) return;
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ block: 'start', behavior: reduced ? 'auto' : 'smooth' });
  }, []);

  // The browser looks for the section before the list is drawn, so on a full load it can miss it.
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (id.startsWith('inbox-') && window.scrollY === 0) document.getElementById(id)?.scrollIntoView({ block: 'start' });
  }, []);

  const toggleExpand = (key: string) =>
    setExpandedText((prev) => {
      const next = new Set(prev);
      next.has(key) ? next.delete(key) : next.add(key);
      return next;
    });

  const copy = useCallback(async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(label);
    } catch {
      setCopied('Copy blocked by the browser');
    }
    setTimeout(() => setCopied(''), 2500);
  }, []);

  const commitReviews = useCallback(
    async (batch: InboxReview[], leaving = false) => {
      const failed: Array<{ item: InboxReview; error: string }> = [];
      const save = async (item: InboxReview) => {
        const res = await run('confirm_done', { job: item.job }, { refresh: false });
        if (!res.ok) failed.push({ item, error: res.error });
      };
      // A page that closes only sends what it starts now.
      const size = leaving ? batch.length : 6;
      for (let i = 0; i < batch.length; i += size) await Promise.all(batch.slice(i, i + size).map(save));
      refresh();
      if (failed.length === 0) return;
      const failedIds = new Set(failed.map((f) => f.item.job));
      setAckedJobs((prev) => new Set([...prev].filter((j) => !failedIds.has(j))));
      setLocalArchive((prev) => prev.filter((a) => !failedIds.has(jobOf(a))));
      setNotice({
        error: true,
        message: `${failed.length === 1 ? `“${failed[0].item.summary}” is not saved.` : `${failed.length} reviews are not saved.`} ${failed[0].error}`,
      });
    },
    [refresh, run],
  );

  /** Save the reviews that still wait in the Undo window. */
  const flushReviews = useCallback(
    (leaving = false) => {
      const pending = pendingRef.current;
      if (!pending) return;
      clearTimeout(pending.timer);
      pendingRef.current = null;
      // Undo no longer works from here. A page restored by Back must not still show it.
      setUndoState((cur) => ({ ...cur, open: false }));
      void commitReviews(pending.items, leaving);
    },
    [commitReviews],
  );

  const startAcknowledge = useCallback(
    (batch: InboxReview[]) => {
      const valid = batch.filter((item) => !ackedJobs.has(item.job));
      if (valid.length === 0) return;
      // Undo covers the newest batch only, so the one before it is saved now.
      flushReviews();
      const ts = Date.now();
      const ids = new Set(valid.map((i) => i.job));
      setAckedJobs((prev) => new Set([...prev, ...ids]));
      setSelectedReviews((prev) => new Set([...prev].filter((j) => !ids.has(j))));
      setLocalArchive((prev) => [
        ...valid.map((item) => ({
          id: `ack:${item.job}:${ts}`,
          kind: 'done',
          by: 'you',
          ts,
          summary: `Confirmed done: ${item.summary}`,
          where: `job:${item.job}`,
        })),
        ...prev,
      ]);
      setUndoState({
        open: true,
        items: valid,
        status: 'pending',
        message: `Confirmed ${valid.length} job${valid.length === 1 ? '' : 's'} done`,
      });
      const timer = setTimeout(() => flushReviews(), UNDO_MS);
      pendingRef.current = { items: valid, timer };
    },
    [ackedJobs, flushReviews],
  );

  const handleUndo = useCallback(() => {
    const pending = pendingRef.current;
    setUndoState({ open: false, items: [], message: '', status: 'restored' });
    if (!pending) return;
    clearTimeout(pending.timer);
    pendingRef.current = null;
    const jobs = new Set(pending.items.map((i) => i.job));
    setAckedJobs((prev) => new Set([...prev].filter((j) => !jobs.has(j))));
    setLocalArchive((prev) => prev.filter((a) => !jobs.has(jobOf(a))));
  }, []);

  const handleDismissUndo = useCallback(() => {
    setUndoState((cur) => ({ ...cur, open: false }));
    flushReviews();
  }, [flushReviews]);

  // Leaving the screen or closing the tab saves the pending reviews. It does not drop them.
  const flushRef = useRef(flushReviews);
  useEffect(() => {
    flushRef.current = flushReviews;
  }, [flushReviews]);
  useEffect(() => {
    const leave = () => flushRef.current(true);
    window.addEventListener('pagehide', leave);
    return () => {
      window.removeEventListener('pagehide', leave);
      leave();
    };
  }, []);

  const keepOpen = async (item: InboxReview) => {
    if (savingJobs.has(item.job)) return;
    setSavingJobs((prev) => new Set(prev).add(item.job));
    const res = await run('keep_open', { job: item.job });
    setSavingJobs((prev) => new Set([...prev].filter((j) => j !== item.job)));
    setNotice(
      res.ok
        ? { error: false, message: `“${item.summary}” stays open. It comes back here only after the job changes.` }
        : { error: true, message: `“${item.summary}” is not saved. ${res.error}` },
    );
  };

  const answerDecision = useDecisionAnswer(space, (message) => setNotice({ error: false, message }));
  const batch = useDecisionBatch(space, (message) => setNotice({ error: false, message }));

  const canNudge = (item: InboxItem) => canWrite && !String(item.to).startsWith('human:');
  const startNudge = (item: InboxItem) => setNudging(item);

  // Keyboard shortcuts: j/k move, a act, c comment, / filter (keep Cmd+K untouched)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'Escape') {
        if (mapOpen) setMapOpen(false);
        return;
      }
      if (isEditableElement(e.target)) return;
      // The keys act on the list, so they are off while a dialog covers it.
      if (document.querySelector('dialog[open], [aria-modal="true"]')) return;
      if (e.key === '/') {
        e.preventDefault();
        comboboxInputRef.current?.focus();
        comboboxInputRef.current?.select();
        return;
      }
      // A list that the filter hides has no place on the page, so the keys skip it.
      const every = [...document.querySelectorAll<HTMLElement>('[data-cockpit-item]')];
      const nodes = every.filter((n) => n.offsetParent !== null && !n.inert);
      if (nodes.length === 0) return;
      // The highlighted item itself is the position. An index would point elsewhere after a refresh.
      const at = nodes.findIndex((n) => n.hasAttribute('data-kb-active'));
      if (e.key === 'j' || e.key === 'k') {
        e.preventDefault();
        const next = e.key === 'j' ? (at + 1) % nodes.length : at > 0 ? at - 1 : nodes.length - 1;
        every.forEach((n) => {
          if (n === nodes[next]) n.setAttribute('data-kb-active', 'true');
          else n.removeAttribute('data-kb-active');
        });
        nodes[next].scrollIntoView({ block: 'nearest' });
        return;
      }
      // These keys can save an answer, so they need a highlighted item and one press each.
      const activeNode = nodes[at];
      if (!activeNode || e.repeat) return;
      if (e.key === 'a') {
        const primary = activeNode.querySelector<HTMLButtonElement>('[data-kb-primary]');
        if (primary && !primary.disabled) {
          e.preventDefault();
          primary.click();
        }
      } else if (e.key === 'c') {
        const comment = activeNode.querySelector<HTMLElement>('[data-kb-comment]');
        if (comment) {
          e.preventDefault();
          comment.click();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mapOpen]);

  const agentCounts = tabCounts(agentQueueAll, now);
  const bucketOptions = [
    { id: 'all' as BucketTab, label: 'All', count: agentCounts.all, alwaysEnabled: true },
    { id: 'overdue' as BucketTab, label: 'Overdue', count: agentCounts.overdue },
    { id: 'awaiting' as BucketTab, label: 'Awaiting response', count: agentCounts.awaiting },
  ];

  const humanTotal = humanQueueAll.length + shownTasks.length;
  const waiting = sortedDecisions.length + humanTotal + visibleReviews.length;
  const pageIds = pg.rows.map((r: InboxItem) => r.id);
  const allOnPage = pageIds.length > 0 && pageIds.every((id: string) => selected.has(id));
  const toggleSelect = (id: string) =>
    setSelected((s) => {
      const n = new Set(s);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });
  const togglePage = () =>
    setSelected((s) => {
      const n = new Set(s);
      allOnPage ? pageIds.forEach((id: string) => n.delete(id)) : pageIds.forEach((id: string) => n.add(id));
      return n;
    });

  // These buttons answer for many reviews at once, so they take only the ones on screen.
  const reviewList = useLiveRows(visibleReviews, (r) => r.job, { at: now, view: `${agentFilter}|${view}` });
  const shownReviews = reviewList.active;
  const allReviewsSelected =
    shownReviews.length > 0 && shownReviews.every((r) => selectedReviews.has(r.job));
  const selectedReviewBatch = shownReviews.filter((r) => selectedReviews.has(r.job));

  const shows = (section: 'decisions' | 'tasks' | 'reviews' | 'agents' | 'archive') =>
    view === 'all' || view === section || (view === 'overdue' && (section === 'agents' || (section === 'tasks' && shownHumanQueue.length > 0)));
  const humanRows = view === 'overdue' ? [] : shownTasks;

  const pickBucket = (next: BucketTab) => {
    setTab(next);
    setPage(1);
    if (view === 'overdue' && next !== 'overdue') setView('all');
  };
  const pickView = (next: View) => {
    setView(next);
    if (next === 'archive') setArchiveOpen(true);
    if (next === 'overdue') setAgentSectionOpen(true);
    if (next === 'overdue' || view === 'overdue') {
      setTab(next === 'overdue' ? 'overdue' : 'all');
      setPage(1);
    }
    // A long list can end above the screen after a choice, so go back to where the lists start.
    requestAnimationFrame(() => {
      const top = document.getElementById('inbox-lists');
      if (top && top.getBoundingClientRect().top < 0) scrollToSection('inbox-lists');
    });
  };
  const showAgentHandoffs = (agent: string) => {
    setAgentFilter(agent);
    if (view !== 'overdue') setView('all');
    setAgentSectionOpen(true);
    setPage(1);
    setMapOpen(false);
  };

  const views: Array<[View, string, number]> = [
    ['all', 'All', waiting],
    ['decisions', 'Decisions', sortedDecisions.length],
    ['tasks', 'Tasks', humanTotal],
    ['reviews', 'Reviews', visibleReviews.length],
    ...(counts.overdue > 0 || view === 'overdue' ? [['overdue', 'Overdue', counts.overdue] as [View, string, number]] : []),
    ['archive', 'Archive', combinedArchive.length],
  ];
  // The first item that a person can answer gets the one main button of the page.
  const lead =
    shows('decisions') && visibleDecisions.length ? 'decisions' : shows('tasks') && humanRows.length ? 'tasks' : 'reviews';
  const allHuman = splitHandoffs(items).human;
  const allReviews = reviews.filter((r) => !ackedJobs.has(r.job));
  const sentence = inboxSentence({
    waiting: decisions.length + allHuman.length + tasks.length + allReviews.length,
    overdue: tabCounts(items, now).overdue,
    mine:
      decisions.every((d) => canApprove && (!d.to || d.to === person)) &&
      allHuman.every((i: InboxItem) => i.to === person) &&
      (canWrite || allReviews.length === 0),
    partial: unavailable || Boolean(sectionErrors.decisions || sectionErrors.fleet),
  });
  // An empty list under a filter says so. It does not speak for the whole Inbox.
  const none = (whole: string) => (agentFilter ? `Nothing here matches the agent filter “${agentFilter}”.` : whole);
  const who = (ref?: string) => whoLabel(ref, person) ?? 'unknown';
  const meta = (...parts: Array<string | null | undefined | false>) => parts.filter(Boolean).join(' · ');

  const selectionBar = (rows: InboxItem[]) =>
    rows.some((r) => selected.has(r.id)) && (
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-md)] bg-[var(--brand-subtle)] py-1 pl-3.5 pr-1.5 text-[13px] text-[var(--brand)]">
        <span className="font-medium tabular-nums">{selected.size} selected</span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() =>
              copy(items.filter((i) => selected.has(i.id)).map(buildPrompt).join('\n\n---\n\n'), `Copied ${selected.size} prompts`)
            }
            className={`${ROW_QUIET} !text-[var(--brand)]`}
          >
            Copy prompts
          </button>
          <button type="button" onClick={() => setSelected(new Set())} className={ROW_QUIET}>
            Clear
          </button>
        </div>
      </div>
    );

  const renderRequest = (r: InboxItem) => {
    const kind = classify(r, now);
    return (
      <li key={r.id} data-cockpit-item="true" className="lm-item">
        <label className="lm-item-check">
          <input type="checkbox" checked={selected.has(r.id)} onChange={() => toggleSelect(r.id)} aria-label={`Select handoff from ${who(r.from)}`} />
        </label>
        <AgentLogo id={r.from} size="lg" />
        <div className="lm-item-main">
          <button type="button" data-title={requestHref(space, r).split('#')[0]} onClick={() => setOpen(r)} className={`lm-item-title rounded-[var(--radius-sm)] text-left hover:underline ${FOCUS}`}>
            {r.summary}
          </button>
          <p className="lm-item-meta flex flex-wrap items-center gap-x-2 gap-y-1.5">
            <span className="lm-due" data-tone={kind === 'overdue' ? 'danger' : undefined}>{kind === 'overdue' ? 'Overdue' : 'Awaiting'}</span>
            <span className="min-w-0 flex-1 basis-40">{meta(`${who(r.from)} → ${who(r.to)}`, r.where?.replace(/^job:/, ''), `opened ${relativeTime(r.created_at, now)}`)}</span>
          </p>
        </div>
        <div className="lm-item-actions">
          {canNudge(r) && (
            <button type="button" onClick={() => startNudge(r)} className={ROW_BUTTON}>
              Nudge
            </button>
          )}
          <button type="button" data-kb-primary="true" onClick={() => copy(buildPrompt(r), 'Prompt copied')} className={ROW_BUTTON}>
            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            Copy prompt
          </button>
          <Link data-kb-comment="true" prefetch={false} href={requestHref(space, r)} className={ROW_QUIET}>
            Comment
          </Link>
        </div>
      </li>
    );
  };

  const renderExpandable = (key: string, text: string | undefined, limit = 150) => {
    const str = String(text || '').trim();
    if (!str) return null;
    const isOpen = expandedText.has(key);
    if (str.length <= limit) {
      return <p className="mt-1 text-sm leading-relaxed text-[var(--text-muted)] break-words">{str}</p>;
    }
    return (
      <p className="mt-1 text-sm leading-relaxed text-[var(--text-muted)] break-words">
        {isOpen ? str : `${str.slice(0, limit).trimEnd()}…`}{' '}
        <button
          type="button"
          aria-expanded={isOpen}
          onClick={(e) => {
            e.stopPropagation();
            toggleExpand(key);
          }}
          className={`text-xs font-medium text-[var(--link)] underline ${FOCUS}`}
        >
          {isOpen ? 'Show less' : 'Show more'}
        </button>
      </p>
    );
  };

  return (
    <div className="space-y-3.5 font-sans text-[var(--text)]">
      <PageHeader
        title="Inbox"
        subtitle={sentence}
        actions={
          <button type="button" onClick={() => setMapOpen(true)} className={ACTION_BUTTON}>
            <Network className="h-4 w-4 text-[var(--brand)]" aria-hidden="true" />
            Request map
          </button>
        }
      />

      <div className="lm-bar lm-bar-stick">
        <div role="group" aria-label="Inbox filter" className="flex flex-wrap gap-1.5">
          {views.map(([id, label, count]) => (
            <button key={id} type="button" aria-pressed={view === id} onClick={() => pickView(id)} className="lm-choice">
              {label} <span className="font-normal"><Count value={count} at={now} /></span>
            </button>
          ))}
        </div>
        <AgentCombobox
          options={agentOptions}
          value={agentFilter}
          onChange={(val) => {
            setAgentFilter(val);
            setPage(1);
          }}
          inputRef={comboboxInputRef}
        />
      </div>

      {unavailable && (
        <StatePanel
          variant="error"
          title="Handoffs could not be read right now."
          detail="This is not an empty inbox. Try again in a minute."
        />
      )}
      {!unavailable && (coverage !== 'full' || dataErrors.length > 0) && (
        <StatusStrip
          tone="warning"
          dismissible={false}
          message={`Partial view: ${coverage !== 'full' ? 'the index is still backfilling, so some handoffs may be missing. ' : ''}${dataErrors.length > 0 ? `${dataErrors.length} record problem${dataErrors.length === 1 ? '' : 's'} reported.` : ''}`}
        />
      )}

      <div className="lm-inbox">
        <div id="inbox-lists" className="min-w-0 scroll-mt-24 space-y-3.5">
          <BatchFailures failed={batch.failed} onClose={batch.clear} />
          <section id="inbox-decisions" aria-labelledby="inbox-decisions-h" hidden={!shows('decisions')} className="scroll-mt-24">
            {sectionErrors.decisions || visibleDecisions.length === 0 ? (
              <div className="lm-soft lm-brief-panel">
                <div className="lm-brief-head">
                  <h2 id="inbox-decisions-h" className="font-heading text-[var(--text)]">
                    Decisions {sectionErrors.decisions ? null : <b className="font-normal text-[var(--text-muted)]">0</b>}
                  </h2>
                  <Link href={`/space/${space}/decisions`} className={`${ROW_QUIET} -mr-3.5`}>
                    All decisions
                  </Link>
                </div>
                {sectionErrors.decisions ? (
                  <p role="alert" className="text-sm text-[var(--danger)]">{sectionErrors.decisions}</p>
                ) : (
                  <p className="text-sm text-[var(--text-muted)]">{none('No decision waits for an answer.')}</p>
                )}
              </div>
            ) : (
              <DecisionApprovalTray
                items={visibleDecisions.map((d) => toTrayItem(d, { space, person, canApprove, now }))}
                onAction={answerDecision}
                onBatch={batch.answer}
                totalCount={sortedDecisions.length}
                at={now}
                view={`${agentFilter}|${view}|${showAllDecisions}`}
                showAll={showAllDecisions}
                onToggleShowAll={() => setShowAllDecisions((v) => !v)}
                allHref={`/space/${space}/decisions`}
                commentHref={`/space/${space}/activity`}
                onCopyAction={(act) => copy(act, 'Proposed action copied')}
                lead={lead === 'decisions'}
              />
            )}
          </section>

          <section id="inbox-handoffs" aria-labelledby="inbox-handoffs-h" hidden={!shows('tasks')} className="lm-soft lm-brief-panel scroll-mt-24">
            <div className="lm-brief-head">
              <h2 id="inbox-handoffs-h" className="font-heading text-[var(--text)]">
                Tasks for you <b className="font-normal text-[var(--text-muted)]"><Count value={shownHumanQueue.length + humanRows.length} at={now} /></b>
              </h2>
            </div>
            {sectionErrors.fleet && (
              <p role="alert" className="pb-3 text-sm text-[var(--danger)]">Tasks could not be loaded right now.</p>
            )}
            {selectionBar(shownHumanQueue)}
            {shownHumanQueue.length + humanRows.length === 0 ? (
              sectionErrors.fleet || unavailable ? null : <p className="text-sm text-[var(--text-muted)]">{none('No task or handoff waits for you.')}</p>
            ) : (
              <LiveList ids={[...humanRows.map((t) => t.trail), ...shownHumanQueue.map((r: InboxItem) => r.id)]} at={now} view={`${agentFilter}|${view}`}>
                {[...humanRows.map((t, i) => (
                  <li key={t.trail} data-cockpit-item="true" className="lm-item">
                    <AgentLogo id={t.by} size="lg" />
                    <div className="lm-item-main">
                      <h3 data-title={`/space/${space}/tasks/${encodeURIComponent(t.trail)}`} className="lm-item-title">{t.summary}</h3>
                      <p className="lm-item-meta flex flex-wrap items-center gap-x-2 gap-y-1.5">
                        {t.due && <span className="lm-due" data-tone="warning">due {t.due}</span>}
                        {meta(`from ${who(t.by)}`, t.stepsTotal > 0 && `${t.stepsDone} of ${t.stepsTotal} steps`, t.job)}
                      </p>
                    </div>
                    <div className="lm-item-actions">
                      <Link
                        data-kb-primary="true"
                        prefetch={false}
                        href={`/space/${space}/tasks/${encodeURIComponent(t.trail)}`}
                        className={lead === 'tasks' && i === 0 ? ROW_MAIN : ROW_BUTTON}
                      >
                        Open task
                      </Link>
                      <Link
                        data-kb-comment="true"
                        prefetch={false}
                        href={`/space/${space}/tasks/${encodeURIComponent(t.trail)}#comments`}
                        className={ROW_QUIET}
                      >
                        Comment
                      </Link>
                    </div>
                  </li>
                )), ...shownHumanQueue.map(renderRequest)]}
              </LiveList>
            )}
          </section>

          <section id="inbox-reviews" aria-labelledby="inbox-reviews-h" hidden={!shows('reviews')} className="lm-soft lm-brief-panel scroll-mt-24">
            <div className="lm-brief-head">
              <h2 id="inbox-reviews-h" className="font-heading text-[var(--text)]">
                Reviews to confirm {sectionErrors.fleet ? null : <b className="font-normal text-[var(--text-muted)]"><Count value={visibleReviews.length} at={now} /></b>}
              </h2>
              {canWrite && shownReviews.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 px-1 text-[13px] text-[var(--text-muted)] md:min-h-[38px]">
                    <input
                      type="checkbox"
                      checked={allReviewsSelected}
                      onChange={(e) => setSelectedReviews(e.target.checked ? new Set(shownReviews.map((r) => r.job)) : new Set())}
                      className="h-4 w-4 accent-[var(--brand)]"
                    />
                    Select all
                  </label>
                  <button
                    type="button"
                    onClick={() => startAcknowledge(selectedReviewBatch.length > 0 ? selectedReviewBatch : shownReviews)}
                    className={ROW_BUTTON}
                  >
                    <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    {selectedReviewBatch.length > 0
                      ? `Confirm selected done (${selectedReviewBatch.length})`
                      : `Confirm all done (${shownReviews.length})`}
                  </button>
                </div>
              )}
            </div>
            {sectionErrors.fleet ? (
              <p role="alert" className="text-sm text-[var(--danger)]">Reviews could not be loaded right now.</p>
            ) : visibleReviews.length === 0 ? (
              <p className="text-sm text-[var(--text-muted)]">{none('No finished work waits for a review.')}</p>
            ) : (
              <LiveMotion motion={reviewList.motion}>
                <ul ref={reviewList.motion.root as React.RefObject<HTMLUListElement | null>}>
                  {reviewList.rows.map((item, i) => (
                    <li key={item.job} data-live-row={item.job} data-cockpit-item="true" className="lm-item">
                      {canWrite && (
                        <label className="lm-item-check">
                          <input
                            type="checkbox"
                            checked={selectedReviews.has(item.job)}
                            onChange={(e) => {
                              setSelectedReviews((prev) => {
                                const next = new Set(prev);
                                e.target.checked ? next.add(item.job) : next.delete(item.job);
                                return next;
                              });
                            }}
                            aria-label={`Select review for ${item.summary}`}
                          />
                        </label>
                      )}
                      <AgentLogo id={item.owner} size="lg" />
                      <div className="lm-item-main">
                        <h3 className="lm-item-title">{item.summary}</h3>
                        {renderExpandable(`rev:${item.job}`, item.evidence, 150)}
                        <p className="lm-item-meta">
                          {meta(item.owner && who(item.owner), item.plan, !!item.created_at && `checked ${relativeTime(item.created_at, now)}`)}
                        </p>
                      </div>
                      <div className="lm-item-actions">
                        {canWrite && (
                          <>
                            <button
                              type="button"
                              data-kb-primary="true"
                              disabled={savingJobs.has(item.job)}
                              onClick={() => startAcknowledge([item])}
                              className={lead === 'reviews' && i === 0 ? ROW_MAIN : ROW_BUTTON}
                            >
                              Confirm done
                            </button>
                            <button type="button" disabled={savingJobs.has(item.job)} onClick={() => keepOpen(item)} className={ROW_BUTTON}>
                              {savingJobs.has(item.job) ? 'Saving…' : 'Keep open'}
                            </button>
                          </>
                        )}
                        <Link
                          data-kb-comment="true"
                          prefetch={false}
                          href={`/space/${space}/work/${encodeURIComponent(item.job)}#comments`}
                          className={ROW_QUIET}
                        >
                          Open
                        </Link>
                      </div>
                    </li>
                  ))}
                </ul>
              </LiveMotion>
            )}
          </section>

          <section id="inbox-agent-handoffs" hidden={!shows('agents')} className="lm-soft scroll-mt-24">
            <h2>
              <button type="button" aria-expanded={agentSectionOpen} onClick={() => setAgentSectionOpen((v) => !v)} className="lm-fold">
                <span>
                  Handoffs between agents <span className="font-normal text-[var(--text-muted)]">{unavailable ? '' : agentQueueAll.length}</span>
                </span>
                {agentCounts.overdue > 0 && <span className="lm-due" data-tone="danger">{agentCounts.overdue} overdue</span>}
                <ChevronDown className={`h-4 w-4 transition-transform motion-reduce:transition-none ${agentSectionOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
              </button>
            </h2>

            {agentSectionOpen && (
              <div className="px-[18px] pb-4 md:px-6">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <AgeBucketChips options={bucketOptions} value={tab} onChange={pickBucket} ariaLabel="Handoffs between agents by age" />
                  <label className="inline-flex min-h-[44px] items-center gap-2 text-[13px] text-[var(--text-muted)] md:min-h-[38px]">
                    <input
                      type="checkbox"
                      checked={allOnPage}
                      disabled={pg.rows.length === 0}
                      onChange={togglePage}
                      aria-label="Select all on this page"
                      className="h-4 w-4 accent-[var(--brand)]"
                    />
                    Select page
                  </label>
                </div>
                {selectionBar(shownAgentQueue)}
                {pg.rows.length === 0 ? (
                  unavailable ? null : <p className="border-t border-[var(--border)] py-4 text-sm text-[var(--text-muted)]">No handoff between agents matches this filter.</p>
                ) : (
                  <LiveList ids={pageIds} at={now} view={`${agentFilter}|${tab}|${pg.page}`} capped>{pg.rows.map(renderRequest)}</LiveList>
                )}
                {pg.total > 0 && (
                  <div className="flex items-center justify-end gap-1 border-t border-[var(--border)] pt-2 text-[13px] text-[var(--text-muted)]">
                    <span aria-live="polite" className="mr-2 tabular-nums">
                      {pg.from}–{pg.to} of {pg.total}
                    </span>
                    <button type="button" aria-label="Previous page" disabled={pg.page <= 1} onClick={() => setPage(pg.page - 1)} className={`${ROW_QUIET} min-w-[44px] justify-center`}>
                      <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button type="button" aria-label="Next page" disabled={pg.page >= pg.pages} onClick={() => setPage(pg.page + 1)} className={`${ROW_QUIET} min-w-[44px] justify-center`}>
                      <ChevronRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                )}
                {total > items.length && (
                  <p className="text-xs text-[var(--text-muted)]">
                    Showing the first {items.length} of {total}. Older handoffs are not loaded yet.
                  </p>
                )}
              </div>
            )}
          </section>

          <section id="inbox-archive" hidden={!shows('archive')} className="lm-soft scroll-mt-24">
            <h2>
              <button type="button" aria-expanded={archiveOpen} onClick={() => setArchiveOpen((v) => !v)} className="lm-fold">
                <span>
                  Accepted handoffs <span className="font-normal text-[var(--text-muted)]">{sectionErrors.archive ? '' : combinedArchive.length}</span>
                </span>
                <ChevronDown className={`h-4 w-4 transition-transform motion-reduce:transition-none ${archiveOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
              </button>
            </h2>

            {archiveOpen && (
              <div className="px-[18px] pb-4 md:px-6">
                <p className="mb-3 text-[13px] text-[var(--text-muted)]">Accepted handoffs, finished work and answered decisions from the recent log.</p>
                <div className="mb-3 flex flex-wrap items-center gap-2">
                  <div className="relative min-w-[200px] flex-1">
                    <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-subtle)]" aria-hidden="true" />
                    <input
                      type="search"
                      value={archiveQuery}
                      onChange={(e) => setArchiveQuery(e.target.value)}
                      placeholder="Search the archive"
                      aria-label="Search archive"
                      className={`min-h-[44px] w-full rounded-[var(--radius-md)] bg-[var(--surface-sunken)] pl-10 pr-3 text-sm text-[var(--text)] placeholder:text-[var(--text-subtle)] ${FOCUS}`}
                    />
                  </div>
                  <select
                    value={archiveAgent}
                    onChange={(e) => setArchiveAgent(e.target.value)}
                    aria-label="Filter archive by agent"
                    className={`min-h-[44px] rounded-[var(--radius-md)] bg-[var(--surface-sunken)] px-3 text-sm text-[var(--text)] ${FOCUS}`}
                  >
                    <option value="">All agents</option>
                    {agentOptions.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                  <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Archive date window">
                    {([
                      ['all', 'All'],
                      ['1', 'Today'],
                      ['7', '7d'],
                      ['30', '30d'],
                    ] as const).map(([val, lbl]) => (
                      <button key={val} type="button" aria-pressed={archiveWindow === val} onClick={() => setArchiveWindow(val)} className="lm-choice">
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>

                {sectionErrors.archive ? (
                  <p role="alert" className="text-sm text-[var(--danger)]">{sectionErrors.archive}</p>
                ) : filteredArchive.length === 0 ? (
                  <p className="text-sm text-[var(--text-muted)]">No archive entries match these filters.</p>
                ) : (
                  <>
                    <LiveList ids={filteredArchive.slice(0, ARCHIVE_SHOWN).map((entry) => entry.id)} at={now} view={`${agentFilter}|${archiveQuery}|${archiveAgent}|${archiveWindow}`} capped>
                      {filteredArchive.slice(0, ARCHIVE_SHOWN).map((entry) => (
                        <li key={entry.id} className="lm-item">
                          <AgentLogo id={entry.by === 'you' ? person : entry.by} size="lg" />
                          <div className="lm-item-main">
                            {renderExpandable(`arc:${entry.id}`, entry.summary, 160)}
                            <p className="lm-item-meta flex flex-wrap items-center gap-2">
                              <KindChip kind={entry.kind} />
                              {meta(entry.by === 'you' ? 'You' : who(entry.by), entry.where?.replace(/^job:/, ''), relativeTime(entry.ts, now))}
                              {entry.unverified && <strong title="LogMem could not verify that a person made this decision." className="font-semibold text-[var(--warning)]">Unverified</strong>}
                            </p>
                          </div>
                        </li>
                      ))}
                    </LiveList>
                    {filteredArchive.length > ARCHIVE_SHOWN && (
                      <p className="border-t border-[var(--border)] pt-3 text-xs text-[var(--text-muted)]">
                        Showing the newest {ARCHIVE_SHOWN} of {filteredArchive.length}. Search to find an older one.
                      </p>
                    )}
                  </>
                )}
              </div>
            )}
          </section>
        </div>

        <aside aria-label="At a glance" className="lm-inbox-side">
          <OldestRequest space={space} person={person} request={oldest} empty={unavailable ? 'Unavailable. LogMem could not read the open requests.' : 'No request is open.'} />

          <section aria-labelledby="inbox-fleet-h" className="lm-soft lm-brief-panel">
            <div className="lm-brief-head">
              <h2 id="inbox-fleet-h" className="font-heading text-[var(--text)]">Fleet right now</h2>
              <Link href={`/space/${space}/agents`} className={`inline-flex min-h-[44px] items-center rounded-[var(--radius-sm)] text-sm font-medium text-[var(--link)] underline md:min-h-0 ${FOCUS}`}>
                View all {fleet.total}
              </Link>
            </div>
            {sectionErrors.fleet ? (
              <p role="alert" className="text-sm text-[var(--danger)]">{sectionErrors.fleet}</p>
            ) : fleet.chips.length === 0 ? (
              <p className="text-sm text-[var(--text-muted)]">No agents connected yet.</p>
            ) : (
              <>
                <p className="pb-2 text-[13px] text-[var(--text-muted)]">{meta(`${fleet.activeCount} active`, `${fleet.blockedCount} blocked`)}</p>
                <ul className="divide-y divide-[var(--border)] border-t border-[var(--border)]">
                  {fleet.chips.map((c: any) => (
                    <li key={c.id}>
                      <Link href={`/space/${space}/agents/${encodeURIComponent(c.id)}`} title={meta(c.name, c.job, c.lastWrite)} className="lm-agent-row">
                        <AgentLogo id={c.id} />
                        <span className="min-w-0 flex-1">
                          <b data-title={`/space/${space}/agents/${encodeURIComponent(c.id)}`} className="block truncate text-sm font-semibold text-[var(--text)]">{c.name}</b>
                          {c.job ? <span className="block truncate text-xs text-[var(--text-muted)]">{c.job}</span> : null}
                        </span>
                        <span className="shrink-0 text-right text-xs text-[var(--text-muted)]">
                          <span className="lm-presence-dot" data-state={c.status}>{STATE_LABEL[c.status] ?? 'Quiet'}</span>
                          <span className="block">{c.lastWrite}</span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>

          <section aria-labelledby="inbox-keys-h" className="hidden lm-soft lm-brief-panel md:block">
            <div className="lm-brief-head"><h2 id="inbox-keys-h" className="font-heading text-[var(--text)]">Keyboard</h2></div>
            <dl className="space-y-2.5 text-sm text-[var(--text-muted)]">
              {([['Next or previous', ['J', 'K']], ['Act', ['A']], ['Comment', ['C']], ['Filter', ['/']]] as const).map(([label, keys]) => (
                <div key={label} className="flex items-center justify-between gap-3">
                  <dt>{label}</dt>
                  <dd className="flex gap-1.5">{keys.map((k) => <kbd key={k} className="lm-key">{k}</kbd>)}</dd>
                </div>
              ))}
            </dl>
          </section>
        </aside>
      </div>

      <p role="status" className="min-h-[1rem] text-xs font-medium text-[var(--brand)]">
        {copied}
      </p>

      {/* Optimistic Undo Toast (21st.dev 35702) */}
      <InboxUndoToast
        open={undoState.open}
        message={undoState.message}
        status={undoState.status}
        onUndo={handleUndo}
        onDismiss={handleDismissUndo}
      />
      <InboxUndoToast
        open={Boolean(notice)}
        message={notice?.message ?? ''}
        status={notice?.error ? 'error' : 'restored'}
        raised={undoState.open}
        onUndo={() => {}}
        onDismiss={() => setNotice(null)}
      />

      {/* Request Map Modal Dialog (Knowledge Graph + Heat Map XL with LobeHub icons) */}
      {mapOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setMapOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Request map"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[88vh] w-full max-w-4xl overflow-auto rounded-[var(--radius-pane)] bg-[var(--surface)] shadow-[var(--shadow-3)]"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] px-4 py-3">
              <div>
                <h2 className="font-heading text-[var(--text)]">
                  Request map
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Who sends requests to whom ({items.length} open across {requestMapData.agents.length} agents)
                </p>
              </div>
              <div className="flex items-center gap-2">
                <div className="lm-brief-switch" data-size="lg" role="group" aria-label="Request map view">
                  <button type="button" aria-pressed={mapMode === 'network'} onClick={() => setMapMode('network')}>
                    Network map
                  </button>
                  <button type="button" aria-pressed={mapMode === 'matrix'} onClick={() => setMapMode('matrix')}>
                    Matrix grid
                  </button>
                </div>
                <button
                  type="button"
                  aria-label="Close request map"
                  onClick={() => setMapOpen(false)}
                  className={`flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text)] ${FOCUS}`}
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
            <div className="p-4">
              {map.senders.length === 0 ? (
                <p className="text-sm text-[var(--text-subtle)]">No open handoffs to map.</p>
              ) : mapMode === 'network' ? (
                <KnowledgeGraph
                  nodes={requestMapData.nodes}
                  links={requestMapData.links}
                  selectedNodeId={agentFilter}
                  onNodeClick={showAgentHandoffs}
                />
              ) : (
                <HeatMapXL
                  agents={requestMapData.agents}
                  cells={requestMapData.cells}
                  totalOpen={items.length}
                  delayedCount={requestMapData.delayedCount}
                  oldestLabel={requestMapData.oldestLabel}
                  onSelectPair={(pair) => {
                    if (pair) showAgentHandoffs(pair.to);
                  }}
                />
              )}
            </div>
          </div>
        </div>
      )}

      {open && (
        <Inspector
          item={open}
          space={space}
          now={now}
          onClose={() => setOpen(null)}
          onCopy={(t) => copy(t, 'Prompt copied')}
          onNudge={
            canNudge(open)
              ? () => {
                  startNudge(open);
                  setOpen(null);
                }
              : undefined
          }
        />
      )}

      {nudging && <NudgeRequestDialog item={nudging} run={run} onSaved={(message) => setNotice({ error: false, message })} onClose={() => setNudging(null)} />}
    </div>
  );
}

function Inspector({
  item,
  space,
  now,
  onClose,
  onCopy,
  onNudge,
}: {
  item: InboxItem;
  space: string;
  now: number;
  onClose: () => void;
  onCopy: (t: string) => void;
  onNudge?: () => void;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const kind = classify(item, now);
  const trail = item.request_trail || item.id;
  const rows: Array<[string, string]> = [
    ['From', shortName(item.from)],
    ['To', shortName(item.to)],
    ['Where', item.where || 'not recorded'],
    ['Created', `${when.format(item.created_at)} ET (${relativeTime(item.created_at, now)})`],
    ['Deadline', `${when.format(item.deadline)} ET${kind === 'overdue' ? ', overdue' : ''}`],
    ['Response', item.response || 'open'],
    ['Source', item.source || 'not recorded'],
  ];

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button
        type="button"
        tabIndex={-1}
        aria-label="Close handoff details"
        onClick={onClose}
        className="fixed inset-0 bg-black/40"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Handoff details"
        className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-3)]"
      >
        <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
          <h2 className="font-heading text-sm font-bold text-[var(--text)]">
            {shortName(item.from)} → {shortName(item.to)}
          </h2>
          <button
            ref={closeRef}
            type="button"
            aria-label="Close details"
            onClick={onClose}
            className={`flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text)] ${FOCUS}`}
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4 text-sm">
          <p className="leading-relaxed text-[var(--text)] break-words">{item.summary}</p>
          <div className="flex items-center gap-2 text-xs text-[var(--text-subtle)]">
            <span>Trail</span>
            <CopyId id={trail} />
          </div>
          <dl className="divide-y divide-[var(--border)] rounded-[var(--radius-md)] bg-[var(--surface-sunken)]">
            {rows.map(([label, value]) => (
              <div key={label} className="grid grid-cols-[96px_1fr] gap-2 px-3 py-2 text-xs">
                <dt className="text-[var(--text-subtle)]">{label}</dt>
                <dd className="break-words font-mono text-[var(--text)]">{value}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border)] p-4">
          <button
            type="button"
            onClick={() => onCopy(buildPrompt(item))}
            className={`inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-[var(--radius-md)] bg-[var(--action)] px-4 text-sm font-semibold text-[var(--on-action)] hover:bg-[var(--action-hover)] ${FOCUS}`}
          >
            <Copy className="h-4 w-4" aria-hidden="true" />
            Copy prompt
          </button>
          {onNudge && (
            <button
              type="button"
              onClick={onNudge}
              className={`inline-flex min-h-[44px] items-center rounded-[var(--radius-md)] border border-[var(--border)] px-3 text-sm font-medium text-[var(--text)] hover:border-[var(--border-strong)] ${FOCUS}`}
            >
              Nudge
            </button>
          )}
          <Link
            prefetch={false}
            href={requestHref(space, item)}
            className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--radius-md)] border border-[var(--border)] px-3 text-sm font-medium text-[var(--text)] hover:border-[var(--border-strong)] ${FOCUS}`}
          >
            {item.source === 'agent_log' ? 'Open source' : 'Open request'}
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </aside>
    </div>
  );
}
