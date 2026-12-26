import Link from 'next/link';

/** Jobs and Plans are two views of the same work. */
export function WorkTabs({ space, current }: { space: string; current: 'work' | 'plans' }) {
  const tabs = [
    { id: 'work', label: 'Jobs' },
    { id: 'plans', label: 'Plans' },
  ];
  return (
    <nav aria-label="Work views" className="lm-bar">
      {tabs.map((t) => (
        <Link
          key={t.id}
          href={`/space/${space}/${t.id}`}
          aria-current={current === t.id ? 'page' : undefined}
          className="lm-choice"
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
