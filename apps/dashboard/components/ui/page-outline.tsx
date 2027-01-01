// The shape of a page before its data arrives. It uses the same parts as the real page, so nothing jumps.
import type { ReactNode } from 'react';

export interface Outline {
  kind: 'brief' | 'list' | 'tiles' | 'plain' | 'form' | 'record' | 'chat';
  title: string;
  sub?: string;
  act?: boolean;
  lines?: number;
  logo?: boolean;
}

/** The sentence below the title. On a phone it can take more than one line. */
const SUB: Record<number, string> = { 1: 'h-[23px]', 2: 'h-[46px] md:h-[23px]', 3: 'h-[69px] md:h-[23px]' };

const Bar = ({ className }: { className: string }) => <div aria-hidden="true" className={`lm-skeleton ${className}`} />;

const Rows = ({ n }: { n: number }) => (
  <div aria-hidden="true" className="lm-soft divide-y divide-[var(--border)]">
    {Array.from({ length: n }, (_, i) => (
      <div key={i} className="flex items-center gap-3 p-4">
        <div className="lm-skeleton h-9 w-9 shrink-0 rounded-[var(--radius-md)]" />
        <div className="min-w-0 flex-1 space-y-2">
          <div className="lm-skeleton h-4" style={{ width: `${72 - ((i * 17) % 38)}%` }} />
          <div className="lm-skeleton h-3 w-1/4" />
        </div>
      </div>
    ))}
  </div>
);

const Tiles = () => (
  <div aria-hidden="true" className="lm-stat-grid">
    {[0, 1, 2, 3].map((i) => (
      <div key={i} className="lm-stat-tile">
        <div className="lm-skeleton h-[18px] w-16" />
        <div className="lm-skeleton h-[40px] w-12" />
      </div>
    ))}
  </div>
);

const Card = ({ height }: { height: string }) => (
  <div aria-hidden="true" className={`lm-soft lm-brief-panel space-y-3 ${height}`}>
    <div className="lm-skeleton h-6 w-40" />
    <div className="lm-skeleton h-4 w-3/4" />
    <div className="lm-skeleton h-4 w-1/2" />
  </div>
);

const SHAPE: Record<Outline['kind'], ReactNode> = {
  brief: <><Tiles /><Rows n={4} /></>,
  tiles: <><Tiles /><Rows n={6} /></>,
  list: (
    <>
      <div aria-hidden="true" className="lm-bar"><div className="lm-skeleton h-[44px] w-full max-w-md" /></div>
      <Rows n={6} />
    </>
  ),
  plain: <div className="space-y-3 pt-3"><Bar className="h-7 w-56" /><Rows n={5} /></div>,
  form: <><Card height="min-h-[190px]" /><Card height="min-h-[190px]" /></>,
  record: <><Card height="min-h-[150px]" /><Rows n={4} /></>,
  chat: null,
};

export function PageOutline({ kind, title, sub, act, lines = 1, logo, children }: Outline & { children?: ReactNode }) {
  return (
    <div className="space-y-3.5 font-sans" aria-busy="true">
      {kind === 'brief' ? (
        <div className="lm-band" data-kind="hero">
          <div className="lm-band-top"><Bar className="h-[18px] w-32" /></div>
          <div className="lm-band-main">
            <Bar className="h-[44px] w-full max-w-lg md:h-[72px]" />
            <Bar className="mt-2.5 h-[23px] w-full max-w-sm" />
          </div>
          <div className="lm-band-aside"><Bar className="h-[190px]" /></div>
          <div className="lm-line"><Bar className="h-[370px] md:h-[160px]" /></div>
        </div>
      ) : (
        <div className="lm-band" data-kind={kind === 'record' ? 'record' : undefined}>
          <div className="lm-band-main">
            {kind === 'record' ? <div className="lm-band-back"><Bar className="h-[20px] w-32" /></div> : null}
            <div className={logo ? 'lm-band-named' : undefined}>
              {logo ? <span aria-hidden="true" data-size="xl" className="lm-agent-logo lm-skeleton" /> : null}
              {title ? <h1 className="lm-band-title">{title}</h1> : <Bar className={kind === 'record' ? 'h-[34px] w-full max-w-md md:h-[40px]' : 'h-[42px] w-60 md:h-[54px]'} />}
            </div>
            {sub ? <p className="lm-band-sub">{sub}</p> : <Bar className={`mt-2.5 w-full max-w-sm ${SUB[lines]}`} />}
          </div>
          {act ? <div className="lm-band-actions"><Bar className="h-[44px] w-28 md:h-[40px]" /></div> : null}
        </div>
      )}
      {SHAPE[kind]}
      {children}
    </div>
  );
}
