'use client';

import { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { savedTheme, storedValue, THEME_KEY } from '../../../../../lib/theme.mjs';

type Theme = 'light' | 'dark';
const DARK = '(prefers-color-scheme: dark)';

const current = (): Theme =>
  (document.documentElement.dataset.theme as Theme | undefined) ?? (window.matchMedia(DARK).matches ? 'dark' : 'light');

/** Switches between the two themes. It also follows the other switch on the page, another tab and the system. */
export function ThemeSwitch({ className = '' }: { className?: string }) {
  // Null on the server, which cannot know the theme.
  const [theme, setTheme] = useState<Theme | null>(null);
  useEffect(() => {
    const sync = () => setTheme(current());
    const onStorage = (e: StorageEvent) => {
      if (e.key !== THEME_KEY) return;
      const saved = savedTheme(e.newValue);
      if (saved) document.documentElement.dataset.theme = saved;
      else delete document.documentElement.dataset.theme;
    };
    sync();
    const media = window.matchMedia(DARK);
    const root = new MutationObserver(sync);
    root.observe(document.documentElement, { attributeFilter: ['data-theme'] });
    media.addEventListener('change', sync);
    window.addEventListener('storage', onStorage);
    return () => {
      root.disconnect();
      media.removeEventListener('change', sync);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const next: Theme = theme === 'dark' ? 'light' : 'dark';
  const change = () => {
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem(THEME_KEY, storedValue(next));
    } catch {
      // Storage is off. The theme still changes until the page reloads.
    }
  };
  const Icon = next === 'dark' ? Moon : Sun;
  return (
    <button
      type="button"
      disabled={!theme}
      onClick={change}
      aria-label={`Use the ${next} theme`}
      title={`Use the ${next} theme`}
      className={`inline-flex shrink-0 items-center justify-center rounded-[var(--radius-md)] text-[var(--text-muted)] hover:bg-[var(--surface-sunken)] hover:text-[var(--text)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)] ${className}`}
    >
      <Icon className="h-4 w-4" aria-hidden="true" />
    </button>
  );
}
