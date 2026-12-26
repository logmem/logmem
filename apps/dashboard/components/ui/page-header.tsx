import type { ReactNode } from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

/** The landscape band that opens a page. A page with a way back shows one record, so its title is smaller. */
export function PageHeader({
  title,
  subtitle,
  actions,
  back,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  back?: { href: string; label: string };
  /** Facts and buttons under the title. */
  children?: ReactNode;
}) {
  return (
    <header className="lm-band" data-kind={back ? 'record' : undefined}>
      <div className="lm-band-main">
        {back ? (
          <Link href={back.href} className="lm-band-back">
            <ArrowLeft aria-hidden="true" className="size-4" />
            {back.label}
          </Link>
        ) : null}
        <h1 className="lm-band-title">{title}</h1>
        {subtitle ? <p className="lm-band-sub">{subtitle}</p> : null}
        {children ? <div className="mt-3 space-y-3">{children}</div> : null}
      </div>
      {actions ? <div className="lm-band-actions">{actions}</div> : null}
    </header>
  );
}
