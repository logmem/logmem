import 'server-only';
import { buildView } from '../../../../src/http/view.mjs';
import { requireSpace } from './auth';
import { listSpaceApps, seesAllApps } from '../../../../src/http/space-access.mjs';
import { buildAccessFlags, buildAppRows, buildConnectSnippets } from '../access-model.mjs';

export interface AccessFlag {
  id: string;
  label: string;
  hint: string;
  envVar: string;
  value: string;
  tone: 'ok' | 'warn' | 'danger' | 'neutral';
}

export interface ConnectSnippet {
  id: string;
  label: string;
  command: string;
  note: string;
}

export interface ConnectedApp {
  id: string;
  name: string;
  icon: string | null;
  /** ended: no token works any more. no-access: the person who connected it lost access. */
  state: 'connected' | 'ended' | 'no-access';
  agent: string;
  connectedAt: number | null;
  usedAt: number | null;
}

export interface AccessData {
  /** null: the sign-in storage could not be read. */
  apps: ConnectedApp[] | null;
  ownAppsOnly: boolean;
  now: number;
  flags: AccessFlag[];
  snippets: ConnectSnippet[];
  unavailable: boolean;
}

export async function getAccessData(space: string): Promise<AccessData> {
  const viewer = await requireSpace(space, 'read');
  const now = Date.now();
  const snippets = buildConnectSnippets(space) as ConnectSnippet[];
  const [view, apps] = await Promise.all([
    buildView(viewer.redis, viewer.namespace, 'settings', {}, now).catch(() => null),
    listSpaceApps(viewer).then((list: any[]) => buildAppRows(list) as ConnectedApp[]).catch(() => null),
  ]);
  return {
    flags: view ? (buildAccessFlags(view, space) as AccessFlag[]) : [],
    snippets,
    unavailable: !view,
    apps,
    ownAppsOnly: !seesAllApps(viewer),
    now,
  };
}
