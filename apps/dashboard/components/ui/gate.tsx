import type { ReactNode } from 'react';
import { Logo } from '../logo';

/** A page outside a space: the full landscape, the logo and one centred card. */
export function Gate({ children, wide = false, alert = false }: { children: ReactNode; wide?: boolean; alert?: boolean }) {
  return (
    <main className="lm-gate">
      <Logo className="h-7 w-auto" />
      <div role={alert ? 'alert' : undefined} data-wide={wide || undefined} className="lm-soft lm-gate-card">
        {children}
      </div>
    </main>
  );
}
