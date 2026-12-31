// Workspace control plane. Never expose this runner to a customer data store.
import { randomBytes, createHash } from 'node:crypto';
import { registerEvalScript } from '../lib/lua-scripts.mjs';
import { planFor } from '../../cloud/tenants/index.mjs';

export class WorkspaceError extends Error {
  constructor(code, status=400) { super(code); this.code=code; this.status=status; }
}
export const failWorkspace = (code, status=400) => { throw new WorkspaceError(code,status); };
export const workspaceKey = id => `lm:workspace:record:${id}`;
export const workspaceVersionKey = id => `lm:workspace:version:${id}`;
export const validUser = id => typeof id==='string' && /^user_[A-Za-z0-9]{10,64}$/.test(id);
export const validWorkspace = id => typeof id==='string' && /^[a-z][a-z0-9-]{2,30}$/.test(id);
const id = () => randomBytes(12).toString('hex');
export const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const userKey = u => `lm:workspace:user:${u}`;
const ownedKey = u => `lm:workspace:owned:${u}`;
export const cleanName = n => {
  if (typeof n!=='string' || /[\x00-\x1f\x7f]/.test(n) || !n.trim() || n.trim().length>80) failWorkspace('invalid_name');
  return n.trim();
};
export function checkUser(u) {
  // Admin console writes commit with the break-glass actor when no Clerk
  // session is live (admin billing plan changes hit this path). Every other
  // id must still be a Clerk user id.
  if (!validUser(u) && u !== "break-glass") failWorkspace("invalid_user");
}
export function requestKey(u, operation, requestId) {
  checkUser(u);
  if(typeof requestId!=='string' || !/^[a-zA-Z0-9_-]{8,128}$/.test(requestId)) failWorkspace('invalid_request_id');
  return `lm:workspace:request:${u}:${operation}:${digest(requestId)}`;
}
// One CAS owns the record, indexes, quota reservation, tenant creation and replay result.
const COMMIT = `
local replay = redis.call('GET', KEYS[4])
if replay then
 local r = cjson.decode(replay)
 if r.digest ~= ARGV[3] then return {'conflict',''} end
 return {'replay', r.result}
end
local old = redis.call('GET', KEYS[1]) or ''
if old ~= ARGV[1] then return {'retry',''} end
local fresh = ARGV[1] == ''
local status = redis.call('HGET', KEYS[5], 'status')
if not fresh and (status ~= 'active' or redis.call('HGET', KEYS[5], 'deleted_at')) then return {'inactive',''} end
if fresh then
 local existing = redis.call('EXISTS', KEYS[5]) == 1
 if existing and (ARGV[8] == '' or redis.call('GET', KEYS[7]) ~= ARGV[8] or status ~= 'active' or redis.call('HGET', KEYS[5], 'deleted_at')) then return {'collision',''} end
 if redis.call('SCARD', KEYS[3]) >= tonumber(ARGV[5]) then return {'quota',''} end
 local w = cjson.decode(ARGV[2])
 if not existing then redis.call('HSET', KEYS[5], 'id', w.tenantId, 'name', w.name, 'plan', 'free', 'status', 'active', 'created_at', tostring(w.createdAt), 'namespace', 't-' .. w.tenantId, 'key_ids', '[]') end
 redis.call('SADD', KEYS[6], w.tenantId)
end
redis.call('SET', KEYS[1], ARGV[2])
redis.call('SET', KEYS[9], tostring(cjson.decode(ARGV[2]).version))
if ARGV[9] ~= '' then redis.call('RPUSH', KEYS[8], ARGV[9]); redis.call('LTRIM', KEYS[8], -tonumber(ARGV[10]), -1) end
local flags = cjson.decode(ARGV[6])
for i, f in ipairs(flags) do
 local k = 9 + (i-1)*2
 if f.member then redis.call('SADD', KEYS[k+1], ARGV[7]) else redis.call('SREM', KEYS[k+1], ARGV[7]) end
 if f.owner then redis.call('SADD', KEYS[k+2], ARGV[7]) else redis.call('SREM', KEYS[k+2], ARGV[7]) end
end
for j=10+(#flags*2),#KEYS do redis.call('DEL',KEYS[j]) end
redis.call('SET', KEYS[4], cjson.encode({digest=ARGV[3],result=ARGV[4]}), 'EX', 604800)
return {'ok', ARGV[4]}
`;
registerEvalScript(COMMIT,(call,keys,a)=>{
  const replay=call('GET',keys[3]);
  if(replay) { const r=JSON.parse(replay); return r.digest===a[2]?['replay',r.result]:['conflict','']; }
  if((call('GET',keys[0])||'')!==a[0]) return ['retry',''];
  if(a[0] && (call('HGET',keys[4],'status')!=='active' || call('HGET',keys[4],'deleted_at'))) return ['inactive',''];
  if(!a[0]) {
    const existing=call('EXISTS',keys[4]);
    if(existing && (!a[7] || call('GET',keys[6])!==a[7] || call('HGET',keys[4],'status')!=='active' || call('HGET',keys[4],'deleted_at'))) return ['collision',''];
    if(call('SCARD',keys[2])>=Number(a[4])) return ['quota',''];
    const w=JSON.parse(a[1]);
    if(!existing) call('HSET',keys[4],'id',w.tenantId,'name',w.name,'plan','free','status','active','created_at',String(w.createdAt),'namespace',`t-${w.tenantId}`,'key_ids','[]');
    call('SADD',keys[5],w.tenantId);
  }
  call('SET',keys[0],a[1]);
  call('SET',keys[8],String(JSON.parse(a[1]).version));
  if(a[8]){call('RPUSH',keys[7],a[8]);call('LTRIM',keys[7],-Number(a[9]),-1);}
  JSON.parse(a[5]).forEach((f,i)=>{
    call(f.member?'SADD':'SREM',keys[9+i*2],a[6]);
    call(f.owner?'SADD':'SREM',keys[10+i*2],a[6]);
  });
  for(const key of keys.slice(9+JSON.parse(a[5]).length*2))call('DEL',key);
  call('SET',keys[3],JSON.stringify({digest:a[2],result:a[3]}),'EX','604800');
  return ['ok',a[3]];
});

