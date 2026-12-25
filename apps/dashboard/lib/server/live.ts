import 'server-only';
import { revKey } from '../../../../src/core/store.mjs';

/** The version of one space. Every write to the space raises it. Read through the viewer's jailed runner. */
export async function readRev(viewer: { redis: (cmd: string, ...args: any[]) => Promise<any>; namespace: string }): Promise<number> {
  return Number((await viewer.redis('GET', revKey(viewer.namespace))) || 0);
}
