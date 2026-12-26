import Link from 'next/link';
import { requireSpace } from '../../../../../lib/server/auth';
import { getClients, getWeekActivity } from '../../../../../lib/server/brief';
import { getTodayData } from '../../../../../lib/server/today';
import type { RecentRow } from '../../../../../lib/server/today';
import { relativeTime } from '../../../../../lib/inbox-model.mjs';
import { gauge, needCards, oldestRequest, presence, teamWaits, tiles, updatedLabel, whoLabel } from '../../../../../lib/brief-model.mjs';
import { blockedReason, coverageNotice, recentRows } from '../../../../../lib/today-model.mjs';
import { AgentLogo, KindChip, kindGroup, PageHeader, StatTile, StatePanel, RetryButton, StatusStrip } from '../../../../../components/ui';
import { ACTION_BUTTON, MAIN_BUTTON } from '../components/action-button';
import { BriefCharts } from '../components/brief-charts';
import { BriefHero, NeedChip, type NeedCard } from '../components/brief-hero';
import { BriefReceipt } from '../components/brief-receipt';
import { ImportBanner } from '../components/import-banner';
import { SeedCard } from '../components/seed-card';
import { SetupGuide } from '../components/setup-guide';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;
export const metadata = { title: 'Brief · LogMem' };

const LINK =
  'inline-flex min-h-[44px] items-center rounded-[var(--radius-sm)] text-sm font-medium text-[var(--link)] underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)] md:min-h-0';
const AGENTS_SHOWN = 8;
const WAITS_SHOWN = 8;

/** Colour group of one update. The kind stands beside it in words. */
const dotOf = (kind: string | null) =>
  ['done', 'accepted'].includes(kind ?? '') ? 'done' : ['stuck', 'problem', 'alert'].includes(kind ?? '') ? 'bad' : kindGroup(kind);

/** The page of the place an entry was written to. */
function placeOf(where: string | null, base: string) {
  const [, ns, id] = /^(job|channel|agent):(.+)$/.exec(where ?? '') ?? [];
  if (!ns) return null;
  return { label: id, href: `${base}/${{ job: 'work', channel: 'knowledge', agent: 'agents' }[ns]}/${encodeURIComponent(id)}` };
}

