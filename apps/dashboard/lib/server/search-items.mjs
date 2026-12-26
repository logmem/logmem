// Reads the names that the quick search can open.
import { getPlans } from '../../../../src/core/plans.mjs';

async function inGroups(ids, n, read) {
  const out = [];
  for (let i = 0; i < ids.length; i += n) out.push(...(await Promise.allSettled(ids.slice(i, i + n).map(read))));
  return out;
}

const text = (v) => (typeof v === 'string' ? v : '');

/** The jobs, agents and plans of a space. `missed` counts the records that could not be read. Reads only. */
export async function readSearchItems(store, space) {
  const [jobIds, agentIds, plans] = await Promise.all([store.list('job'), store.list('agent'), getPlans(store)]);
  const [jobs, agents] = await Promise.all([
    inGroups(jobIds, 25, (id) => store.getWho('job', id)),
    inGroups(agentIds, 25, (id) => store.getNow('agent', id)),
  ]);
  const planIds = new Map(plans.map((p) => [p.id, text(p.title) || p.id]));
  let missed = 0;
  const items = [];
  jobs.forEach((r, i) => {
    if (r.status === 'rejected') missed += 1;
    const who = r.status === 'fulfilled' && r.value ? r.value : {};
    const id = jobIds[i];
    const plan = text(who.plan);
    if (plan && !planIds.has(plan)) planIds.set(plan, plan);
    // A job that could not be read still opens by its id.
    items.push({ kind: 'Job', label: text(who.title) || id, sub: [plan, text(who.track), id].filter(Boolean).join(' › '), href: `/space/${space}/work/${encodeURIComponent(id)}` });
  });
  agents.forEach((r, i) => {
    if (r.status === 'rejected') missed += 1;
    const id = agentIds[i];
    items.push({ kind: 'Agent', label: id, sub: r.status === 'fulfilled' ? text(r.value?.doing) : '', href: `/space/${space}/agents/${encodeURIComponent(id)}` });
  });
  for (const [id, title] of planIds) items.push({ kind: 'Plan', label: title, sub: title === id ? '' : id, href: `/space/${space}/plans/${encodeURIComponent(id)}` });
  return { items, missed };
}
