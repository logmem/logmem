'use client';

import { usePathname } from 'next/navigation';
import { PageOutline } from '../../../../../components/ui';
import { outlineOf } from '../../../../../lib/page-outline.mjs';

/** The first load of a space shows the same outline as a click. */
export function PageFallback() {
  return <PageOutline {...(outlineOf(usePathname() ?? '') ?? { kind: 'form', title: '' })} />;
}
