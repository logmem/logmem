'use client';

import { usePathname } from 'next/navigation';
import { PageSkeleton } from '../../../../../components/ui';

/** The loading screen has the band of the page that comes, so nothing jumps. */
export function PageFallback() {
  return <PageSkeleton rows={6} tall={/\/today$/.test(usePathname() ?? '')} />;
}
