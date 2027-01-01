"use client";

import * as React from "react";
import { AnimatePresence, LayoutGroup, motion, useMotionValue, useReducedMotion } from "framer-motion";
import Link from 'next/link';
import { CalendarDays, GripVertical, Plus } from 'lucide-react';
import { AgentLogo } from './agent-logo';
import { Count } from './count';
import { LiveMotion, useLiveRows } from './live-list';
import { ROW_QUIET } from './row-button';

function cn(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}

/** A drag this near to the top or bottom of the window scrolls the page. */
const EDGE = 72;

/** A mouse press that moves less than this is a click. */
const SLOP = 5;

const LIFT_SPRING = { type: "spring", stiffness: 520, damping: 34, mass: 0.7 } as const;
const FLOW_SPRING = { type: "spring", stiffness: 420, damping: 36, mass: 0.9 } as const;

export type Priority = "urgent" | "high" | "normal" | "low";

const PRIORITIES: Record<Priority, { label: string; tone?: string }> = {
  urgent: { label: 'Urgent', tone: 'danger' },
  high: { label: 'High', tone: 'warning' },
  normal: { label: 'Normal' },
  low: { label: 'Low' },
};

export interface KanbanTask {
  id: string;
  title: string;
  /** Opens the record. The whole card is the target. */
  href?: string;
  note?: string;
  priority?: Priority;
  /** The plan or group, shown at the foot. */
  category?: string;
  /** Whose logo stands on the card, and the name to read. */
  owner?: { id: string; name: string };
  due?: string;
  late?: boolean;
  /** Its last move is not saved yet, so it cannot move again. */
  busy?: boolean;
}

export interface KanbanColumn {
  /** Also the stage, which picks the colour of the dot. */
  id: string;
  name: string;
  tasks: KanbanTask[];
}

export interface KanbanBoardProps extends React.HTMLAttributes<HTMLDivElement> {
  columns: KanbanColumn[];
  /** A person dropped a card in another column. The parent saves it and passes new columns. */
  onMove?: (taskId: string, to: string, from: string) => void;
  /** Controls under a card, for example Unblock. */
  renderActions?: (task: KanbanTask) => React.ReactNode;
  /** Shows "Add task" in the column a new task lands in. */
  addTask?: { columnId: string; onAdd: () => void };
  label?: string;
  /** The server time of the columns. */
  at?: number;
  /** The filters of the board. */
  view?: string;
}

type Drag = { task: KanbanTask; from: string; to: string; width: number };

/** The release after a drag also makes a click. It must not open the record. */
function swallowClick() {
  const swallow = (c: MouseEvent) => {
    c.preventDefault();
    c.stopPropagation();
  };
  window.addEventListener("click", swallow, { capture: true, once: true });
  setTimeout(() => window.removeEventListener("click", swallow, { capture: true }), 0);
}