export default async function TodayPage({ params }: { params: Promise<{ space: string }> }) {
  const { space } = await params;
  // Cached per request: getTodayData reuses this check.
  const viewer = await requireSpace(space, 'read');
  const { view, queue, setup, unavailable, now } = await getTodayData(space);

  if (unavailable || !view) {
    return (
      <div className="space-y-6 font-sans">
        <PageHeader title="Brief" />
        <StatePanel
          variant="error"
          title="LogMem could not read this space."
          detail="Nothing is shown because an empty page would be wrong."
          action={<RetryButton />}
        />
      </div>
    );
  }

  const base = `/space/${space}`;
  const setupGuide = setup ? <SetupGuide space={space} person={viewer.person} facts={setup} canManage={viewer.permissions.canManageMembers} /> : null;
  const notice = coverageNotice(view);
  const noticeStrip = notice ? <StatusStrip message={notice} tone="warning" storageKey={`lm-brief-notice:${space}:${notice}`} /> : null;
  const importBanner = <ImportBanner space={space} receipt={view.import_receipt} />;

  // An empty space shows the way to fill it, not four zeros and empty lists.
  const fresh = setup?.fresh === true;
  const needs: any[] = view.needs_items ?? [];
  const agents: any[] = view.agents ?? [];
  const cards = needCards(needs, { base, person: viewer.person, now }) as NeedCard[];
  const waits = teamWaits(view) as any[];
  const blocked: number = view.blocked?.length ?? 0;
  const recent: RecentRow[] = recentRows(view, 6);
  const request = oldestRequest(queue, now);
  const who = (ref: string | null) => whoLabel(ref, viewer.person) ?? 'unknown';

  return (
    <div className="space-y-6 font-sans">
      {fresh ? <PageHeader title="Brief" /> : (
        <>
          <BriefHero space={space} viewer={viewer} items={needs} cards={cards} now={now} />
          <nav aria-label="Workspace numbers" className="lm-stat-grid">
            {tiles({ needs, queue, agents, plans: view.plans, base }, now).map((t) => (
              <StatTile key={t.id} label={t.label} value={t.value} note={t.note} href={t.href} tone={t.tone as 'danger' | undefined} />
            ))}
          </nav>
        </>
      )}

      {importBanner}
      {fresh ? null : <BriefReceipt space={space} />}
      {noticeStrip}
      {/* One place in the tree, so text typed here stays when the first entry arrives. */}
      {setupGuide}

      {fresh ? <SeedCard project={viewer.space.name} /> : (
        <>
          <section aria-labelledby="needs-h" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="needs-h" className="font-heading text-[var(--text)]">Needs your attention <b className="font-normal text-[var(--text-muted)]">{needs.length}</b></h2>
              <Link href={`${base}/inbox`} className={LINK}>Open Inbox</Link>
            </div>
            {cards.length === 0 ? (
              <StatePanel variant="empty" title="Nothing in this space needs you now." detail="Decisions, tasks for a person and finished work to confirm appear here as soon as agents raise them." />
            ) : (
              <ul className="grid gap-3.5 lg:grid-cols-2">
                {cards.map((c, i) => (
                  <li key={c.key} className="lm-soft lm-need">
                    <NeedChip kind={c.kind}>{c.chip}</NeedChip>
                    <h3 className="lm-card-title">{c.title}</h3>
                    {c.body ? <p className="line-clamp-3 text-sm text-[var(--text-muted)]">{c.body}</p> : null}
                    <div className="mt-auto flex flex-wrap items-center gap-3 pt-1">
                      <p className="flex min-w-0 flex-1 basis-48 items-center gap-2 text-xs text-[var(--text-muted)]">
                        {c.by ? <AgentLogo id={c.by} size="sm" /> : null}
                        <span className="min-w-0 [overflow-wrap:anywhere]">{[c.byLabel, c.plan, c.due ? `due ${c.due}` : null, c.when].filter(Boolean).join(' · ')}</span>
                      </p>
                      <Link href={c.href} aria-label={`${c.action}: ${c.title}`} className={i === 0 ? MAIN_BUTTON : ACTION_BUTTON}>{c.action}</Link>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <div className="grid gap-3.5 lg:grid-cols-2">
            <section aria-labelledby="agents-h" className="lm-soft lm-brief-panel">
              <div className="lm-brief-head"><h2 id="agents-h" className="font-heading text-[var(--text)]">Agents</h2><Link href={`${base}/agents`} className={LINK}>View agents</Link></div>
              {agents.length === 0 ? <p className="text-sm text-[var(--text-muted)]">No agents yet. Connect an agent and it appears here.</p> : (
                <ul className="divide-y divide-[var(--border)] border-t border-[var(--border)]">
                  {agents.slice(0, AGENTS_SHOWN).map((a) => {
                    const p = presence(a);
                    return (
                      <li key={a.id}>
                        <Link href={`${base}/agents/${encodeURIComponent(a.id)}`} className="lm-agent-row">
                          <AgentLogo id={a.id} />
                          <span className="min-w-0 flex-1"><b className="block truncate text-sm font-semibold text-[var(--text)]">{a.id}</b><span className="line-clamp-2 text-[13px] text-[var(--text-muted)]">{a.doing || (a.job ? `On ${a.job}` : 'Nothing recorded')}</span></span>
                          <span className="shrink-0 text-right text-xs text-[var(--text-muted)]"><span className="lm-presence-dot" data-state={p.state}>{p.label}</span><span className="block">{updatedLabel(a.seen)}</span></span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
              {agents.length > AGENTS_SHOWN ? <p className="pt-2 text-xs text-[var(--text-muted)]">{agents.length - AGENTS_SHOWN} more on the Agents page.</p> : null}
            </section>

            <div className="flex min-w-0 flex-col gap-3.5">
              <section aria-labelledby="request-h" className="lm-soft lm-brief-panel">
                <div className="lm-brief-head"><h2 id="request-h" className="font-heading text-[var(--text)]">Oldest open request</h2><Link href={`${base}/inbox#inbox-handoffs`} className={LINK}>Inbox</Link></div>
                {request ? (
                  <div className="space-y-2.5">
                    <p className="lm-route"><AgentLogo id={request.from} /><span>{who(request.from)}</span><i aria-hidden="true" /><span className="sr-only">to</span><AgentLogo id={request.to} /><span>{who(request.to)}</span></p>
                    <Link href={`${base}/requests/${encodeURIComponent(request.id)}`} className="block rounded-[var(--radius-sm)] text-base font-semibold text-[var(--text)] [overflow-wrap:anywhere] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]">{request.title}</Link>
                    <p className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]"><span className="lm-due" data-tone={request.tone ?? undefined}>{request.due}</span>{request.opened}</p>
                  </div>
                ) : <p className="text-sm text-[var(--text-muted)]">{queue ? 'No open request on the first Inbox page.' : 'Unavailable. LogMem could not read the open requests.'}</p>}
              </section>

              <section aria-labelledby="recent-h" className="flex-1 lm-soft lm-brief-panel">
                <div className="lm-brief-head"><h2 id="recent-h" className="font-heading text-[var(--text)]">Recent</h2><span className="lm-live-now">Live</span></div>
                {recent.length === 0 ? <p className="text-sm text-[var(--text-muted)]">No job in this space has an update yet.</p> : (
                  <ol className="lm-feed">
                    {recent.map((e) => {
                      const place = placeOf(e.where, base);
                      return (
                        <li key={e.key} data-group={dotOf(e.kind)}>
                          <div className="flex items-baseline justify-between gap-3"><p className="line-clamp-3 min-w-0 text-sm font-medium text-[var(--text)] [overflow-wrap:anywhere]">{e.summary}</p><span className="shrink-0 text-xs text-[var(--text-muted)]">{relativeTime(e.ts, now)}</span></div>
                          <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]"><KindChip kind={e.kind} />{who(e.by)}{place ? <Link href={place.href} className="text-[var(--link)] underline [overflow-wrap:anywhere]">{place.label}</Link> : null}</p>
                        </li>
                      );
                    })}
                  </ol>
                )}
                <Link href={`${base}/activity`} className={LINK}>View all activity →</Link>
              </section>
            </div>
          </div>

          {/* These reads start here and arrive later, so they never hold the page. */}
          <BriefCharts store={viewer.namespace} gauge={gauge(view)} week={getWeekActivity(viewer, now, recent.length > 0)} clients={getClients(viewer, agents)} now={now} />

          {blocked > 0 ? (
            <section aria-labelledby="waiting-h" className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 id="waiting-h" className="font-heading text-[var(--text)]">Waiting on your team <b className="font-normal text-[var(--text-muted)]">{waits.length}</b></h2>
                <Link href={`${base}/work`} className={LINK}>{blocked === 1 ? 'See the blocked job in Work' : `See all ${blocked} blocked jobs in Work`}</Link>
              </div>
              {waits.length === 0 ? <p className="text-sm text-[var(--text-muted)]">Each blocked job waits on a task or a decision of a person.</p> : (
                <ul className="grid gap-3.5 lg:grid-cols-2">
                  {waits.slice(0, WAITS_SHOWN).map((j) => (
                    <li key={j.id} className="lm-soft flex flex-wrap items-center gap-4 px-5 py-4">
                      <div className="min-w-0 flex-1 basis-56 space-y-1">
                        <h3 className="text-[15px] font-semibold text-[var(--text)] [overflow-wrap:anywhere]">{j.title || j.id}</h3>
                        <p className="text-xs text-[var(--text-muted)]">{[j.plan || 'No plan', j.owner ? who(j.owner) : 'Owner not assigned', j.since ? `blocked ${relativeTime(j.since, now)}` : null].filter(Boolean).join(' · ')}</p>
                        <p className="line-clamp-4 text-[13px] text-[var(--text)] [overflow-wrap:anywhere]">{blockedReason(j.blocked_on)}</p>
                      </div>
                      <Link href={`${base}/work/${encodeURIComponent(j.id)}`} aria-label={`Review blocker: ${j.title || j.id}`} className={ACTION_BUTTON}>Review blocker</Link>
                    </li>
                  ))}
                </ul>
              )}
              {waits.length > WAITS_SHOWN ? <p className="text-sm text-[var(--text-muted)]">{waits.length - WAITS_SHOWN} more in Work.</p> : null}
            </section>
          ) : null}

          <details className="text-sm text-[var(--text-muted)]">
            <summary className="inline-flex min-h-[44px] cursor-pointer items-center rounded-[var(--radius-sm)] font-medium text-[var(--link)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]">About these numbers</summary>
            <div className="max-w-[70ch] space-y-1.5 pb-2">
              <p>Counts come from the records that LogMem read when this page last changed. Overdue reads the first page of open requests.</p>
              <p>The two activity charts count the activity index of the last seven days, in your time zone. An entry in several logs counts once.</p>
              {[...(view.coverage?.notes ?? []), ...(queue?.coverage?.notes ?? [])].map((n: string) => <p key={n}>{n}</p>)}
              {queue ? null : <p>The open requests could not be read.</p>}
              {(view.coverage?.errors ?? []).map((e: any, i: number) => <p key={i} className="[overflow-wrap:anywhere]">{e.source}: {e.message}</p>)}
            </div>
          </details>
        </>
      )}
    </div>
  );
}