export async function readWorkspace(redis, workspaceId) {
  if(!validWorkspace(workspaceId)) failWorkspace('not_found',404);
  const raw=await redis('GET',workspaceKey(workspaceId));
  if(!raw) failWorkspace('not_found',404);
  let w; try {w=JSON.parse(raw);} catch { failWorkspace('not_found',404); }
  if(w.id!==workspaceId || w.status!=='active') failWorkspace('not_found',404);
  const tenant=`acmi:cloud:tenant:${w.tenantId}`, [status,deletedAt]=await Promise.all([redis('HGET',tenant,'status'),redis('HGET',tenant,'deleted_at')]);
  if(status!=='active' || deletedAt) failWorkspace('not_found',404);
  return {w,raw};
}
export function membership(w,u) {
  const m=w.members?.[u];
  if(!m || m.status!=='active') failWorkspace('not_found',404);
  return m;
}
export function planSpaces(w, depsLimits) {
  if (typeof depsLimits?.spaces === 'number') return depsLimits.spaces;
  if (w?.limitOverrides && Object.prototype.hasOwnProperty.call(w.limitOverrides, 'spaces')) {
    const ov = w.limitOverrides.spaces;
    if (ov === null) return Number.MAX_SAFE_INTEGER;
    if (typeof ov === 'number' && Number.isFinite(ov) && ov >= 0) return ov;
  }
  const plan = w?.plan;
  // Deliberate legacy amnesty: workspaces created prior to explicit plan attribute keep 10 spaces.
  if (!plan) return 10;
  try {
    const p = planFor(plan);
    if (p.spaces === null) return Number.MAX_SAFE_INTEGER;
    return typeof p.spaces === 'number' ? p.spaces : 1;
  } catch {
    return 1;
  }
}
export function canManage(w,u) {return ['owner','admin'].includes(membership(w,u).role);}
// Whole-workspace access: every space, including spaces made later. Owners always have it.
// Other members have it only with allSpaces true. An admin record with no allSpaces field
// predates per-space scoping and keeps its old all-spaces access until someone edits it.
export function seesAllSpaces(m) {return m?.role==='owner'||m?.allSpaces===true||(m?.role==='admin'&&m?.allSpaces===undefined);}
export function seesSpace(m,sid) {return seesAllSpaces(m)||Boolean(m?.spaces?.[sid]);}
export function visibleSpaces(w,u) {
 const m=membership(w,u);
 return Object.values(w.spaces).filter(s=>['active','archived'].includes(s.status) && seesSpace(m,s.id));
}
export function summary(w) {const {id,tenantId,name,status,createdAt,version,businessType,plan='free'}=w; return {id,tenantId,name,status,createdAt,version,businessType,plan};}
export async function commitWorkspace({before,after,userId,requestId,operation,fingerprint,result,legacyUser},deps) {
  const event=after.audit.at(-1);
  after={...after,audit:after.audit.slice(-100)};
  const users=[...new Set([...Object.keys(before?.members||{}),...Object.keys(after.members)])];
  const keys=[workspaceKey(after.id),userKey(userId),ownedKey(userId),requestKey(userId,operation,requestId),`acmi:cloud:tenant:${after.tenantId}`,'acmi:cloud:tenants',`lm:account:tenant:${after.tenantId}`,`lm:workspace:audit:${after.id}`,workspaceVersionKey(after.id)];
  const flags=users.map(u=>{keys.push(userKey(u),ownedKey(u)); const m=after.members[u]; return {member:m?.status==='active',owner:m?.status==='active'&&m.role==='owner'};});
  for(const collection of ['connections','invitations'])for(const old of Object.values(before?.[collection]||{}))if(!after[collection]?.[old.id]&&old.hash)keys.push(`lm:workspace:${collection==='connections'?'key':'invite'}:${old.hash}`);
  const response=await deps.redis('EVAL',COMMIT,keys.length,...keys,before?JSON.stringify(before):'',JSON.stringify(after),fingerprint,JSON.stringify(result),String(deps.limits?.ownedWorkspaces??3),JSON.stringify(flags),after.id,legacyUser||'',event?JSON.stringify(event):'',String(deps.limits?.auditEntries??5000));
  const [status,payload]=response;
  if(status==='conflict') failWorkspace('idempotency_conflict',409);
  if(status==='quota') failWorkspace('workspace_limit',429);
  if(status==='inactive') failWorkspace('not_found',404);
  if(status==='retry'||status==='collision') return null;
  return {...JSON.parse(payload),created:status==='ok'};
}
export async function replay(redis,key,fingerprint) {
 const raw=await redis('GET',key); if(!raw) return null;
 const r=JSON.parse(raw); if(r.digest!==fingerprint) failWorkspace('idempotency_conflict',409);
 return {...JSON.parse(r.result),created:false};
}
export async function createWorkspace({userId,name,firstSpaceName,requestId,businessType='',withSample=false,userLabel,plan},deps) {
 checkUser(userId); name=cleanName(name); firstSpaceName=cleanName(firstSpaceName);
 if(!['','solo','development','trades','restaurant','sales'].includes(businessType)||typeof withSample!=='boolean'||(withSample&&!businessType))failWorkspace('invalid_business_type');
 const key=requestKey(userId,'create',requestId), fingerprint=digest({name,firstSpaceName,businessType,withSample,plan:plan||''});
 const prior=await replay(deps.redis,key,fingerprint); if(prior) {const {w}=await readWorkspace(deps.redis,prior.workspace.id);membership(w,userId);return prior;}
 for(let retry=0;retry<12;retry++) {
  const newId=deps.newId||id, workspaceId=`w${newId()}`, spaceId=newId(), now=(deps.now||Date.now)();
  const space={id:spaceId,workspaceId,namespace:`s-${spaceId}`,name:firstSpaceName,sampleTemplate:withSample?businessType:null,status:'active',createdAt:now};
  const w={id:workspaceId,tenantId:workspaceId,name,businessType,...(plan?{plan}:{}),status:'active',createdAt:now,version:1,members:{[userId]:{role:'owner',status:'active',...(typeof userLabel==='string'?{label:userLabel.slice(0,254)}:{}),spaces:{[spaceId]:{role:'editor',canApprove:true}}}},spaces:{[spaceId]:space},audit:[{kind:'workspace-created',by:`human:${userId}`,at:now}]};
  const r=await commitWorkspace({after:w,userId,requestId,operation:'create',fingerprint,result:{workspace:w,space}},deps); if(r) return r;
 }
 failWorkspace('creation_conflict',409);
}
export async function createSpace({userId,workspaceId,name,requestId},deps) {
 checkUser(userId); name=cleanName(name); const fingerprint=digest({workspaceId,name});
 const key=requestKey(userId,'space',requestId);
 for(let retry=0;retry<20;retry++) {
  const {w}=await readWorkspace(deps.redis,workspaceId), m=membership(w,userId);
  if(!['owner','admin','member'].includes(m.role)) failWorkspace('forbidden',403);
  const prior=await replay(deps.redis,key,fingerprint); if(prior)return prior;
  const maxSpaces = planSpaces(w, deps.limits);
  if(Object.values(w.spaces).filter(s=>s.status==='active').length>=maxSpaces) failWorkspace('space_limit',429);
  const spaceId=(deps.newId||id)(), now=(deps.now||Date.now)();
  const space={id:spaceId,workspaceId,namespace:`s-${spaceId}`,name,status:'active',createdAt:now};
  const next=structuredClone(w); next.spaces[spaceId]=space; next.version++;
  next.members[userId].spaces[spaceId]={role:'editor',canApprove:m.role==='owner'};
  next.audit.push({kind:'space-created',spaceId,by:`human:${userId}`,at:now});
  const r=await commitWorkspace({before:w,after:next,userId,requestId,operation:'space',fingerprint,result:{space}},deps); if(r)return r;
 }
 failWorkspace('update_conflict',409);
}
/**
 * Phase 2 bridge: attach an API-created registry space (slug namespace) to a
 * workspace so /app shows the card. The workspace stays the people authority:
 * the creator gets an editor grant, managers see it through visibleSpaces,
 * plain members need a grant like any other space. The record carries
 * backend:'api' so the journeys know this card's data lives on the main
 * backend under lm:{slug}:*, not the customer redis jail. Idempotent: the
 * same slug attached twice returns the existing record. A slug that collides
 * with a workspace-created space id is refused with 409: the attach must
 * never overwrite a record it did not create (codex P1, PR 224).
 */