export const KanbanBoard = React.forwardRef<HTMLDivElement, KanbanBoardProps>(
  function KanbanBoard(
    { columns: given, onMove, renderActions, addTask, label = "Project board", at = 0, view, className, ...props },
    ref,
  ) {
    // The cards move with the library of this board, so a live update only holds new cards back and tints them.
    // While a person uses the board, each card keeps its column. A move of the person ends that.
    const { rows, motion: live } = useLiveRows(
      given.flatMap((col) => col.tasks.map((task) => ({ task, col: col.id }))),
      (row) => row.task.id,
      { at, view, freeze: true, moves: false, mark: (row) => `${row.task.id}@${row.col}` },
    );
    const columns = given.map((col) => ({ ...col, tasks: rows.filter((row) => row.col === col.id).map((row) => row.task) }));
    // With no place to save a move, or with one column, a card has no grip.
    const movable = Boolean(onMove) && columns.length > 1;
    /** The card under the pointer. */
    const [drag, setDrag] = React.useState<Drag | null>(null);
    /** The card picked up with the keyboard, and the column it would go to. */
    const [held, setHeld] = React.useState<{ id: string; from: string; to: string } | null>(null);
    const [announcement, setAnnouncement] = React.useState("");
    const reduceMotion = useReducedMotion();
    const uid = React.useId();

    const x = useMotionValue(0);
    const y = useMotionValue(0);
    const colRefs = React.useRef(new Map<string, HTMLElement>());
    /** Ends the drag that runs, without a move. */
    const stopRef = React.useRef<() => void>(() => {});
    React.useEffect(() => () => stopRef.current(), []);

    const columnAt = (px: number, py: number, fallback: string) => {
      let nearest = Infinity;
      let id = fallback;
      colRefs.current.forEach((el, col) => {
        const r = el.getBoundingClientRect();
        // Columns can stand under each other, so the distance counts both ways.
        const gap = Math.hypot(Math.max(r.left - px, 0, px - r.right), Math.max(r.top - py, 0, py - r.bottom));
        if (gap < nearest) {
          nearest = gap;
          id = col;
        }
      });
      return id;
    };

    // The card stays in its column while it moves. A browser stops a touch whose element leaves the page.
    const startDrag = (e: React.PointerEvent<HTMLElement>, task: KanbanTask, from: string) => {
      const target = e.target as HTMLElement;
      const grip = target.closest("[data-grip]");
      // A finger moves a card by its grip, so the rest of the card still scrolls the page.
      if (task.busy || e.button !== 0 || (!grip && (e.pointerType !== "mouse" || target.closest("button, [role=menu]")))) return;
      stopRef.current();
      setHeld(null);
      const box = e.currentTarget.getBoundingClientRect();
      const start = { x: e.clientX, y: e.clientY };
      const at = { ...start };
      let live: Drag | null = null;
      let frame = 0;

      const place = () => {
        if (!live) return;
        const to = columnAt(at.x, at.y, from);
        if (to !== live.to) setDrag((live = { ...live, to }));
      };
      // Near the top or bottom edge the page scrolls, so a card can reach a column that is off screen.
      const scroll = () => {
        frame = requestAnimationFrame(scroll);
        const by = at.y < EDGE ? at.y - EDGE : Math.max(0, at.y - (window.innerHeight - EDGE));
        // A card picked up near an edge stays still until it moves toward that edge.
        if (!by || (by < 0 ? at.y >= start.y : at.y <= start.y)) return;
        window.scrollBy({ top: Math.max(-EDGE, Math.min(EDGE, by)) / 5, behavior: "instant" });
        place();
      };
      const move = (ev: PointerEvent) => {
        if (ev.pointerId !== e.pointerId) return;
        at.x = ev.clientX;
        at.y = ev.clientY;
        if (!live) {
          if (Math.hypot(at.x - start.x, at.y - start.y) < SLOP) return;
          window.getSelection()?.removeAllRanges();
          live = { task, from, to: from, width: box.width };
          setDrag(live);
          frame = requestAnimationFrame(scroll);
        }
        x.set(at.x - (start.x - box.left));
        y.set(at.y - (start.y - box.top));
        place();
      };
      const stop = () => {
        cancelAnimationFrame(frame);
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", up);
        window.removeEventListener("pointercancel", cancel);
        window.removeEventListener("keydown", key);
        stopRef.current = () => {};
        setDrag(null);
      };
      const cancel = (ev: PointerEvent) => {
        if (ev.pointerId === e.pointerId) stop();
      };
      const key = (ev: KeyboardEvent) => {
        if (ev.key !== "Escape") return;
        // The button is still down. Its release must not open the record.
        if (live) window.addEventListener("pointerup", swallowClick, { once: true });
        stop();
      };
      const up = (ev: PointerEvent) => {
        if (ev.pointerId !== e.pointerId) return;
        const done = live;
        stop();
        if (!done) return;
        swallowClick();
        if (done.to !== done.from) onMove?.(task.id, done.to, done.from);
      };
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
      window.addEventListener("pointercancel", cancel);
      window.addEventListener("keydown", key);
      stopRef.current = stop;
    };

    const onGripKey = (e: React.KeyboardEvent, task: KanbanTask, col: string) => {
      const mine = held?.id === task.id ? held : null;
      if (e.key === " " || e.key === "Enter") {
        e.preventDefault();
        if (task.busy || e.repeat) return;
        if (!mine) {
          setHeld({ id: task.id, from: col, to: col });
          setAnnouncement(`Picked up ${task.title}. Use the arrow keys to choose a column, then press Space.`);
          return;
        }
        setHeld(null);
        if (mine.to === mine.from) setAnnouncement(`${task.title} stays in ${colName(columns, col)}.`);
        else {
          setAnnouncement(`Dropped ${task.title} in ${colName(columns, mine.to)}.`);
          onMove?.(task.id, mine.to, mine.from);
        }
        return;
      }
      if (!mine) return;
      if (e.key === "Escape") {
        e.preventDefault();
        setHeld(null);
        setAnnouncement(`Cancelled. ${task.title} stays in ${colName(columns, mine.from)}.`);
        return;
      }
      const step = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key];
      if (!step) return;
      e.preventDefault();
      const to = columns[columns.findIndex((c) => c.id === mine.to) + step]?.id;
      if (!to) return;
      setHeld({ ...mine, to });
      setAnnouncement(`${colName(columns, to)}.`);
      colRefs.current.get(to)?.scrollIntoView({ block: "nearest" });
    };

    const going = drag ?? held;
    return (
      <div ref={ref} className={cn("w-full text-[var(--text)]", drag && "select-none", className)} {...props}>
        <LiveMotion motion={live}>
        <div ref={live.root as React.RefObject<HTMLDivElement | null>} role="group" aria-label={label} className="lm-board" data-one={columns.length === 1 || undefined}>
          <LayoutGroup>
            {columns.map((col) => {
              return (
                <section
                  key={col.id}
                  aria-labelledby={`${uid}-${col.id}`}
                  data-kanban-column={col.id}
                  data-target={(going && going.to === col.id) || undefined}
                  ref={(el) => {
                    if (el) colRefs.current.set(col.id, el);
                    else colRefs.current.delete(col.id);
                  }}
                  className="lm-board-col"
                >
                  <h2 id={`${uid}-${col.id}`} className="lm-board-head">
                    <i aria-hidden="true" data-stage={col.id} />
                    {col.name} <span><Count value={given.find((c) => c.id === col.id)!.tasks.length} at={at} /></span>
                  </h2>

                  <div className="lm-board-cards">
                    {col.tasks.length === 0 && <p className="px-1.5 text-[13px] text-[var(--text-muted)]">No {col.name.toLowerCase()} jobs.</p>}
                    {col.tasks.map((task) => (
                      <motion.div
                        key={task.id}
                        layout
                        data-kanban-card={task.id}
                        data-live-row={task.id}
                        data-lifted={drag?.task.id === task.id || undefined}
                        aria-busy={task.busy || undefined}
                        onPointerDown={movable ? (e) => startDrag(e, task, col.id) : undefined}
                        transition={reduceMotion ? { duration: 0 } : FLOW_SPRING}
                        whileHover={reduceMotion ? undefined : { y: -1 }}
                        className="min-w-0 rounded-[var(--radius-lg)]"
                      >
                        <CardShell
                          task={task}
                          actions={renderActions?.(task)}
                          grip={movable && (
                            <button
                              type="button"
                              data-grip={task.id}
                              aria-label={`Move ${task.title}. Press Space, then use the arrow keys.`}
                              aria-pressed={held?.id === task.id}
                              disabled={task.busy}
                              onKeyDown={(e) => onGripKey(e, task, col.id)}
                              onBlur={() => setHeld(null)}
                              className="lm-card-grip"
                            >
                              <GripVertical aria-hidden="true" className="size-4" />
                            </button>
                          )}
                        />
                      </motion.div>
                    ))}
                  </div>

                  {addTask?.columnId === col.id && (
                    <button type="button" onClick={addTask.onAdd} className={cn(ROW_QUIET, "mt-2 w-full")}>
                      <Plus aria-hidden="true" className="size-4" />
                      Add task
                    </button>
                  )}
                </section>
              );
            })}
          </LayoutGroup>
        </div>
        </LiveMotion>

        <AnimatePresence>
          {drag && (
            <motion.div
              style={{ x, y, width: drag.width }}
              initial={{ scale: 1, rotate: 0 }}
              animate={{ scale: reduceMotion ? 1 : 1.03, rotate: reduceMotion ? 0 : 1.6 }}
              exit={{ opacity: 0, transition: { duration: 0 } }}
              transition={LIFT_SPRING}
              className="pointer-events-none fixed left-0 top-0 z-50 origin-top-left"
              aria-hidden="true"
            >
              <CardShell task={drag.task} floating={drag.to === drag.from ? "Stays here" : `To ${colName(columns, drag.to)}`} />
            </motion.div>
          )}
        </AnimatePresence>

        <p className="sr-only" role="status" aria-live="polite">
          {announcement}
        </p>
      </div>
    );
  },
);

