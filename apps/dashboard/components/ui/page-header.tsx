import type { ReactNode } from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

/** The landscape band that opens a page. A page with a way back shows one record, so its title is smaller.
 *  With `eyebrow` it is the tall band of the Brief: the title is a sentence, so the page name stands above it. */
export function PageHeader({
  title,
  subtitle,
  actions,
  back,
  eyebrow,
  logo,
  aside,
  below,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  back?: { href: string; label: string };
  eyebrow?: ReactNode;
  /** A picture beside the title of a record. */
  logo?: ReactNode;
  /** A card beside the title. Only in the tall band. */
  aside?: ReactNode;
  /** A card under the title. Only in the tall band. */
  below?: ReactNode;
  /** Facts and buttons under the title. */
  children?: ReactNode;
}) {
  return (
    <header className="lm-band" data-kind={eyebrow ? 'hero' : back ? 'record' : undefined}>
      {eyebrow ? <div className="lm-band-top">{eyebrow}</div> : null}
      <div className="lm-band-main">
        {back ? (
          <Link href={back.href} className="lm-band-back">
            <ArrowLeft aria-hidden="true" className="size-4" />
            {back.label}
          </Link>
        ) : null}
        <div className={logo ? 'lm-band-named' : undefined}>
          {logo}
          <h1 className="lm-band-title">{title}</h1>
        </div>
        {subtitle ? <p className="lm-band-sub">{subtitle}</p> : null}
        {children ? <div className={eyebrow ? 'mt-4' : 'mt-3 space-y-3'}>{children}</div> : null}
      </div>
      {aside}
      {below}
      {actions ? <div className="lm-band-actions">{actions}</div> : null}
    </header>
  );
}