export async function attachSpace({userId,workspaceId,space,requestId},deps) {
  checkUser(userId);
  if(!validWorkspace(workspaceId))failWorkspace('not_found',404);
  const safeReq=String(requestId||'').replace(/[^a-zA-Z0-9_-]/g,'-');
  const fingerprint=digest({workspaceId,slug:space.slug});
  const key=requestKey(userId,'space-attach',safeReq);
  for(let retry=0;retry<20;retry++) {
    const {w}=await readWorkspace(deps.redis,workspaceId), m=membership(w,userId);
    if(!['owner','admin','member'].includes(m.role)) failWorkspace('forbidden',403);
    const prior=await replay(deps.redis,key,fingerprint); if(prior)return prior;
    const existing=w.spaces?.[space.slug];
    if(existing){
      if(existing.registry===space.slug)return {space:existing,attached:false};
      // P1: a workspace-created space id is a valid 24-hex slug. Overwriting
      // it would swap the record (namespace, backend, name) while every
      // member grant stays in place. Refuse; the route compensates the registry.
      failWorkspace('slug_collision',409);
    }
    const now=(deps.now||Date.now)();
    const rec={id:space.slug,workspaceId,namespace:space.slug,name:space.name||space.slug,status:'active',createdAt:now,registry:space.slug,backend:'api',source:'api'};
    const next=structuredClone(w); next.spaces[space.slug]=rec; next.version++;
    next.members[userId].spaces[space.slug]={role:'editor',canApprove:m.role==='owner'};
    next.audit.push({kind:'space-attached',spaceId:space.slug,by:`human:${userId}`,at:now});
    const r=await commitWorkspace({before:w,after:next,userId,requestId:safeReq,operation:'space-attach',fingerprint,result:{space:rec,attached:true}},deps);
    if(r)return r;
  }
  failWorkspace('update_conflict',409);
}

