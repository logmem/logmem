import Link from 'next/link';
import { Count } from './count';

export function StatTile({
  label,
  value,
  note,
  href,
  tone,
}: {
  label: string;
  value: number | string;
  note?: string;
  href?: string;
  tone?: 'danger' | 'warning' | 'default';
}) {
  const isZero = value === 0 || value === '0';
  // Words such as "Unknown", or a date with a year, do not fit at the size of a number.
  const isText = typeof value === 'string' && (!/\d/.test(value) || value.length > 7);
  const cls = `lm-stat-tile${isZero ? ' is-zero' : ''}${isText ? ' is-text' : ''}`;
  const body = (
    <>
      <span className="lm-stat-tile-label">{label}</span>
      <strong className="lm-stat-tile-value" data-tone={isZero ? undefined : tone}><Count value={value} /></strong>
      {note ? <span className="lm-stat-tile-note">{note}</span> : null}
    </>
  );

  if (href) {
    return (
      <Link href={href} className={cls}>
        {body}
      </Link>
    );
  }
  return <div className={cls}>{body}</div>;
}
