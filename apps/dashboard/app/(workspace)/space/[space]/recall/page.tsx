import Link from 'next/link';
import { requireSpace } from '../../../../../lib/server/auth';
import { getRecall, type RecallRow } from '../../../../../lib/server/recall';
import { canSearch, cleanQuery, highlight } from '../../../../../lib/recall-model.mjs';
import { relativeTime } from '../../../../../lib/inbox-model.mjs';
import { CopyId, KindChip, PageHeader, RetryButton, StatePanel } from '../../../../../components/ui';
import { RecallForm } from '../components/recall-form';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export default async function RecallPage({ params, searchParams }: { params: Promise<{ space: string }>; searchParams: Promise<{ q?: string | string[] }> }) {
  const { space } = await params;
  await requireSpace(space, 'read');
  const query = cleanQuery((await searchParams).q);
  const { data, now } = await getRecall(space, canSearch(query) ? query : '');

  return (
    <div className="space-y-3.5 font-sans">
      <PageHeader title="Recall" subtitle="Finds entries by their words in the channel, job and agent logs. The best match is first." />
      <RecallForm space={space} query={query} />

      {!query ? (
        <StatePanel variant="empty" title="Type the words you remember." detail="Recall looks for the words, not the meaning. It reads the newest 500 entries of each log." />
      ) : !canSearch(query) ? (
        <StatePanel variant="empty" title="Recall cannot search for these words." detail="It finds words of two or more letters from a to z, or digits. Nothing was searched." />
      ) : !data ? (
        <StatePanel variant="error" title="The logs could not be searched right now." detail="Nothing is shown because an empty result would be wrong." action={<RetryButton />} />
      ) : (
        <section aria-labelledby="recall-results" className="space-y-3 pt-3">
          <h2 id="recall-results" className="font-heading text-[var(--text)] break-words">
            {data.rows.length === 0 ? 'No matches' : `${data.rows.length} ${data.rows.length === 1 ? 'entry' : 'entries'}`} for “{query}”
          </h2>
          {data.missed > 0 && <p role="alert" className="text-sm text-[var(--warning)]">Some log records could not be read, so a match can be missing.</p>}
          {data.rows.length === 0 ? (
            <StatePanel variant="empty" title="No entry has these words." detail="Try fewer or different words." />
          ) : (
            <ul className="lm-soft lm-brief-panel lm-list">
              {data.rows.map((r) => <ResultRow key={r.key} r={r} query={query} now={now} />)}
            </ul>
          )}
          {data.capped && <p className="px-2 pb-4 text-[13px] text-[var(--text-muted)]">Only the best matches are shown. Add a word to narrow the search.</p>}
        </section>
      )}
    </div>
  );
}

function ResultRow({ r, query, now }: { r: RecallRow; query: string; now: number }) {
  return (
    <li className="lm-item">
      <div className="lm-item-main space-y-2">
      <p className="text-[15px] leading-normal text-[var(--text)] [overflow-wrap:anywhere]">
        {highlight(r.summary, query).map((p, i) => (p.hit ? <mark key={i} className="rounded-sm bg-[var(--brand-subtle)] text-[var(--text)] underline decoration-[var(--brand)] decoration-2 underline-offset-2">{p.text}</mark> : p.text))}
      </p>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--text-muted)]">
        <KindChip kind={r.kind} />
        {r.ts > 0 && <time dateTime={new Date(r.ts).toISOString()} title={new Date(r.ts).toISOString()}>{relativeTime(r.ts, now)}</time>}
        {r.places.map((p) => p.href ? (
          <Link key={p.href} prefetch={false} href={p.href} className="inline-flex min-h-[44px] items-center break-all font-medium md:min-h-0 text-[var(--link)] hover:underline">{p.label}</Link>
        ) : <span key={p.label}>{p.label}</span>)}
        {r.trail && <CopyId id={r.trail} label={`Copy trail ${r.trail}`} />}
        {r.unchecked && <strong className="font-semibold text-[var(--warning)]">Not checked here. Open the log to verify it.</strong>}
      </div>
      </div>
    </li>
  );
}
