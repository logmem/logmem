'use client';

import { useLayoutEffect, useRef } from 'react';
import { tick } from './live-motion';

/** A number that ticks when it changes. With `at`, the server time of the number, a filter does not tick it. */
export function Count({ value, at }: { value: number | string; at?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const last = useRef({ value, at });
  useLayoutEffect(() => {
    const was = last.current;
    last.current = { value, at };
    const from = parseFloat(String(was.value));
    const to = parseFloat(String(value));
    if (from === to || Number.isNaN(from) || Number.isNaN(to) || (at !== undefined && at === was.at)) return;
    tick(ref.current!, to > from);
  }, [value, at]);
  return <span ref={ref} className="inline-block tabular-nums">{value}</span>;
}
