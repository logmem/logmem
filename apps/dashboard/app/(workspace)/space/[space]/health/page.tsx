import Link from 'next/link';
import { requireSpace } from '../../../../../lib/server/auth';
import { healthSentence } from '../../../../../lib/health-model.mjs';
import { getHealth } from '../../../../../lib/server/health';
import { AgentLogo, PageHeader, RetryButton, StatePanel, StatTile } from '../../../../../components/ui';
import { DailyCheck } from '../components/health-check-view';
import { WaitingRequests } from '../components/health-requests-view';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const STATE_TONE: Record<string, string> = { pass: 'text-[var(--success)]', failed: 'text-[var(--danger)]', missed: 'text-[var(--danger)]', partial: 'text-[var(--warning)]' };

export default async function HealthPage({ params }: { params: Promise<{ space: string }> }) {
  const { space } = await params;
  await requireSpace(space, 'read');
  const { data, now } = await getHealth(space);
  const header = <PageHeader title="Health" subtitle={data ? healthSentence(data) : 'Requests that nobody answered, the daily check, and the receipts agents saved.'} />;

  if (!data) {
    return (
      <div className="space-y-3.5 font-sans">
        {header}
        <StatePanel variant="error" title="Health could not be read right now." detail="Nothing is shown because an empty page would look healthy." action={<RetryButton />} />
      </div>
    );
  }

  const { check, receipts } = data;
  const latest = check?.days[0];
  const mirror = latest?.signals.find((s) => s.key === 'mirror');

  return (
    <div className="space-y-3.5 font-sans">
      {header}
      <section aria-label="Summary" className="lm-stat-grid">
        <StatTile label="Requests waiting" value={data.total} note={`${data.handoffs} handoffs, ${data.others} other`} href="#health-requests" />
        <StatTile label="Overdue" value={data.overdue} tone="danger" note="past the reply deadline" href="#health-requests" />
        <StatTile label="Agents with receipts" value={receipts ? receipts.length : 'Unknown'} note={receipts ? 'saved today' : 'could not be read'} href="#health-receipts" />
        <StatTile label="Missing copies" value={mirror?.value ?? 'Unknown'} tone="danger" note={!check ? 'could not be read' : !latest ? 'no daily check yet' : mirror?.value == null ? 'the copy check was off' : `check of ${latest.date}`} href="#health-check" />
      </section>

      <WaitingRequests space={space} requests={data.requests} total={data.total} complete={data.complete} dataErrors={data.dataErrors} now={now} />
      <DailyCheck space={space} check={check} />

      <section aria-labelledby="health-receipts" className="lm-soft lm-brief-panel space-y-3">
        <h2 id="health-receipts" className="scroll-mt-16 font-heading text-[var(--text)]">Receipts saved today</h2>
        {!receipts ? (
          <StatePanel variant="error" title="Receipts could not be read right now." action={<RetryButton />} />
        ) : receipts.length === 0 ? (
          <StatePanel variant="empty" title="No receipts saved today." detail="An agent saves a receipt when it syncs in the morning, at midday or at closeout." />
        ) : (
          <ul className="lm-list">
            {receipts.map((r) => (
              <li key={r.agent} className="lm-item items-center">
                <AgentLogo id={r.agent} />
                <Link prefetch={false} href={`/space/${space}/agents/${encodeURIComponent(r.agent)}`} className="min-w-0 flex-[1_1_70%] break-words rounded-[var(--radius-sm)] text-[15px] font-medium text-[var(--text)] hover:underline sm:w-44 sm:flex-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]">
                  {r.agent}
                </Link>
                {r.slots.map((s) => (
                  <span key={s.slot} className="text-[13px] text-[var(--text-muted)]">
                    <span className="capitalize">{s.slot}</span> <strong className={`font-semibold ${STATE_TONE[s.state] ?? 'text-[var(--text)]'}`}>{s.state}</strong>
                    {s.attempts > 1 && `, ${s.attempts} tries`}
                  </span>
                ))}
              </li>
            ))}
          </ul>
        )}
        <p className="text-[13px] text-[var(--text-muted)]">
          Receipts show what agents saved. They do not prove that a scheduler runs. See the{' '}
          <Link prefetch={false} href={`/space/${space}/schedule`} className="text-[var(--link)] underline">Schedule</Link> for planned runs.
        </p>
      </section>
    </div>
  );
}
