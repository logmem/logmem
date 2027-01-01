import { Suspense } from 'react';
import { LiveHold } from '../../../../components/ui/live-list';
import { LiveRefresh } from './components/live-refresh';
import { NewItems } from './components/new-items';
import { PageChange, PageStage } from './components/page-change';
import { PageFallback } from './components/page-fallback';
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
    <LiveHold>
      <PageChange>
        <NavRail
          space={space}
          spaceName={spaceName}
          spaces={switcherSpaces}
          canCreateSpace={Boolean(viewer.permissions?.canCreateSpace)}
          canImport={Boolean(viewer.permissions?.canImport)}
        />
        <div className="flex min-w-0 flex-1 flex-col overflow-x-clip">
          <NewItems />
          <main className="mx-auto w-full max-w-[var(--content-max)] flex-1 p-4 pb-20 md:px-9 md:pb-10">
            <LiveRefresh key={space} space={space} rev={rev} />
            {/* On a click, PageStage hides the old page and shows the outline of the new one. The boundary
                shows the same outline on the first load of a space. A loading.tsx would also replace the
                page on a filter change, and it needs a request before the click. */}
            <PageStage>
              <Suspense fallback={<PageFallback />}>{children}</Suspense>
            </PageStage>
          </main>
        </div>
      </PageChange>
    </LiveHold>
  );
}
