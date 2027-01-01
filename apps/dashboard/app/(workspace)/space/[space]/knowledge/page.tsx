import Link from 'next/link';
import { requireSpace } from '../../../../../lib/server/auth';
import { getKnowledge } from '../../../../../lib/server/knowledge';
import { relativeTime } from '../../../../../lib/inbox-model.mjs';
import { knowledgeSentence } from '../../../../../lib/knowledge-model.mjs';
import { RecallForm } from '../components/recall-form';
import { AgentLogo, PageHeader, RetryButton, StatePanel, StatTile } from '../../../../../components/ui';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export default async function KnowledgePage({ params }: { params: Promise<{ space: string }> }) {
  const { space } = await params;
  await requireSpace(space, 'read');
  const { channels, decisions, now } = await getKnowledge(space);

  return (
    <div className="space-y-3.5 font-sans">
      <PageHeader title="Knowledge" subtitle={knowledgeSentence({ channels, decisions })} />
      <RecallForm space={space} />
      <section aria-label="Decisions" className="lm-stat-grid">
        <StatTile label="Waiting decisions" value={decisions?.waiting ?? 'Unknown'} note={decisions ? 'open or postponed' : 'could not be read'} href={`/space/${space}/decisions`} />
        <StatTile label="Answered decisions" value={decisions?.answered ?? 'Unknown'} note={decisions ? 'in the recent log' : 'could not be read'} href={`/space/${space}/decisions#decisions-answered`} />
      </section>

      <section aria-labelledby="channels" className={channels?.length ? 'lm-soft lm-brief-panel' : 'space-y-3 pt-3'}>
        <h2 id="channels" className="font-heading text-[var(--text)]">
          Channels {channels && <span className="text-[13px] font-normal tabular-nums text-[var(--text-muted)]">{channels.length}</span>}
        </h2>
        {!channels ? (
          <StatePanel variant="error" title="Channels could not be read right now." detail="Nothing is shown because an empty list would be wrong." action={<RetryButton />} />
        ) : channels.length === 0 ? (
          <StatePanel variant="empty" title="No channels yet." detail="A channel appears here when an agent writes a note to it." />
        ) : (
          <ul className="lm-list lm-list-short mt-3">
            {channels.map((c) => (
              <li key={c.id} className="lm-item">
                <AgentLogo id={c.by} size="lg" />
                <div className="lm-item-main">
                  <h3 className="lm-item-title flex flex-wrap items-center gap-2">
                    <Link prefetch={false} data-title={`/space/${space}/knowledge/${encodeURIComponent(c.id)}`} href={`/space/${space}/knowledge/${encodeURIComponent(c.id)}`} className="min-w-0 rounded-[var(--radius-sm)] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]">
                      {c.board ? 'Fleet truth' : `#${c.id}`}
                    </Link>
                    {c.board && <span className="lm-due" data-tone="success">Board</span>}
                  </h3>
                  <p className="mt-1 line-clamp-2 text-sm text-[var(--text-muted)] [overflow-wrap:anywhere]">{c.summary ?? 'No entries yet.'}</p>
                  {c.at > 0 && <p className="lm-item-meta">{c.by} · {relativeTime(c.at, now)}</p>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
