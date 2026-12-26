'use client';

import * as React from 'react';
import { CheckCircle2, Circle, Loader2 } from 'lucide-react';
import { cn } from '../../lib/utils';

export interface AgentStatusTask {
  id: string;
  label: string;
  status: 'complete' | 'pending' | 'running';
  meta?: string | null;
}

export interface AgentStatusProps extends React.ComponentProps<'section'> {
  detail?: string | null;
  tasks?: AgentStatusTask[];
  title: string;
  badge?: string | null;
}

function TaskStatus({ status }: Pick<AgentStatusTask, 'status'>) {
  if (status === 'complete') {
    return (
      <CheckCircle2
        aria-label="Complete"
        className="size-3.5 text-[var(--success)]"
      />
    );
  }
  if (status === 'running') {
    return (
      <Loader2
        aria-label="Running"
        className="size-3.5 animate-spin text-[var(--brand)] motion-reduce:animate-none"
      />
    );
  }
  return <Circle aria-label="Pending" className="size-3 text-[var(--text-subtle)]" />;
}

export function AgentStatus({
  className,
  detail,
  tasks = [],
  title,
  badge,
  ...props
}: AgentStatusProps) {
  const complete = tasks.filter((task) => task.status === 'complete').length;

  return (
    <section
      data-slot="agent-status"
      className={cn(
        'lm-soft lm-brief-panel h-full font-sans text-sm text-[var(--text-muted)]',
        className,
      )}
      {...props}
    >
      <header className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="min-w-0 font-heading text-[var(--text)] break-words">{title}</h2>
            {badge ? (
              <span className="lm-due">
                {badge}
              </span>
            ) : null}
          </div>
          {detail ? <p className="mt-1.5 text-sm text-[var(--text-muted)] break-words">{detail}</p> : null}
        </div>
        {tasks.length > 0 ? (
          <span className="shrink-0 text-xs tabular-nums text-[var(--text-muted)]">
            {complete}/{tasks.length}
          </span>
        ) : null}
      </header>

      {tasks.length > 0 ? (
        <ul className="mt-4">
          {tasks.map((task) => (
            <li
              key={task.id}
              className="flex items-center justify-between gap-2 border-t border-[var(--border)] py-2.5 text-sm"
            >
              <div className="flex min-w-0 items-center gap-2">
                <span className="flex size-4 shrink-0 items-center justify-center">
                  <TaskStatus status={task.status} />
                </span>
                <span
                  className={cn(
                    'min-w-0 break-words',
                    task.status === 'complete' ? 'text-[var(--text-muted)] line-through' : 'text-[var(--text)]',
                  )}
                >
                  {task.label}
                </span>
              </div>
              {task.meta ? (
                <span className="shrink-0 text-xs text-[var(--text-muted)]">{task.meta}</span>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

export default AgentStatus;
