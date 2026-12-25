import 'server-only';
import { buildView } from '../../../../src/http/view.mjs';
import { webStore } from '../../../../src/http/web-store.mjs';
import { requireSpace } from './auth';
import { normalizeEntries } from '../activity-model.mjs';
import { splitDecisions } from '../decisions-model.mjs';
import { recordId } from '../job-detail-model.mjs';
import { BOARD_CHANNEL, buildBoard, buildChannels } from '../knowledge-model.mjs';
import type { ActivityEntry } from './activity';

export interface ChannelRow {
  id: string;
  board: boolean;
  summary: string | null;
  by: string | null;
  at: number;
}

export interface BoardFact {
  claim: string;
  status: 'verified' | 'reported' | 'unknown' | 'stale';
  label: string | null;
  seenAt: number | null;
  source: string | null;
  sourceHref: string | null;
  verifiedBy: string | null;
}

export type TruthBoard =
  | { readable: false; schema: string }
  | {
      readable: true;
      refreshedAt: number | null;
      stale: boolean;
      slot: string | null;
      runner: string | null;
      trail: string | null;
      summary: string | null;
      sections: Array<{ id: string; label: string; facts: BoardFact[] }>;
    };

export interface ChannelDetail {
  id: string;
  isBoard: boolean;
  about: string | null;
  owner: string | null;
  board: TruthBoard | null;
  entries: ActivityEntry[];
  nextCursor: string | null;
}

/** Channels is null when they could not be read, and so are the decision counts. */
export async function getKnowledge(space: string) {
  const viewer = await requireSpace(space, 'read');
  const now = Date.now();
  const read = (what: string): Promise<any> => buildView(viewer.redis, viewer.namespace, what, { limit: 1, person: viewer.person }, now).catch(() => null);
  const [channels, decisions] = await Promise.all([read('channels'), read('decisions')]);
  const split = decisions && splitDecisions(decisions, space);
  return {
    channels: channels ? (buildChannels(channels.channels) as ChannelRow[]) : null,
    decisions: split ? { waiting: split.open.length + split.later.length, answered: split.answered.length } : null,
    now,
  };
}

/** One channel with its log. `before` is the cursor of an older log page. */
export async function getChannel(space: string, rawId: string, before?: string) {
  const viewer = await requireSpace(space, 'read');
  const now = Date.now();
  const none = { channel: null, unavailable: false, now };
  const id = recordId(rawId);
  if (!id) return none;
  const cursor = before && /^\d{1,16}$/.test(before) ? before : undefined;
  try {
    // The store only reads here: the viewer was resolved for 'read'.
    const store = webStore(viewer.redis, viewer.namespace, { ...process.env, LOGMEM_MIRROR_ACMI: '' });
    const [ids, who, state, log]: any[] = await Promise.all([
      store.list('channel'),
      store.getWho('channel', id),
      store.getNow('channel', id),
      buildView(viewer.redis, viewer.namespace, 'log', { where: `channel:${id}`, limit: 100, cursor }, now),
    ]);
    if (!ids.includes(id)) return none;
    const say = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);
    const channel: ChannelDetail = {
      id,
      isBoard: id === BOARD_CHANNEL,
      about: say(who?.description) ?? say(who?.desc),
      owner: say(who?.owner),
      board: id === BOARD_CHANNEL ? (buildBoard(state, now) as TruthBoard | null) : null,
      entries: normalizeEntries(log.entries),
      nextCursor: log.next_cursor ?? null,
    };
    return { channel, unavailable: false, now };
  } catch {
    return { channel: null, unavailable: true, now };
  }
}
