#!/usr/bin/env node
// Rebuild lm:{space}:activity from durable logs after ACTIVITY_CAP raises.
//
//   node scripts/activity-rebuild.mjs --space=madez [--dry]
//
// Needs the same Redis env the rest of LogMem uses. Never prints secrets.

import { createStore } from "../src/core/store.mjs";
import { ACTIVITY_CAP, activityKey, rebuildActivityIndex } from "../src/core/activity.mjs";
import { fromDescriptor, descriptorFromEnv } from "../src/lib/backend.mjs";

const arg = (name, fallback = null) => {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
};
const flag = (name) => process.argv.includes(`--${name}`);

const space = arg("space", "madez");
const dry = flag("dry");
const cap = Number(arg("cap", String(ACTIVITY_CAP)));

const main = async () => {
  if (!Number.isSafeInteger(cap) || cap < 1) throw new Error("cap must be a positive integer");
  const backend = descriptorFromEnv(process.env);
  const { redis } = fromDescriptor(backend);
  if (!redis) throw new Error("Configure a durable Redis backend before rebuild");
  const store = createStore(redis, { space });
  const before = Number(await redis("ZCARD", activityKey(space))) || 0;
  if (dry) {
    console.log(`[activity-rebuild] dry space=${space} cap=${cap} before=${before}`);
    return;
  }
  const out = await rebuildActivityIndex(redis, space, {
    cap,
    list: (ns) => store.list(ns),
    readLog: (ns, id) => store.readLog(ns, id, { reverse: true, limit: Math.min(cap, 5000) }),
  });
  const after = Number(await redis("ZCARD", activityKey(space))) || 0;
  console.log(`[activity-rebuild] space=${space} cap=${cap} before=${before} indexed=${out.indexed} trimmed=${out.trimmed} after=${after}`);
};

main().catch((err) => {
  console.error("[activity-rebuild]", err?.message || err);
  process.exitCode = 1;
});
