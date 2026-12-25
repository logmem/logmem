import Link from 'next/link';
import { getChannel } from '../../../../../../lib/server/knowledge';
import { relativeTime, shortName } from '../../../../../../lib/inbox-model.mjs';
import { CopyId, EntryRow, PageHeader, RetryButton, StatePanel } from '../../../../../../components/ui';
import { ACTION_BUTTON } from '../../components/action-button';
import { TruthBoardView } from '../../components/truth-board-view';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const fullTime = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/New_York' });

export default async function ChannelPage({
  params,
  searchParams,
}: {
  params: Promise<{ space: string; channel: string }>;
  searchParams: Promise<{ before?: string | string[] }>;
}) {
  const { space, channel: rawId } = await params;
  const { before } = await searchParams;
  const older = typeof before === 'string';
  const { channel, unavailable, now } = await getChannel(space, rawId, older ? before : undefined);
  const back = (
    <Link href={`/space/${space}/knowledge`} className="inline-flex min-h-[32px] items-center text-xs font-medium text-[var(--text-muted)] hover:text-[var(--link)] hover:underline">
      ← Back to Knowledge
    </Link>
  );

  if (!channel) {
    return (
      <div className="space-y-6 font-sans">
        <PageHeader title="Channel" subtitle={`space:${space}`} />
        {unavailable ? (
          <StatePanel variant="error" title="This channel could not be read right now." detail="Nothing is shown because an empty channel would be wrong." action={<RetryButton />} />
        ) : (
          <StatePanel variant="empty" title="This space has no such channel." detail="It may be in another space, or the link is wrong." />
        )}
        {back}
      </div>
    );
  }

  const href = `/space/${space}/knowledge/${encodeURIComponent(channel.id)}`;
  return (
    <div className="space-y-6 font-sans">
      <div className="space-y-2">
        {back}
        <PageHeader
          title={channel.isBoard ? 'Fleet truth' : `#${channel.id}`}
          subtitle={channel.about ?? (channel.isBoard ? 'A read-only list of facts with their source. A scheduled agent writes it.' : undefined)}
          actions={<CopyId id={`channel:${channel.id}`} label={`Copy channel:${channel.id}`} />}
        />
        {channel.owner && <p className="text-xs text-[var(--text-muted)] break-all">Owner: {shortName(channel.owner)}</p>}
      </div>

      {channel.isBoard && <TruthBoardView board={channel.board} now={now} />}

      <section aria-labelledby="channel-log" className="space-y-2">
        <h2 id="channel-log" className="scroll-mt-16 font-heading text-base font-semibold text-[var(--text)]">{older ? 'Older entries' : 'Log'}</h2>
        {channel.entries.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">No entries here.</p>
        ) : (
          <ul className="divide-y divide-[var(--border)] overflow-hidden rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)]">
            {channel.entries.map((e) => (
              <EntryRow key={e.key} timeLabel={relativeTime(e.ts, now)} timeTitle={fullTime.format(e.ts)} kind={e.kind} actor={e.actor} summary={e.summary} trail={e.trail} origin={e.origin} via={e.via} unverified={e.unverified} />
            ))}
          </ul>
        )}
        <div className="flex flex-wrap gap-2">
          {older && <Link href={`${href}#channel-log`} className={ACTION_BUTTON}>Newest entries</Link>}
          {channel.nextCursor && <Link href={`${href}?before=${channel.nextCursor}#channel-log`} className={ACTION_BUTTON}>Older entries</Link>}
        </div>
      </section>
    </div>
  );
}