export async function renameSpace({userId,workspaceId,spaceId,name,requestId},deps) {
 checkUser(userId); name=cleanName(name); const fingerprint=digest({workspaceId,spaceId,name});
 const key=requestKey(userId,'space-rename',requestId);
 for(let retry=0;retry<20;retry++) {
  const {w}=await readWorkspace(deps.redis,workspaceId), m=membership(w,userId);
  if(!['owner','admin'].includes(m.role)) failWorkspace('forbidden',403);
  const prior=await replay(deps.redis,key,fingerprint); if(prior)return prior;
  const s=w.spaces?.[spaceId];
  if(!s||!seesSpace(m,spaceId)) failWorkspace('not_found',404);
  const now=(deps.now||Date.now)();
  const next=structuredClone(w); next.spaces[spaceId].name=name; next.version++;
  next.audit.push({kind:'space-renamed',spaceId,name,by:`human:${userId}`,at:now});
  const r=await commitWorkspace({before:w,after:next,userId,requestId,operation:'space-rename',fingerprint,result:{space:next.spaces[spaceId]}},deps); if(r)return r;
 }
 failWorkspace('update_conflict',409);
}
export async function archiveSpace({userId,workspaceId,spaceId,requestId},deps) {
 checkUser(userId); const fingerprint=digest({workspaceId,spaceId,action:'archive'});
 const key=requestKey(userId,'space-archive',requestId);
 for(let retry=0;retry<20;retry++) {
  const {w}=await readWorkspace(deps.redis,workspaceId), m=membership(w,userId);
  if(!['owner','admin'].includes(m.role)) failWorkspace('forbidden',403);
  const prior=await replay(deps.redis,key,fingerprint); if(prior)return prior;
  const s=w.spaces?.[spaceId];
  if(!s||!seesSpace(m,spaceId)) failWorkspace('not_found',404);
  if(s.status==='archived') return {space:s};
  const now=(deps.now||Date.now)();
  const next=structuredClone(w); next.spaces[spaceId].status='archived'; next.version++;
  next.audit.push({kind:'space-archived',spaceId,by:`human:${userId}`,at:now});
  const r=await commitWorkspace({before:w,after:next,userId,requestId,operation:'space-archive',fingerprint,result:{space:next.spaces[spaceId]}},deps); if(r)return r;
 }
 failWorkspace('update_conflict',409);
}
export async function unarchiveSpace({userId,workspaceId,spaceId,requestId},deps) {
 checkUser(userId); const fingerprint=digest({workspaceId,spaceId,action:'unarchive'});
 const key=requestKey(userId,'space-unarchive',requestId);
 for(let retry=0;retry<20;retry++) {
  const {w}=await readWorkspace(deps.redis,workspaceId), m=membership(w,userId);
  if(!['owner','admin'].includes(m.role)) failWorkspace('forbidden',403);
  const prior=await replay(deps.redis,key,fingerprint); if(prior)return prior;
  const s=w.spaces?.[spaceId];
  if(!s||!seesSpace(m,spaceId)) failWorkspace('not_found',404);
  if(s.status==='active') return {space:s};
  const maxSpaces = planSpaces(w, deps.limits);
  if(Object.values(w.spaces).filter(sp=>sp.status==='active').length>=maxSpaces) failWorkspace('space_limit',429);
  const now=(deps.now||Date.now)();
  const next=structuredClone(w); next.spaces[spaceId].status='active'; next.version++;
  next.audit.push({kind:'space-unarchived',spaceId,by:`human:${userId}`,at:now});
  const r=await commitWorkspace({before:w,after:next,userId,requestId,operation:'space-unarchive',fingerprint,result:{space:next.spaces[spaceId]}},deps); if(r)return r;
 }
 failWorkspace('update_conflict',409);
}
/** The signed-in person leaves a workspace. The last active owner cannot
 *  leave (transfer the owner role first), an idempotent replay returns the
 *  first result, and the audit keeps the departure with the role they held. */
