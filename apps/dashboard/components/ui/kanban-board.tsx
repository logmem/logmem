"use client";

import * as React from "react";
import { AnimatePresence, LayoutGroup, motion, useMotionValue, useReducedMotion } from "framer-motion";
import Link from 'next/link';
import { CalendarDays, Plus } from 'lucide-react';
import { AgentLogo } from './agent-logo';
import { ROW_QUIET } from './row-button';

function cn(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}

/** The space between two cards, as in .lm-board-cards. */
const GAP = 12;
/** A drag this near to the top or bottom of the window scrolls the page. */
const EDGE = 72;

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
}

export interface KanbanColumn {
  /** Also the stage, which picks the colour of the dot. */
  id: string;
  name: string;
  tasks: KanbanTask[];
}

export interface KanbanBoardProps
  extends Omit<
    React.HTMLAttributes<HTMLDivElement>,
    "onAnimationStart" | "onDragStart" | "onDragEnd" | "onDrag" | "onChange"
  > {
  columns: KanbanColumn[];
  onChange?: (columns: KanbanColumn[]) => void;
  /** Controls under a card, for example Unblock. */
  renderActions?: (task: KanbanTask) => React.ReactNode;
  /** Shows "Add task" in the column a new task lands in. */
  addTask?: { columnId: string; onAdd: () => void };
  label?: string;
}

type DragState = {
  taskId: string;
  fromCol: string;
  width: number;
  height: number;
  offsetX: number;
  offsetY: number;
};

type Slot = { col: string; index: number };

