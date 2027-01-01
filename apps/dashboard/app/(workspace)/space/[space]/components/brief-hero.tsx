import Link from 'next/link';
import { Suspense } from 'react';
import { heroTitle, needsParts } from '../../../../../lib/brief-model.mjs';
import type { requireSpace } from '../../../../../lib/server/auth';
import { getHandoffLine, type LineStep } from '../../../../../lib/server/brief';
import { AgentLogo, PageHeader } from '../../../../../components/ui';
import { ACTION_BUTTON, MAIN_BUTTON } from './action-button';

type Viewer = Awaited<ReturnType<typeof requireSpace>>;
export interface NeedCard {
  key: string; kind: 'decision' | 'task' | 'review'; chip: string; next: string; action: string; href: string; record?: string; title: string; body: string;
  by: string | null; byLabel: string | null; plan: string | null; due: string | null; when: string | null;
}

export const NeedChip = ({ kind, children }: { kind: NeedCard['kind']; children: string }) => <span className="lm-need-chip" data-kind={kind}>{children}</span>;

/** The tall band: how many things need this person, how the next one got here, and one button that opens it. */
export function BriefHero({ space, viewer, items, cards, now }: { space: string; viewer: Viewer; items: any[]; cards: NeedCard[]; now: number }) {
  const parts = needsParts(items);
  const next = cards[0];
  return (
    <PageHeader
      title={heroTitle(parts.total)}
      eyebrow={<><span>Brief · {viewer.space.name}</span><span className="lm-live-now">Live</span></>}
      aside={
        <section aria-label="Next item" className="lm-band-aside lm-glass">
          {next ? (
            <>
              <div className="flex items-center justify-between gap-3"><NeedChip kind={next.kind}>{next.next}</NeedChip><span className="text-xs text-[var(--text-muted)]">{next.when}</span></div>
              <p className="lm-card-title">{next.title}</p>
              {next.body ? <p className="line-clamp-4 text-sm text-[var(--text-muted)]">{next.body}</p> : null}
              {next.by ? <p className="flex min-w-0 items-center gap-2 text-[13px] text-[var(--text-muted)]"><AgentLogo id={next.by} size="sm" /><span className="truncate">{next.byLabel}{next.kind === 'review' ? ' owns the job' : ' asks'}</span></p> : null}
              <Link href={next.href} className={`${MAIN_BUTTON} w-full justify-center py-3.5`}>{next.action}</Link>
            </>
          ) : (
            <>
              <p className="lm-card-title">You are up to date.</p>
              <p className="text-sm text-[var(--text-muted)]">New decisions, tasks and reviews show here.</p>
              <Link href={`/space/${space}/inbox`} className={`${ACTION_BUTTON} justify-center`}>Open Inbox</Link>
            </>
          )}
        </section>
      }
      below={next ? (
        <Suspense fallback={<div className="lm-line lm-glass" aria-hidden="true"><div className="lm-skeleton h-[18px] w-44" /><div className="lm-skeleton mt-4 h-[96px]" /></div>}>
          <HandoffLine viewer={viewer} items={items} now={now} />
        </Suspense>
      ) : null}
    >
      <p className="lm-sum">
        <span>Decisions <b>{parts.decision}</b></span><i aria-hidden="true">+</i>
        <span>Tasks <b>{parts.task}</b></span><i aria-hidden="true">+</i>
        <span>Reviews <b>{parts.review}</b></span>
        <strong><i aria-hidden="true">= </i>{parts.total} {parts.total === 1 ? 'item needs' : 'items need'} you</strong>
      </p>
    </PageHeader>
  );
}

const Step = ({ step, node }: { step: LineStep; node: 'past' | 'you' | 'next' }) => (
  <li data-node={node}>
    {node === 'you' ? <span className="lm-line-you" aria-hidden="true">You</span> : <AgentLogo id={step.by} size="round" />}
    <div><strong>{step.title}</strong><span>{step.note}</span></div>
  </li>
);

async function HandoffLine({ viewer, items, now }: { viewer: Viewer; items: any[]; now: number }) {
  const line = await getHandoffLine(viewer, items, now);
  if (!line) return null;
  return (
    <section aria-labelledby="line-h" className="lm-line lm-glass">
      <h2 id="line-h" className="text-[13px] font-medium text-[var(--text-muted)]">How this work reached you</h2>
      <ol>
        {line.steps.map((s) => <Step key={s.key} step={s} node="past" />)}
        <Step step={line.you} node="you" />
        {line.asker ? <Step step={line.asker} node="next" /> : null}
      </ol>
    </section>
  );
}
