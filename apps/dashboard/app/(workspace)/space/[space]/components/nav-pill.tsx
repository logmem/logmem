'use client';

import { useLayoutEffect, useRef } from 'react';

/**
 * The highlight behind the active link of a menu. It sits first in a `relative isolate` container, finds the
 * marked link in it and slides there. `active` is the open path, so a new one moves it.
 */
export function NavPill({ active, className = '' }: { active: string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const pill = ref.current;
    const box = pill?.parentElement;
    if (!pill || !box) return;
    const place = (slide: boolean) => {
      const link = box.querySelector<HTMLElement>('[aria-current="page"], [data-marked]');
      // A menu that is not on screen has no size. The next resize places the highlight.
      const show = Boolean(link?.offsetWidth);
      pill.toggleAttribute('data-slide', slide && show && pill.hasAttribute('data-ready'));
      pill.toggleAttribute('data-ready', show);
      if (!link || !show) return;
      pill.style.width = `${link.offsetWidth}px`;
      pill.style.height = `${link.offsetHeight}px`;
      pill.style.transform = `translate(${link.offsetLeft}px, ${link.offsetTop}px)`;
    };
    place(true);
    let first = true;
    const size = new ResizeObserver(() => {
      if (!first) place(false);
      first = false;
    });
    size.observe(box);
    return () => size.disconnect();
  }, [active]);

  return <span ref={ref} aria-hidden="true" className={`lm-nav-pill ${className}`} />;
}