function colName(cols: KanbanColumn[], id: string) {
  return cols.find((c) => c.id === id)?.name ?? id;
}

function CardShell({ task, floating, grip, actions }: { task: KanbanTask; /** On the card under the pointer: where it goes when it drops. */ floating?: string; grip?: React.ReactNode; actions?: React.ReactNode }) {
  const priority = task.priority ? PRIORITIES[task.priority] : null;
  return (
    <article className="lm-job" data-floating={floating ? "true" : undefined}>
      <div className="lm-job-top">
        {floating && <span className="lm-due" data-tone="info">{floating}</span>}
        {!floating && priority && <span className="lm-due" data-tone={priority.tone}>{priority.label}</span>}
        {task.due && (
          <span className={cn("inline-flex items-center gap-1 text-xs tabular-nums", task.late ? "font-medium text-[var(--danger)]" : "text-[var(--text-muted)]")}>
            <CalendarDays aria-hidden="true" className="size-3.5" />
            {task.late ? "overdue" : "due"} {task.due}
          </span>
        )}
        {task.owner && <AgentLogo id={task.owner.id} size="sm" />}
        {grip}
      </div>
      <h3>
        {task.href ? <Link prefetch={false} draggable={false} href={task.href} className="lm-open-all"><span data-title={task.href} className="lm-marked">{task.title}</span></Link> : task.title}
      </h3>
      {task.note && <p>{task.note}</p>}
      <div className="lm-job-foot">
        <span>{[task.owner?.name ?? "No owner", task.category].filter(Boolean).join(" · ")}</span>
        {actions && <div className="lm-job-actions">{actions}</div>}
      </div>
    </article>
  );
}

export default KanbanBoard;
export { KanbanBoard as Component };