export async function leaveWorkspace({userId,workspaceId,requestId},deps) {
 checkUser(userId); const fingerprint=digest({userId,workspaceId,action:'leave'});
 const key=requestKey(userId,'leave',requestId);
 const prior=await replay(deps.redis,key,fingerprint); if(prior)return prior;
 for(let retry=0;retry<20;retry++) {
  const {w}=await readWorkspace(deps.redis,workspaceId), m=membership(w,userId);
  if(m.status!=='active') failWorkspace('not_found',404);
  if(m.role==='owner'&&Object.values(w.members).filter(x=>x.status==='active'&&x.role==='owner').length<=1) failWorkspace('last_owner',409);
  const now=(deps.now||Date.now)();
  const next=structuredClone(w); delete next.members[userId]; next.version++;
  next.audit.push({kind:'member-left',userId,role:m.role,by:`human:${userId}`,at:now});
  const r=await commitWorkspace({before:w,after:next,userId,requestId,operation:'leave',fingerprint,result:{ok:true,left:true,workspaceId}},deps); if(r)return r;
 }
 failWorkspace('update_conflict',409);
}
/**
 * Every workspace of one person with the spaces they may see, from one read of each record.
 * `read` gives the record, so a caller can use the same one for its access check.
 */
export async function listWorkspacesWithSpaces({userId},{redis,read=(id)=>readWorkspace(redis,id)}) {
 checkUser(userId);
 const rows=await Promise.all((await redis('SMEMBERS',userKey(userId))||[]).map(async workspaceId=>{
  try {
   const {w}=await read(workspaceId), {role}=membership(w,userId);
   return {...summary(w),role,spaces:visibleSpaces(w,userId).map(s=>({...s,permissions:accessPolicy(w,userId,s.id,'read').permissions}))};
  } catch(e) {if(!(e instanceof WorkspaceError))throw e; return null;}
 }));
 return rows.filter(Boolean);
}
export async function listWorkspaces({userId},deps) {
 checkUser(userId); const out=[];
 for(const workspaceId of await deps.redis('SMEMBERS',userKey(userId))||[]) {
  try {const {w}=await readWorkspace(deps.redis,workspaceId); membership(w,userId); out.push({...summary(w),role:w.members[userId].role});} catch(e) {if(!(e instanceof WorkspaceError))throw e;}
 }
 return out;
}
export async function listSpaces({userId,workspaceId},deps) {
 checkUser(userId); const {w}=await readWorkspace(deps.redis,workspaceId); return visibleSpaces(w,userId).map(s=>({...s,permissions:accessPolicy(w,userId,s.id,'read').permissions}));
}

