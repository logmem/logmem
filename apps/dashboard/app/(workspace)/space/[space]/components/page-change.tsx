'use client';

// A click on a link gets an answer at once. The next page needs the server, so until it is ready this shows
// the outline of that page, which is already in the browser. The old page stays mounted and hidden, so a
// cancelled change gives it back with its typed text.
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, useTransition } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { PageOutline } from '../../../../../components/ui';
import { ACTION_BUTTON } from './action-button';
import { addressOf, changeOf, outlineOf, OUTLINE_SLOW_MS } from '../../../../../lib/page-outline.mjs';

type Change = { from: string; to: string; what: 'page' | 'same-page' };
/** Where the person was when the change started. */
interface Trip { from: string; at?: number; scroll: number; focus: HTMLElement | null; back?: boolean }
interface PageChangeState {
  /** The path that the person goes to while its outline shows. Else the path of the open page. */
  path: string;
  change: Change | null;
  trip: React.RefObject<Trip | null>;
  /** Say that a router.push() to this address starts now. True when an outline shows. */
  start: (href: string) => boolean;
}

const Context = createContext<PageChangeState>({ path: '', change: null, trip: { current: null }, start: () => false });
export const usePageChange = () => useContext(Context);

export function PageChange({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? '';
  const here = addressOf(pathname, useSearchParams()?.toString());
  const [asked, setAsked] = useState<Change | null>(null);
  // React ends this transition together with the navigation that starts in the same event. So a change also
  // ends when the server sends the person back to the same address.
  const [pending, follow] = useTransition();
  const [, mark] = useState(0);
  const trip = useRef<Trip | null>(null);
  const [returning, setReturning] = useState(false);
  const change = returning || (pending && asked?.from === here) ? asked : null;

  const start = useCallback((href: string) => {
    const url = new URL(href, window.location.href);
    if (url.origin !== window.location.origin) return false;
    const to = addressOf(url.pathname, url.search);
    const what = changeOf(here, to);
    setReturning(false);
    setAsked(what ? { from: here, to, what } : null);
    if (!what) return false;
    // A second click during a change keeps the place of the first one.
    if (what === 'page' && trip.current?.from !== here) {
      trip.current = { from: here, at: window.navigation?.currentEntry?.index, scroll: window.scrollY, focus: document.activeElement as HTMLElement | null };
    }
    follow(() => mark((n) => n + 1));
    return what === 'page' && Boolean(outlineOf(to));
  }, [here]);

  // The trip ends when a page opens or the server sends the person back. Only a Back during the change leaves
  // the browser one entry before the start, and then the listener below still needs the trip.
  useEffect(() => {
    const t = trip.current;
    if (!change && t && (t.at === undefined || window.navigation?.currentEntry?.index !== t.at - 1)) trip.current = null;
  }, [change, here]);

  // The browser adds the next page to its history only when it is ready. So a Back before that skips the page
  // that the person left. This goes one step forward again, and the outline stays until that page is back.
  // A browser without the Navigation API keeps its plain Back. The listener is always on: the router answers
  // the same event first, and that would remove a listener that lives only as long as the change.
  useEffect(() => {
    const onMove = () => {
      const t = trip.current;
      if (t && !t.back && t.at !== undefined && window.navigation?.currentEntry?.index === t.at - 1) {
        t.back = true;
        setReturning(true);
        window.history.forward();
        return;
      }
      setReturning(false);
      setAsked(null);
    };
    window.addEventListener('popstate', onMove);
    return () => window.removeEventListener('popstate', onMove);
  }, []);

  // Link and Form prevent the default only for a navigation in this tab. A new tab or a download does not.
  const onClick = (e: React.MouseEvent) => {
    const link = e.defaultPrevented && e.target instanceof Element ? e.target.closest<HTMLAnchorElement>('a[href]') : null;
    if (link && !link.closest('[data-no-outline]')) start(link.href);
  };
  const onSubmit = (e: React.FormEvent) => {
    const form = e.target as HTMLFormElement;
    const action = e.defaultPrevented ? form.getAttribute('action') : null;
    if (action?.startsWith('/')) start(`${action}?${new URLSearchParams(new FormData(form) as unknown as Record<string, string>)}`);
  };

  // A page without an outline keeps the menu as it is until that page is ready.
  const path = change?.what === 'page' && outlineOf(change.to) ? change.to.split('?')[0] : pathname;
  const value = useMemo(() => ({ path, change, trip, start }), [path, change, start]);
  return (
    <Context.Provider value={value}>
      <div onClick={onClick} onSubmit={onSubmit} className="flex min-h-screen bg-[var(--bg)] text-[var(--text)] font-sans antialiased">
        {children}
      </div>
    </Context.Provider>
  );
}

/** The place of the page. */
export function PageStage({ children }: { children: React.ReactNode }) {
  const { change, trip } = usePageChange();
  const outline = change?.what === 'page' ? outlineOf(change.to) : null;
  const shown = Boolean(outline);
  const page = useRef<HTMLDivElement>(null);
  const sketch = useRef<HTMLDivElement>(null);
  // Redirects end somewhere else, so only the page that was asked for fades in.
  const to = useRef<string | null>(null);
  useLayoutEffect(() => { if (outline) to.current = change!.to; });

  useLayoutEffect(() => {
    if (!shown) return;
    const t = trip.current;
    if (t && !t.back) {
      window.scrollTo({ top: 0, behavior: 'instant' });
      if (page.current?.contains(t.focus)) sketch.current?.focus({ preventScroll: true });
    }
    return () => {
      const was = trip.current;
      const at = addressOf(window.location.pathname, window.location.search);
      if (was && at === was.from) {
        // Nothing opened, so the old page is back.
        const restore = () => window.scrollTo({ top: was.scroll, behavior: 'instant' });
        restore();
        // After a Back, the browser sets its own scroll place just before the next frame.
        if (was.back) requestAnimationFrame(restore);
        if (page.current?.contains(was.focus)) was.focus?.focus({ preventScroll: true });
        return;
      }
      const el = page.current;
      if (!el || at !== to.current) return;
      el.classList.add('lm-arrive');
      el.addEventListener('animationend', () => el.classList.remove('lm-arrive'), { once: true });
    };
  }, [shown, trip]);

  const [slow, setSlow] = useState(false);
  const target = shown ? change!.to : null;
  useEffect(() => {
    setSlow(false);
    if (!target) return;
    const timer = setTimeout(() => setSlow(true), OUTLINE_SLOW_MS);
    return () => clearTimeout(timer);
  }, [target]);

  const busy = Boolean(change) && !shown;
  return (
    <>
      <p role="status" className="sr-only">{outline ? `Loading${outline.title ? ` ${outline.title}` : ''}${slow ? '. Still loading.' : ''}` : ''}</p>
      {outline ? (
        <div ref={sketch} tabIndex={-1} className="outline-none">
          <PageOutline {...outline}>
            {slow ? (
              <p className="flex flex-wrap items-center gap-3 px-2 text-sm text-[var(--text-muted)]">
                Still loading.
                {/* A plain link: it loads the page in full, past anything that hangs. */}
                <a href={target!} className={ACTION_BUTTON}>Reload</a>
              </p>
            ) : null}
          </PageOutline>
        </div>
      ) : null}
      <div ref={page} hidden={shown} aria-busy={busy || undefined} className={busy ? 'opacity-60' : undefined}>
        {children}
      </div>
    </>
  );
}
