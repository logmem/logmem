import { Suspense } from 'react';
import { PageSkeleton } from '../../../../components/ui';
import { LiveRefresh } from './components/live-refresh';
import { NavRail, type SwitcherSpace } from './components/nav-rail';
import { listMySpaces, requireSpace, validSpaceId } from '../../../../lib/server/auth';
import { readRev } from '../../../../lib/server/live';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export default async function WorkspaceSpaceLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ space: string }>;
}) {
  const { space } = await params;
  // The version is read before the page reads its data, so a write in between triggers a refresh.
  // A failed read gives 0, and the first live check then refreshes the screen.
  const viewerCheck = requireSpace(space, 'read');
  const [viewer, rev, workspaces] = await Promise.all([
    viewerCheck,
    viewerCheck.then((v) => readRev(v).catch(() => 0)),
    listMySpaces(`/space/${space}/today`).catch(() => []),
  ]);
  const spaceName = viewer.space?.name || space;
  const switcherSpaces: SwitcherSpace[] = workspaces.flatMap((w: any) =>
    (w.spaces || [])
      .filter((s: any) => validSpaceId(s.id))
      .map((s: any) => ({
        id: s.id,
        name: s.name,
        workspaceName: w.name,
        role: w.role || (s.permissions?.write ? 'editor' : 'viewer'),
      })),
  );

  return (
    <div className="flex min-h-screen bg-[var(--bg)] text-[var(--text)] font-sans antialiased">
      <NavRail
        space={space}
        spaceName={spaceName}
        spaces={switcherSpaces}
        canCreateSpace={Boolean(viewer.permissions?.canCreateSpace)}
        canImport={Boolean(viewer.permissions?.canImport)}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <main className="mx-auto w-full max-w-[var(--content-max)] flex-1 p-4 pb-20 md:px-9 md:pb-10">
          <LiveRefresh key={space} space={space} rev={rev} />
          {/* One boundary for every page. It shows on the first load of a space. On a tab change
              React keeps the old page until the new one is ready. A loading.tsx would not. */}
          <Suspense fallback={<PageSkeleton rows={6} />}>{children}</Suspense>
        </main>
      </div>
    </div>
  );
}