export function accessPolicy(w,userId,spaceId,action) {
 const m=membership(w,userId), manager=['owner','admin'].includes(m.role), isOwner=m.role==='owner';
 const s=w.spaces?.[spaceId];
 if(!s || !seesSpace(m,spaceId)) failWorkspace('not_found',404);
 if(s.status==='archived') {
  if(action!=='read') failWorkspace('space_archived',403);
  return {workspace:summary(w),space:s,membership:m,person:`human:${userId}`,permissions:{read:true,write:false,approve:false,manage:manager,exportSpace:false,importSpace:false,shareSnapshot:false,transferSpace:false},version:w.version};
 }
 if(s.status!=='active') failWorkspace('not_found',404);
 const g=m.spaces?.[spaceId], editor=m.role!=='viewer'&&(manager||g?.role==='editor'||(!g&&seesAllSpaces(m)));
 const allowed={
  read:true,
  write:editor,
  approve:m.role!=='viewer'&&g?.canApprove===true,
  'manage-members':manager,
  'manage-connections':manager,
  // Anyone who can see this active space may connect. Viewers and view-only grants
  // connect read-only (permissions.write is false). Minting keys and revoking
  // other people's connections stays with managers.
  'connect-agent':true,
  'create-space':m.role!=='viewer'&&m.role!=='contributor',
  'export-space':manager,
  'import-space':manager,
  'share-snapshot':manager,
  'transfer-space':isOwner
 };
 if(!allowed[action]) failWorkspace('forbidden',403);
 return {workspace:summary(w),space:s,membership:m,person:`human:${userId}`,permissions:{read:true,write:editor,approve:allowed.approve,manage:manager,exportSpace:manager,importSpace:manager,shareSnapshot:manager,transferSpace:isOwner},version:w.version};
}
export async function recordWorkspaceAudit(redis, workspaceId, event, maxEntries = 5000) {
 if (!validWorkspace(workspaceId)) return;
 const key = `lm:workspace:audit:${workspaceId}`;
 const entry = { ...event, at: event?.at || Date.now() };
 await redis('RPUSH', key, JSON.stringify(entry));
 await redis('LTRIM', key, String(-Math.abs(maxEntries)), '-1');
}
/**
 * @param {any} redis
 * @param {string} workspaceId
 * @param {{ kinds?: string[] | null, spaceId?: string | null, limit?: number }} [opts]
 */
