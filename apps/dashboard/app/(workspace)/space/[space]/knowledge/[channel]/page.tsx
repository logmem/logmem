import Link from 'next/link';
import { getChannel } from '../../../../../../lib/server/knowledge';
import { whoLabel } from '../../../../../../lib/inbox-model.mjs';
import { CopyId, PageHeader, RetryButton, StatePanel } from '../../../../../../components/ui';
import { ACTION_BUTTON } from '../../components/action-button';
import { LogLine } from '../../components/log-line';
import { TruthBoardView } from '../../components/truth-board-view';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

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
  const back = { href: `/space/${space}/knowledge`, label: 'Back to Knowledge' };

  if (!channel) {
    return (
      <div className="space-y-3.5 font-sans">
        <PageHeader back={back} title="Channel" />
        {unavailable ? (
          <StatePanel variant="error" title="This channel could not be read right now." detail="Nothing is shown because an empty channel would be wrong." action={<RetryButton />} />
        ) : (
          <StatePanel variant="empty" title="This space has no such channel." detail="It may be in another space, or the link is wrong." />
        )}
      </div>
    );
  }

  const href = `/space/${space}/knowledge/${encodeURIComponent(channel.id)}`;
  return (
    <div className="space-y-3.5 font-sans">
      <PageHeader
        back={back}
        title={channel.isBoard ? 'Fleet truth' : `#${channel.id}`}
        subtitle={channel.about ?? (channel.isBoard ? 'A read-only list of facts with their source. A scheduled agent writes it.' : undefined)}
        actions={<CopyId id={`channel:${channel.id}`} label={`Copy channel:${channel.id}`} />}
      >
        {channel.owner && <p className="text-[13px] text-[var(--text-muted)] break-all">Owner: {whoLabel(channel.owner)}</p>}
      </PageHeader>

      {channel.isBoard && <TruthBoardView board={channel.board} now={now} />}

      <section aria-labelledby="channel-log" className="space-y-3 pt-3">
        <h2 id="channel-log" className="scroll-mt-16 font-heading text-[var(--text)]">{older ? 'Older entries' : 'Log'}</h2>
        <LogLine label={`Log of ${channel.isBoard ? 'Fleet truth' : `#${channel.id}`}`} now={now} view={older ? before : ''} entries={channel.entries} />
        <div className="flex flex-wrap gap-2">
          {older && <Link href={`${href}#channel-log`} className={ACTION_BUTTON}>Newest entries</Link>}
          {channel.nextCursor && <Link href={`${href}?before=${channel.nextCursor}#channel-log`} className={ACTION_BUTTON}>Older entries</Link>}
        </div>
      </section>
    </div>
  );
}
