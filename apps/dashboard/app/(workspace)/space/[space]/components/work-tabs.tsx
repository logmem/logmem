import Link from 'next/link';

/** Jobs and Plans are two views of the same work. */
export function WorkTabs({ space, current }: { space: string; current: 'work' | 'plans' }) {
  const tabs = [
    { id: 'work', label: 'Jobs' },
    { id: 'plans', label: 'Plans' },
  ];
  return (
    <nav aria-label="Work views" className="flex gap-1 border-b border-[var(--border)]">
      {tabs.map((t) => (
        <Link
          key={t.id}
          href={`/space/${space}/${t.id}`}
          aria-current={current === t.id ? 'page' : undefined}
          className="-mb-px inline-flex min-h-[44px] items-center border-b-2 border-transparent px-3 text-sm font-medium text-[var(--text-muted)] hover:text-[var(--text)] aria-[current=page]:border-[var(--brand)] aria-[current=page]:text-[var(--text)] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--focus)]"
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