export async function listWorkspaceAudit(redis, workspaceId, { kinds, spaceId, limit = 25 } = {}) {
 if (!validWorkspace(workspaceId)) return [];
 const raw = await redis('LRANGE', `lm:workspace:audit:${workspaceId}`, String(-Math.max(limit * 4, 100)), '-1');
 if (!Array.isArray(raw)) return [];
 const kindSet = Array.isArray(kinds) ? new Set(kinds) : null;
 const out = [];
 for (let i = raw.length - 1; i >= 0 && out.length < limit; i--) {
  try {
   const row = JSON.parse(raw[i]);
   if (kindSet && !kindSet.has(row.kind)) continue;
   if (spaceId && row.spaceId && row.spaceId !== spaceId) continue;
   out.push(row);
  } catch { /* ignore malformed row */ }
 }
 return out;
}
export async function authorizeSpace({userId,workspaceId,spaceId,action},deps) {
 checkUser(userId); const {w}=await (deps.read||(id=>readWorkspace(deps.redis,id)))(workspaceId); return accessPolicy(w,userId,spaceId,action);
}
export async function setMembership({actorId,workspaceId,userId,role,spaces={},allSpaces,requestId},deps) {
 checkUser(actorId);checkUser(userId);
 if(!['owner','admin','member','viewer','contributor'].includes(role))failWorkspace('invalid_role');
 if(allSpaces!==undefined&&typeof allSpaces!=='boolean')failWorkspace('invalid_spaces');
 const fingerprint=digest({workspaceId,userId,role,spaces,allSpaces});
 for(let i=0;i<20;i++) {
  const {w}=await readWorkspace(deps.redis,workspaceId), actor=membership(w,actorId), old=w.members[userId];
  if(!['owner','admin'].includes(actor.role))failWorkspace('forbidden',403);
  if(actor.role!=='owner'&&(role==='owner'||old?.role==='owner'))failWorkspace('forbidden',403);
  if(!spaces||typeof spaces!=='object'||Array.isArray(spaces))failWorkspace('invalid_spaces');
  // A scoped admin cannot change whole-workspace access or touch spaces they cannot see.
  if(!seesAllSpaces(actor)){
   if(allSpaces!==undefined&&allSpaces!==seesAllSpaces(old))failWorkspace('forbidden',403);
   if(seesAllSpaces(old)&&role!==old.role)failWorkspace('forbidden',403);
   if(Object.keys(spaces).some(sid=>!seesSpace(actor,sid)))failWorkspace('forbidden',403);
  }
  // Validate submitted grants before merging preserved hidden grants (which may include archived spaces).
  for(const [sid,g] of Object.entries(spaces)) {
   if(!w.spaces[sid]||w.spaces[sid].status!=='active'||!g||!['editor','viewer'].includes(g.role)||typeof g.canApprove!=='boolean'||(role==='viewer'&&(g.role!=='viewer'||g.canApprove)))failWorkspace('invalid_spaces');
   if(actor.role!=='owner'&&g.canApprove!==Boolean(old?.spaces?.[sid]?.canApprove))failWorkspace('forbidden',403);
  }
  const hidden=Object.fromEntries(Object.entries(old?.spaces||{}).filter(([sid])=>!seesSpace(actor,sid)));
  if(role==='viewer'&&Object.values(hidden).some(g=>g.role!=='viewer'||g.canApprove))failWorkspace('forbidden',403);
  // Grants on spaces the actor cannot see are kept, so an edit never revokes them by accident.
  const mergedSpaces={...hidden,...spaces};
  if(actor.role!=='owner'&&Object.entries(old?.spaces||{}).some(([sid,g])=>g.canApprove&&!mergedSpaces[sid]?.canApprove))failWorkspace('forbidden',403);
  if(old?.role==='owner'&&role!=='owner'&&Object.values(w.members).filter(m=>m.status==='active'&&m.role==='owner').length===1)failWorkspace('last_owner',409);
  if(!old&&Object.keys(w.members).length>=100)failWorkspace('member_limit',429);
  // allSpaces left out keeps the old value. That keeps a legacy admin's access unchanged.
  // A new or promoted admin starts scoped: only a legacy admin record keeps the old default.
  const all=allSpaces!==undefined?allSpaces:old?.role==='admin'?old.allSpaces:(role==='admin'?false:old?.allSpaces);
  const next=structuredClone(w);next.version++; next.members[userId]={role,spaces:mergedSpaces,status:'active',...(all!==undefined?{allSpaces:all}:{}),...(old?.label?{label:old.label}:{})};
  next.audit.push({kind:'membership-changed',userId,role,by:`human:${actorId}`,at:(deps.now||Date.now)()});
  const r=await commitWorkspace({before:w,after:next,userId:actorId,requestId,operation:'membership',fingerprint,result:{ok:true}},deps);if(r)return r;
 }
 failWorkspace('update_conflict',409);
}
export async function removeMembership({actorId,workspaceId,userId,requestId},deps) {
 checkUser(actorId);checkUser(userId); const fingerprint=digest({workspaceId,userId});
 for(let i=0;i<20;i++) {
  const {w}=await readWorkspace(deps.redis,workspaceId),actor=membership(w,actorId),old=w.members[userId];
  if(!old||old.status!=='active')failWorkspace('not_found',404);
  if(!['owner','admin'].includes(actor.role)||(old.role==='owner'&&actor.role!=='owner'))failWorkspace('forbidden',403);
  if(!seesAllSpaces(actor)&&(seesAllSpaces(old)||Object.keys(old.spaces||{}).some(sid=>!seesSpace(actor,sid))))failWorkspace('forbidden',403);
  if(old.role==='owner'&&Object.values(w.members).filter(m=>m.status==='active'&&m.role==='owner').length===1)failWorkspace('last_owner',409);
  const next=structuredClone(w);next.version++;next.members[userId].status='revoked';
  next.audit.push({kind:'membership-removed',userId,by:`human:${actorId}`,at:(deps.now||Date.now)()});
  const r=await commitWorkspace({before:w,after:next,userId:actorId,requestId,operation:'remove',fingerprint,result:{ok:true}},deps);if(r)return r;
 }
 failWorkspace('update_conflict',409);
}
export async function ensureLegacyWorkspace({userId,tenantId},deps) {
 checkUser(userId);
 if(!validWorkspace(tenantId)||await deps.redis('GET',`lm:account:tenant:${tenantId}`)!==userId)failWorkspace('not_found',404);
 const tenantStatus=await deps.redis('HGET',`acmi:cloud:tenant:${tenantId}`,'status');
 if(tenantStatus!=='active')failWorkspace('not_found',404);
 const existing=await deps.redis('GET',workspaceKey(tenantId));
 if(existing){const {w}=await readWorkspace(deps.redis,tenantId);membership(w,userId);return {workspace:summary(w),space:w.spaces[w.legacySpaceId],created:false};}
 const spaceId='legacy',now=(deps.now||Date.now)(),space={id:spaceId,workspaceId:tenantId,namespace:`t-${tenantId}`,name:'Personal',status:'active',createdAt:now};
 const w={id:tenantId,tenantId,name:'Personal',status:'active',createdAt:now,version:1,legacySpaceId:spaceId,members:{[userId]:{role:'owner',status:'active',spaces:{[spaceId]:{role:'editor',canApprove:true}}}},spaces:{[spaceId]:space},audit:[{kind:'legacy-workspace-mapped',by:`human:${userId}`,at:now}]};
 const result=await commitWorkspace({after:w,userId,requestId:'legacy-migration',operation:'migration',fingerprint:digest({tenantId,userId}),result:{workspace:summary(w),space},legacyUser:userId},deps);
 if(!result)return ensureLegacyWorkspace({userId,tenantId},deps);return result;
}
