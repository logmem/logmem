import 'server-only';
import { buildView } from '../../../../src/http/view.mjs';
import { requireSpace } from './auth';
import { customerRedis } from '../../../../src/http/jail.mjs';
import { listSpaceApps, listSpaceKeys, seesAllApps } from '../../../../src/http/space-access.mjs';
import { buildAccessFlags, buildAppRows, buildConnectSnippets, buildKeyRows } from '../access-model.mjs';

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

export interface AgentKey {
  id: string;
  agent: string;
  label: string;
  createdAt: number | null;
  /** no-access: the person who made the key no longer manages this space, so the key is refused. */
  state: 'active' | 'no-access';
}

export interface AccessData {
  /** null: the keys could not be read. Empty when this person may not see them. */
  keys: AgentKey[] | null;
  /** manage: may make and revoke keys. Any other value says why not. */
  keyAccess: 'manage' | 'member' | 'fleet' | 'archived';
  canDisconnect: boolean;
  /** Not awaited: the keys must not wait for the sign-in storage. null: it could not be read. */
  apps: Promise<ConnectedApp[] | null>;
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
  const keyAccess = viewer.isFleetAdmin ? 'fleet' : !viewer.permissions.canManageConnections ? 'member' : viewer.space.status === 'archived' ? 'archived' : 'manage';
  const apps = listSpaceApps(viewer).then((list: any[]) => buildAppRows(list) as ConnectedApp[]).catch(() => null);
  const [view, keys] = await Promise.all([
    buildView(viewer.redis, viewer.namespace, 'settings', {}, now).catch(() => null),
    keyAccess === 'manage'
      ? (async () => buildKeyRows(await listSpaceKeys(viewer, { redis: customerRedis(process.env) })) as AgentKey[])().catch(() => null)
      : [],
  ]);
  return {
    flags: view ? (buildAccessFlags(view, space) as AccessFlag[]) : [],
    snippets,
    unavailable: !view,
    apps,
    keys,
    keyAccess,
    canDisconnect: !viewer.isFleetAdmin && viewer.space.status !== 'archived',
    ownAppsOnly: !seesAllApps(viewer),
    now,
  };
}