export const KanbanBoard = React.forwardRef<HTMLDivElement, KanbanBoardProps>(
  function KanbanBoard(
    { columns, onChange, renderActions, addTask, label = "Project board", className, ...props },
    ref,
  ) {
    // With no onChange a move is never saved, so the cards stay where the data puts them.
    const movable = Boolean(onChange);
    const [cols, setCols] = React.useState<KanbanColumn[]>(columns);
    const [drag, setDrag] = React.useState<DragState | null>(null);
    const [slot, setSlot] = React.useState<Slot | null>(null);
    const [grabbed, setGrabbed] = React.useState<string | null>(null);
    const [announcement, setAnnouncement] = React.useState("");
    const reduceMotion = useReducedMotion();
    const uid = React.useId();

    const x = useMotionValue(0);
    const y = useMotionValue(0);

    const listRefs = React.useRef(new Map<string, HTMLDivElement>());
    const colRefs = React.useRef(new Map<string, HTMLElement>());
    const cardRefs = React.useRef(new Map<string, HTMLDivElement>());
    const dragRef = React.useRef<DragState | null>(null);
    const slotRef = React.useRef<Slot | null>(null);
    /** Where the pointer is during a drag. */
    const pointRef = React.useRef({ x: 0, y: 0 });

    React.useEffect(() => setCols(columns), [columns]);

    React.useEffect(() => {
      if (!grabbed) return;
      const el = cardRefs.current.get(grabbed);
      if (el && document.activeElement !== el) el.focus({ preventScroll: true });
    }, [cols, grabbed]);

    const locate = React.useCallback(
      (list: KanbanColumn[], taskId: string) => {
        for (const c of list) {
          const i = c.tasks.findIndex((t) => t.id === taskId);
          if (i > -1) return { col: c.id, index: i, task: c.tasks[i] };
        }
        return null;
      },
      [],
    );

    const move = React.useCallback(
      (taskId: string, to: Slot) => {
        setCols((prev) => {
          const found = locate(prev, taskId);
          if (!found) return prev;
          if (found.col === to.col && found.index === to.index) return prev;

          const next = prev.map((c) => ({ ...c, tasks: [...c.tasks] }));
          const from = next.find((c) => c.id === found.col)!;
          from.tasks.splice(found.index, 1);
          const dest = next.find((c) => c.id === to.col)!;
          dest.tasks.splice(Math.min(to.index, dest.tasks.length), 0, found.task);

          onChange?.(next);
          return next;
        });
      },
      [locate, onChange],
    );

    const snapRef = React.useRef(new Map<string, number[]>());

    const snapshot = React.useCallback((taskId: string, fromCol: string) => {
      const map = new Map<string, number[]>();
      listRefs.current.forEach((list, colId) => {
        const listTop = list.getBoundingClientRect().top;
        const cards = Array.from(list.querySelectorAll<HTMLElement>("[data-kanban-card]"));
        let removed = -1;
        let removedH = 0;
        const rows = cards.map((el, i) => {
          const r = el.getBoundingClientRect();
          const isDragged = colId === fromCol && el.dataset.kanbanCard === taskId;
          if (isDragged) {
            removed = i;
            removedH = r.height;
          }
          return { top: r.top - listTop, h: r.height, isDragged };
        });
        const mids = rows
          .filter((row) => !row.isDragged)
          .map((row, i) => {
            const shift = removed > -1 && i >= removed ? removedH + GAP : 0;
            return row.top - shift + row.h / 2;
          });
        map.set(colId, mids);
      });
      snapRef.current = map;
    }, []);

    const slotAt = React.useCallback((clientX: number, clientY: number): Slot | null => {
      const d = dragRef.current;
      if (!d) return null;

      let nearestId = "";
      let nearest = Infinity;
      colRefs.current.forEach((el, id) => {
        const r = el.getBoundingClientRect();
        // Columns can stand under each other, so the distance counts both ways.
        const gap = Math.hypot(Math.max(r.left - clientX, 0, clientX - r.right), Math.max(r.top - clientY, 0, clientY - r.bottom));
        if (gap < nearest) {
          nearest = gap;
          nearestId = id;
        }
      });
      const colId = nearestId;
      if (!colId) return null;

      const list = listRefs.current.get(colId);
      if (!list) return { col: colId, index: 0 };

      const listTop = list.getBoundingClientRect().top;
      const mids = snapRef.current.get(colId) ?? [];

      let index = mids.length;
      for (let i = 0; i < mids.length; i++) {
        if (clientY < listTop + mids[i]) {
          index = i;
          break;
        }
      }
      return { col: colId, index };
    }, []);

    const endDrag = React.useCallback(() => {
      const d = dragRef.current;
      const s = slotRef.current;
      if (d && s) move(d.taskId, s);
      dragRef.current = null;
      slotRef.current = null;
      setDrag(null);
      setSlot(null);
    }, [move]);

    React.useEffect(() => {
      if (!drag) return;

      const at = pointRef.current;
      const place = () => {
        const next = slotAt(at.x, at.y);
        const cur = slotRef.current;
        if (next && (!cur || cur.col !== next.col || cur.index !== next.index)) {
          slotRef.current = next;
          setSlot(next);
        }
      };

      const onMove = (e: PointerEvent) => {
        const d = dragRef.current;
        if (!d) return;
        x.set(e.clientX - d.offsetX);
        y.set(e.clientY - d.offsetY);
        at.x = e.clientX;
        at.y = e.clientY;
        place();
      };

      // Near the top or bottom edge the page scrolls, so a card can reach a column that is off screen.
      let frame = 0;
      const scroll = () => {
        frame = requestAnimationFrame(scroll);
        const by = at.y < EDGE ? at.y - EDGE : Math.max(0, at.y - (window.innerHeight - EDGE));
        if (!by) return;
        window.scrollBy({ top: Math.max(-EDGE, Math.min(EDGE, by)) / 5, behavior: "instant" });
        place();
      };
      frame = requestAnimationFrame(scroll);

      const onUp = () => endDrag();

      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onUp);

      return () => {
        cancelAnimationFrame(frame);
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onUp);
      };
    }, [drag, endDrag, slotAt, x, y]);

    const startDrag = (e: React.PointerEvent, task: KanbanTask, colId: string, index: number) => {
      if (e.button !== 0) return;
      const el = e.currentTarget as HTMLElement;
      const r = el.getBoundingClientRect();
      const state: DragState = {
        taskId: task.id,
        fromCol: colId,
        width: r.width,
        height: r.height,
        offsetX: e.clientX - r.left,
        offsetY: e.clientY - r.top,
      };
      x.set(r.left);
      y.set(r.top);
      snapshot(task.id, colId);
      dragRef.current = state;
      pointRef.current = { x: e.clientX, y: e.clientY };
      slotRef.current = { col: colId, index };
      setDrag(state);
      setSlot({ col: colId, index });
      setGrabbed(null);
    };

    const originRef = React.useRef<Slot | null>(null);

    const onCardKeyDown = (e: React.KeyboardEvent, task: KanbanTask) => {
      const isGrabbed = grabbed === task.id;

      if (e.key === " " || e.key === "Enter") {
        e.preventDefault();
        if (isGrabbed) {
          setGrabbed(null);
          const at = locate(cols, task.id);
          setAnnouncement(
            at ? `Dropped ${task.title} in ${colName(cols, at.col)}, position ${at.index + 1}.` : "",
          );
        } else {
          const at = locate(cols, task.id);
          originRef.current = at ? { col: at.col, index: at.index } : null;
          setGrabbed(task.id);
          setAnnouncement(`Picked up ${task.title}. Use the arrow keys to move it.`);
        }
        return;
      }

      if (e.key === "Escape" && isGrabbed) {
        e.preventDefault();
        if (originRef.current) move(task.id, originRef.current);
        setGrabbed(null);
        setAnnouncement(`Cancelled. ${task.title} is back where it started.`);
        return;
      }

      if (!isGrabbed) return;
      const at = locate(cols, task.id);
      if (!at) return;
      const colIndex = cols.findIndex((c) => c.id === at.col);

      let to: Slot | null = null;
      if (e.key === "ArrowUp") to = { col: at.col, index: Math.max(0, at.index - 1) };
      if (e.key === "ArrowDown")
        to = { col: at.col, index: Math.min(cols[colIndex].tasks.length - 1, at.index + 1) };
      if (e.key === "ArrowLeft" && colIndex > 0)
        to = { col: cols[colIndex - 1].id, index: Math.min(at.index, cols[colIndex - 1].tasks.length) };
      if (e.key === "ArrowRight" && colIndex < cols.length - 1)
        to = { col: cols[colIndex + 1].id, index: Math.min(at.index, cols[colIndex + 1].tasks.length) };

      if (to) {
        e.preventDefault();
        move(task.id, to);
        setAnnouncement(
          `${task.title} moved to ${colName(cols, to.col)}, position ${to.index + 1}.`,
        );
      }
    };

    const dragged = drag ? locate(cols, drag.taskId) : null;

    return (
      <div ref={ref} className={cn("w-full text-[var(--text)]", movable && "select-none", className)} {...props}>
        <div role="group" aria-label={label} className="lm-board" data-one={cols.length === 1 || undefined}>
          <LayoutGroup>
            {cols.map((col) => {
              const isTarget = slot?.col === col.id && !!drag;
              const tasks = col.tasks.filter((t) => t.id !== drag?.taskId);
              return (
                <section
                  key={col.id}
                  aria-labelledby={`${uid}-${col.id}`}
                  data-kanban-column={col.id}
                  data-target={isTarget || undefined}
                  ref={(el) => {
                    if (el) colRefs.current.set(col.id, el);
                    else colRefs.current.delete(col.id);
                  }}
                  className="lm-board-col"
                >
                  <h2 id={`${uid}-${col.id}`} className="lm-board-head">
                    <i aria-hidden="true" data-stage={col.id} />
                    {col.name} <span className="tabular-nums">{tasks.length + (isTarget ? 1 : 0)}</span>
                  </h2>

                  <div
                    ref={(el) => {
                      if (el) listRefs.current.set(col.id, el);
                      else listRefs.current.delete(col.id);
                    }}
                    className="lm-board-cards"
                  >
                    {tasks.length === 0 && !isTarget && <p className="px-1.5 text-[13px] text-[var(--text-muted)]">No {col.name.toLowerCase()} jobs.</p>}
                    {tasks.map((task, i) => (
                      <React.Fragment key={task.id}>
                        {isTarget && slot!.index === i && <Placeholder height={drag!.height} />}
                        <Card
                          task={task}
                          grabbed={grabbed === task.id}
                          movable={movable}
                          actions={renderActions?.(task)}
                          reduceMotion={!!reduceMotion}
                          elRef={(el) => {
                            if (el) cardRefs.current.set(task.id, el);
                            else cardRefs.current.delete(task.id);
                          }}
                          onPointerDown={(e) => startDrag(e, task, col.id, i)}
                          onKeyDown={(e) => onCardKeyDown(e, task)}
                        />
                      </React.Fragment>
                    ))}
                    {isTarget && slot!.index >= tasks.length && <Placeholder height={drag!.height} />}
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

        <AnimatePresence>
          {drag && dragged && (
            <motion.div
              style={{ x, y, width: drag.width }}
              initial={{ scale: 1, rotate: 0 }}
              animate={{ scale: reduceMotion ? 1 : 1.03, rotate: reduceMotion ? 0 : 1.6 }}
              exit={{ scale: 1, rotate: 0, opacity: 0 }}
              transition={LIFT_SPRING}
              className="pointer-events-none fixed left-0 top-0 z-50 origin-top-left"
            >
              <CardShell task={dragged.task} floating />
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

function Placeholder({ height }: { height: number }) {
  return (
    <motion.div
      layout
      data-kanban-placeholder
      initial={{ opacity: 0, scaleY: 0.7 }}
      animate={{ opacity: 1, scaleY: 1 }}
      exit={{ opacity: 0, scaleY: 0.7 }}
      transition={FLOW_SPRING}
      style={{ height }}
      className={cn(
        "origin-top rounded-[var(--radius-lg)] border border-dashed border-[var(--border-strong)] bg-[var(--surface-sunken)]",
      )}
    />
  );
}

/** A press on a link or button of a card is not a move of the card. */
const onControl = (e: React.SyntheticEvent) => e.target !== e.currentTarget && Boolean((e.target as HTMLElement).closest("a, button"));

function Card({
  task,
  grabbed,
  movable,
  actions,
  reduceMotion,
  elRef,
  onPointerDown,
  onKeyDown,
}: {
  task: KanbanTask;
  grabbed: boolean;
  movable: boolean;
  actions?: React.ReactNode;
  reduceMotion: boolean;
  elRef: (el: HTMLDivElement | null) => void;
  onPointerDown: (e: React.PointerEvent) => void;
  onKeyDown: (e: React.KeyboardEvent) => void;
}) {
  return (
    <motion.div
      ref={elRef}
      layout
      data-kanban-card={task.id}
      {...(movable
        ? {
            tabIndex: 0,
            role: "button",
            "aria-roledescription": "Draggable card",
            "aria-grabbed": grabbed,
            "aria-label": `${task.title}. Press space to pick up.`,
            onPointerDown: (e: React.PointerEvent) => onControl(e) || onPointerDown(e),
            onKeyDown: (e: React.KeyboardEvent) => onControl(e) || onKeyDown(e),
          }
        : {})}
      transition={reduceMotion ? { duration: 0 } : FLOW_SPRING}
      whileHover={reduceMotion ? undefined : { y: -1 }}
      className={cn(
        movable && "cursor-grab touch-none active:cursor-grabbing",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus)]",
        grabbed && "ring-2 ring-[var(--focus)]",
        "min-w-0 rounded-[var(--radius-lg)]",
      )}
    >
      <CardShell task={task} actions={actions} movable={movable} />
    </motion.div>
  );
}

function CardShell({ task, floating, movable, actions }: { task: KanbanTask; floating?: boolean; movable?: boolean; actions?: React.ReactNode }) {
  // A press on a card that moves picks it up, so then only the title opens the record.
  const priority = task.priority ? PRIORITIES[task.priority] : null;
  return (
    <article className="lm-job" data-floating={floating || undefined}>
      <div className="lm-job-top">
        {priority && <span className="lm-due" data-tone={priority.tone}>{priority.label}</span>}
        {task.due && (
          <span className={cn("inline-flex items-center gap-1 text-xs tabular-nums", task.late ? "font-medium text-[var(--danger)]" : "text-[var(--text-muted)]")}>
            <CalendarDays aria-hidden="true" className="size-3.5" />
            {task.late ? "overdue" : "due"} {task.due}
          </span>
        )}
        {task.owner && <AgentLogo id={task.owner.id} size="sm" />}
      </div>
      <h3>
        {task.href ? <Link prefetch={false} draggable={false} href={task.href} className={movable ? "hover:underline" : "lm-open-all"}>{task.title}</Link> : task.title}
      </h3>
      {task.note && <p>{task.note}</p>}
      <div className="lm-job-foot">
        <span>{[task.owner?.name ?? "No owner", task.category].filter(Boolean).join(" · ")}</span>
        {actions}
      </div>
    </article>
  );
}

export default KanbanBoard;
export { KanbanBoard as Component };
