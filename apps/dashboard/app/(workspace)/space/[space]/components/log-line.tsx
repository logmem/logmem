import { ActivityTimeline, CopyId, KindChip } from '../../../../../components/ui';

const fullTime = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/New_York' });

export interface LogLineEntry {
  key: string;
  ts: number;
  kind: string;
  /** The author as stored, for the logo. */
  by: string | null;
  actor: string;
  summary: string;
  trail: string | null;
  origin: string | null;
  via?: string | null;
  unverified: boolean;
}

/** The log of one job or channel, with a line that joins the authors. */
export function LogLine({ entries, label, now, view }: { entries: LogLineEntry[]; label: string; now: number; /** The page of the log. */ view?: string }) {
  if (entries.length === 0) return <p className="text-sm text-[var(--text-muted)]">No entries here.</p>;
  return (
    <ActivityTimeline
      label={label}
      now={now}
      view={view}
      timeZone="America/New_York"
      headingLevel={3}
      events={entries.map((e) => ({
        id: e.key,
        at: e.ts || now,
        by: e.by,
        actor: e.actor,
        title: e.summary,
        meta: (
          <>
            <KindChip kind={e.kind} />
            {e.via ? <span>via {e.via}</span> : null}
            {e.unverified ? <strong title="LogMem could not verify that a person made this decision." className="font-semibold text-[var(--warning)]">Unverified</strong> : null}
          </>
        ),
        detail: (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {e.ts ? <span>{fullTime.format(e.ts)} ET</span> : null}
            {e.trail ? <span className="inline-flex items-center gap-1.5">Trail <CopyId id={e.trail} label="Copy trail" /></span> : null}
            {e.origin ? <span className="inline-flex items-center gap-1.5">Follows <CopyId id={e.origin} label="Copy origin" /></span> : null}
          </div>
        ),
      }))}
    />
  );
}
