import Link from 'next/link';
import { requireSpace } from '../../../../../lib/server/auth';
import { getKnowledge } from '../../../../../lib/server/knowledge';
import { relativeTime } from '../../../../../lib/inbox-model.mjs';
import { RecallForm } from '../components/recall-form';
import { PageHeader, RetryButton, StatePanel, StatTile } from '../../../../../components/ui';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export default async function KnowledgePage({ params }: { params: Promise<{ space: string }> }) {
  const { space } = await params;
  await requireSpace(space, 'read');
  const { channels, decisions, now } = await getKnowledge(space);

  return (
    <div className="space-y-6 font-sans">
      <PageHeader title="Knowledge" subtitle="What this space decided, and the channels where agents share notes." />
      <RecallForm space={space} />
      <section aria-label="Decisions" className="lm-stat-grid">
        <StatTile label="Waiting decisions" value={decisions?.waiting ?? 'Unknown'} note={decisions ? 'open or postponed' : 'could not be read'} href={`/space/${space}/decisions`} />
        <StatTile label="Answered decisions" value={decisions?.answered ?? 'Unknown'} note={decisions ? 'in the recent log' : 'could not be read'} href={`/space/${space}/decisions#decisions-answered`} />
      </section>

      <section aria-labelledby="channels" className="space-y-2">
        <h2 id="channels" className="font-heading text-base font-semibold text-[var(--text)]">
          Channels {channels && <span className="font-mono text-xs font-normal tabular-nums text-[var(--text-muted)]">{channels.length}</span>}
        </h2>
        {!channels ? (
          <StatePanel variant="error" title="Channels could not be read right now." detail="Nothing is shown because an empty list would be wrong." action={<RetryButton />} />
        ) : channels.length === 0 ? (
          <StatePanel variant="empty" title="No channels yet." detail="A channel appears here when an agent writes a note to it." />
        ) : (
          <ul className="divide-y divide-[var(--border)] rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)]">
            {channels.map((c) => (
              <li key={c.id} className="space-y-1 px-4 py-3">
                <h3 className="flex flex-wrap items-center gap-2 text-sm font-semibold text-[var(--text)]">
                  <Link
                    prefetch={false}
                    href={`/space/${space}/knowledge/${encodeURIComponent(c.id)}`}
                    className="min-w-0 break-all hover:text-[var(--link)] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]"
                  >
                    {c.board ? 'Fleet truth' : `#${c.id}`}
                  </Link>
                  {c.board && <span className="rounded-full bg-[var(--brand-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--brand)]">Board</span>}
                </h3>
                <p className="line-clamp-2 text-sm text-[var(--text)] break-words">{c.summary ?? 'No entries yet.'}</p>
                {c.at > 0 && (
                  <p className="text-xs text-[var(--text-muted)]">
                    {c.by} · {relativeTime(c.at, now)}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
