// workspace-start.mjs — how a person gets a first workspace. Both dashboards use these functions.
import { BUSINESS_DEMOS, seedBusinessDemos } from "../../scripts/seed-business-demos.mjs";
import { isInvited } from "./invites.mjs";
import { createWorkspace, ensureLegacyWorkspace, workspaceKey, WorkspaceError } from "./workspaces.mjs";

/** Create a workspace with its first space. The email must be invited, unless sign-up is open. */
export async function startWorkspace({ userId, email }, b, { redis, env = process.env, limits }) {
  if (!(await isInvited(email, { redis, env }))) throw new WorkspaceError("signup_closed", 403);
  return createWorkspace(
    { userId, name: b.name, firstSpaceName: b.firstSpaceName, requestId: b.requestId, businessType: b.businessType || "", withSample: b.withSample === true, userLabel: email, plan: "free" },
    { redis, limits },
  );
}

/** Write the labeled sample a person asked for, once. `redis` is the runner of that space. */
export async function seedSample(space, redis) {
  const marker = `lm:${space.namespace}:sample:state`;
  const prior = await redis("GET", marker);
  if (prior) {
    const saved = JSON.parse(prior);
    return { sampleStatus: saved.status, sampleJobs: saved.jobs || [] };
  }
  if (!(await redis("SET", marker, JSON.stringify({ status: "running" }), "NX"))) return { sampleStatus: "running" };
  try {
    const template = BUSINESS_DEMOS.find((d) => d.id === "demo-" + space.sampleTemplate);
    const [seeded] = await seedBusinessDemos(redis, { demos: [{ ...template, id: space.namespace }] });
    await redis("SET", marker, JSON.stringify({ status: "complete", jobs: seeded.jobs }));
    return { sampleStatus: "complete", sampleJobs: seeded.jobs };
  } catch {
    await redis("SET", marker, JSON.stringify({ status: "interrupted" }));
    return { sampleStatus: "interrupted" };
  }
}

const accountTenant = (userId, redis) => redis("GET", `lm:account:clerk:${userId}`);

/**
 * True when this person has a personal space from the one-click connect that has no workspace yet.
 * The vanilla dashboard opens it at sign-in. Read only.
 */
export async function hasUnopenedSpace(userId, { redis }) {
  const tenantId = await accountTenant(userId, redis);
  if (!tenantId) return false;
  // The same conditions as ensureLegacyWorkspace, so a space that cannot open is not offered.
  const [owner, status, deletedAt, opened] = await Promise.all([
    redis("GET", `lm:account:tenant:${tenantId}`),
    redis("HGET", `acmi:cloud:tenant:${tenantId}`, "status"),
    redis("HGET", `acmi:cloud:tenant:${tenantId}`, "deleted_at"),
    redis("EXISTS", workspaceKey(tenantId)),
  ]);
  return owner === userId && status === "active" && !deletedAt && Number(opened) === 0;
}

/** Open that personal space as a workspace. The data stays where it is. */
export async function openPersonalSpace(userId, { redis }) {
  const tenantId = await accountTenant(userId, redis);
  if (!tenantId) throw new WorkspaceError("not_found", 404);
  return ensureLegacyWorkspace({ userId, tenantId }, { redis });
}
