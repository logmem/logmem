'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { inject, pageview, type BeforeSendEvent } from '@vercel/analytics';
import { cleanEvent, pagePattern } from '../lib/analytics-path.mjs';

/**
 * Counts page views without private text. The script sends an address and a route, and beforeSend
 * cleans only the address. So the script does not track by itself, and it gets clean values only.
 */
export function PageAnalytics() {
  const pathname = usePathname();
  useEffect(() => {
    inject(
      {
        framework: 'next',
        disableAutoTrack: true,
        basePath: process.env.NEXT_PUBLIC_VERCEL_OBSERVABILITY_BASEPATH,
        beforeSend: (event) => cleanEvent(event) as BeforeSendEvent | null,
      },
      process.env.NEXT_PUBLIC_VERCEL_OBSERVABILITY_CLIENT_CONFIG,
    );
  }, []);
  // The real address starts a new count. Only its pattern leaves the page.
  useEffect(() => {
    const pattern = pagePattern(pathname);
    pageview({ route: pattern, path: pattern });
  }, [pathname]);
  return null;
}
