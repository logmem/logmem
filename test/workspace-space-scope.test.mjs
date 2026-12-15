// Per-space invite scoping (job invite-per-space-sharing-20261130).
// A workspace invite must grant only the spaces chosen, unless the inviter picks "entire workspace".
// An owner or admin can later uncheck a space, and that revokes access at once, keys included.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createMemoryRedis} from '../src/lib/memory-redis.mjs';
import {createWorkspace,createSpace,listSpaces,authorizeSpace,setMembership,removeMembership,renameSpace,archiveSpace,workspaceKey,seesAllSpaces} from '../src/http/workspaces.mjs';
import {createInvitation,acceptInvitation,revokeInvitation,inspectInvitation} from '../src/http/workspace-invites.mjs';
import {createWorkspaceAgentKey,lookupWorkspaceAgentKey} from '../src/http/workspace-agent-keys.mjs';

const owner='user_owner00000001',guest='user_guest00000001',third='user_third00000001';
const ed={role:'editor',canApprove:false};
async function setup() {
 const deps={redis:createMemoryRedis()};
 const {workspace:w,space:a}=await createWorkspace({userId:owner,name:'Business',firstSpaceName:'HomeGauge',requestId:'create-001'},deps);
 const {space:b}=await createSpace({userId:owner,workspaceId:w.id,name:'Private ops',requestId:'space-0002'},deps);
 return {deps,w,a,b};
}
async function invite(deps,w,{actorId=owner,role,spaces,allSpaces,email='guest@example.com',userId=guest,requestId='invite-001'}) {
 const inv=await createInvitation({actorId,workspaceId:w.id,email,role,spaces,...(allSpaces===undefined?{}:{allSpaces}),requestId},deps);
 await acceptInvitation({userId,verifiedEmail:email,token:inv.token},deps);
 return inv;
}
const ids=async(deps,w,userId)=>(await listSpaces({userId,workspaceId:w.id},deps)).map(s=>s.id).sort();

test('an admin invited to selected spaces sees only those spaces', async () => {
 const {deps,w,a,b}=await setup();
 await invite(deps,w,{role:'admin',spaces:{[a.id]:ed}});
 assert.deepEqual(await ids(deps,w,guest),[a.id]);
 await assert.rejects(authorizeSpace({userId:guest,workspaceId:w.id,spaceId:b.id,action:'read'},deps),{status:404});
 await assert.rejects(renameSpace({userId:guest,workspaceId:w.id,spaceId:b.id,name:'Mine',requestId:'rename-001'},deps),{status:404});
 // Still a manager of the space it holds.
 await authorizeSpace({userId:guest,workspaceId:w.id,spaceId:a.id,action:'manage-members'},deps);
});

test('an entire-workspace invite covers every space, including spaces made later', async () => {
 const {deps,w,a,b}=await setup();
 const inv=await createInvitation({actorId:owner,workspaceId:w.id,email:'guest@example.com',role:'member',spaces:{[a.id]:ed},allSpaces:true,requestId:'invite-001'},deps);
 assert.equal((await inspectInvitation({verifiedEmail:'guest@example.com',token:inv.token},deps)).allSpaces,true);
 await acceptInvitation({userId:guest,verifiedEmail:'guest@example.com',token:inv.token},deps);
 const {space:c}=await createSpace({userId:owner,workspaceId:w.id,name:'Later',requestId:'space-0003'},deps);
 assert.deepEqual(await ids(deps,w,guest),[a.id,b.id,c.id].sort());
 await authorizeSpace({userId:guest,workspaceId:w.id,spaceId:c.id,action:'write'},deps);
 await assert.rejects(authorizeSpace({userId:guest,workspaceId:w.id,spaceId:c.id,action:'approve'},deps),{status:403});
});

test('a legacy admin keeps all spaces until an owner unchecks one, then loses it and its keys at once', async () => {
 const {deps,w,a,b}=await setup();
 await invite(deps,w,{role:'admin',spaces:{[a.id]:ed}});
 // Simulate a member record written before per-space scoping: admin with no allSpaces field.
 const rec=JSON.parse(await deps.redis('GET',workspaceKey(w.id)));delete rec.members[guest].allSpaces;
 await deps.redis('SET',workspaceKey(w.id),JSON.stringify(rec));
 assert.equal(seesAllSpaces(rec.members[guest]),true);
 assert.deepEqual(await ids(deps,w,guest),[a.id,b.id].sort());
 const key=await createWorkspaceAgentKey({userId:guest,workspaceId:w.id,spaceId:b.id,agent:'codex',requestId:'agent-key-001'},deps);
 assert.ok(await lookupWorkspaceAgentKey(key.key,deps));
 await setMembership({actorId:owner,workspaceId:w.id,userId:guest,role:'admin',spaces:{[a.id]:ed},allSpaces:false,requestId:'revoke-001'},deps);
 assert.deepEqual(await ids(deps,w,guest),[a.id]);
 await assert.rejects(authorizeSpace({userId:guest,workspaceId:w.id,spaceId:b.id,action:'read'},deps),{status:404});
 assert.equal(await lookupWorkspaceAgentKey(key.key,deps),null);
});

test('an edit that leaves out allSpaces keeps a legacy admin unchanged, but promotion to admin starts scoped', async () => {
 const {deps,w,a,b}=await setup();
 await invite(deps,w,{role:'member',spaces:{[a.id]:ed}});
 await setMembership({actorId:owner,workspaceId:w.id,userId:guest,role:'admin',spaces:{[a.id]:ed},requestId:'promote-01'},deps);
 assert.deepEqual(await ids(deps,w,guest),[a.id]);
 const rec=JSON.parse(await deps.redis('GET',workspaceKey(w.id)));delete rec.members[guest].allSpaces;
 await deps.redis('SET',workspaceKey(w.id),JSON.stringify(rec));
 await setMembership({actorId:owner,workspaceId:w.id,userId:guest,role:'admin',spaces:{[a.id]:ed},requestId:'relabel-01'},deps);
 assert.deepEqual(await ids(deps,w,guest),[a.id,b.id].sort());
});

test('a scoped admin cannot grant whole-workspace access or a space it cannot see, and keeps hidden grants on edit', async () => {
 const {deps,w,a,b}=await setup();
 await invite(deps,w,{role:'admin',spaces:{[a.id]:ed}});
 await assert.rejects(createInvitation({actorId:guest,workspaceId:w.id,email:'x@example.com',role:'member',spaces:{[a.id]:ed},allSpaces:true,requestId:'invite-002'},deps),{status:403});
 await assert.rejects(createInvitation({actorId:guest,workspaceId:w.id,email:'x@example.com',role:'member',spaces:{[b.id]:ed},requestId:'invite-003'},deps),{status:403});
 await setMembership({actorId:owner,workspaceId:w.id,userId:third,role:'member',spaces:{[a.id]:ed,[b.id]:ed},requestId:'third-0001'},deps);
 await assert.rejects(setMembership({actorId:guest,workspaceId:w.id,userId:third,role:'member',spaces:{[a.id]:ed},allSpaces:true,requestId:'third-0002'},deps),{status:403});
 // The scoped admin removes space A only. Space B, which it cannot see, stays granted.
 await setMembership({actorId:guest,workspaceId:w.id,userId:third,role:'member',spaces:{},requestId:'third-0003'},deps);
 assert.deepEqual(await ids(deps,w,third),[b.id]);
});

test('a pending invitation made before scoping is accepted as selected spaces only', async () => {
 const {deps,w,a,b}=await setup();
 const inv=await createInvitation({actorId:owner,workspaceId:w.id,email:'guest@example.com',role:'admin',spaces:{[a.id]:ed},requestId:'invite-001'},deps);
 const rec=JSON.parse(await deps.redis('GET',workspaceKey(w.id)));delete rec.invitations[inv.id].allSpaces;
 await deps.redis('SET',workspaceKey(w.id),JSON.stringify(rec));
 await acceptInvitation({userId:guest,verifiedEmail:'guest@example.com',token:inv.token},deps);
 assert.deepEqual(await ids(deps,w,guest),[a.id]);
 assert.notEqual(b.id,a.id);
});

test('allSpaces must be a boolean', async () => {
 const {deps,w,a}=await setup();
 await assert.rejects(createInvitation({actorId:owner,workspaceId:w.id,email:'g@example.com',role:'member',spaces:{[a.id]:ed},allSpaces:'yes',requestId:'invite-009'},deps),{status:400});
 await assert.rejects(setMembership({actorId:owner,workspaceId:w.id,userId:guest,role:'member',spaces:{[a.id]:ed},allSpaces:1,requestId:'set-000009'},deps),{status:400});
});

test('a scoped admin cannot strip allSpaces or change role on a whole-workspace member or legacy admin', async () => {
 const {deps,w,a,b}=await setup();
 await invite(deps,w,{role:'admin',spaces:{[a.id]:ed}});
 await setMembership({actorId:owner,workspaceId:w.id,userId:third,role:'member',spaces:{[a.id]:ed},allSpaces:true,requestId:'third-0001'},deps);
 await assert.rejects(setMembership({actorId:guest,workspaceId:w.id,userId:third,role:'member',spaces:{[a.id]:ed},allSpaces:false,requestId:'third-0002'},deps),{status:403});
 await assert.rejects(setMembership({actorId:guest,workspaceId:w.id,userId:third,role:'viewer',spaces:{[a.id]:{role:'viewer',canApprove:false}},requestId:'third-0003'},deps),{status:403});
 await setMembership({actorId:guest,workspaceId:w.id,userId:third,role:'member',spaces:{[a.id]:ed},requestId:'third-0004'},deps);
 await setMembership({actorId:guest,workspaceId:w.id,userId:third,role:'member',spaces:{[a.id]:ed},allSpaces:true,requestId:'third-0005'},deps);
 assert.deepEqual(await ids(deps,w,third),[a.id,b.id].sort());
 // Legacy admin (no allSpaces field) is also protected from strip or demotion by a scoped admin.
 const fourth='user_fourth0000001';
 await invite(deps,w,{role:'admin',spaces:{[a.id]:ed},email:'fourth@example.com',userId:fourth,requestId:'invite-004'});
 const rec=JSON.parse(await deps.redis('GET',workspaceKey(w.id)));delete rec.members[fourth].allSpaces;
 await deps.redis('SET',workspaceKey(w.id),JSON.stringify(rec));
 await assert.rejects(setMembership({actorId:guest,workspaceId:w.id,userId:fourth,role:'admin',spaces:{[a.id]:ed},allSpaces:false,requestId:'fourth-001'},deps),{status:403});
 await assert.rejects(setMembership({actorId:guest,workspaceId:w.id,userId:fourth,role:'member',spaces:{[a.id]:ed},requestId:'fourth-002'},deps),{status:403});
 await setMembership({actorId:guest,workspaceId:w.id,userId:fourth,role:'admin',spaces:{[a.id]:ed},requestId:'fourth-003'},deps);
 assert.equal(seesAllSpaces(JSON.parse(await deps.redis('GET',workspaceKey(w.id))).members[fourth]),true);
});

test('a scoped admin cannot remove members or revoke invitations that cover hidden spaces', async () => {
 const {deps,w,a,b}=await setup();
 await invite(deps,w,{role:'admin',spaces:{[a.id]:ed}});
 await setMembership({actorId:owner,workspaceId:w.id,userId:third,role:'member',spaces:{[a.id]:ed},allSpaces:true,requestId:'third-0001'},deps);
 await assert.rejects(removeMembership({actorId:guest,workspaceId:w.id,userId:third,requestId:'rem-00001'},deps),{status:403});
 const fourth='user_fourth0000001';
 await setMembership({actorId:owner,workspaceId:w.id,userId:fourth,role:'member',spaces:{[a.id]:ed,[b.id]:ed},requestId:'fourth-001'},deps);
 await assert.rejects(removeMembership({actorId:guest,workspaceId:w.id,userId:fourth,requestId:'rem-00002'},deps),{status:403});
 const fifth='user_fifth00000001';
 await setMembership({actorId:owner,workspaceId:w.id,userId:fifth,role:'member',spaces:{[a.id]:ed},requestId:'fifth-0001'},deps);
 await removeMembership({actorId:guest,workspaceId:w.id,userId:fifth,requestId:'rem-00003'},deps);
 await assert.rejects(authorizeSpace({userId:fifth,workspaceId:w.id,spaceId:a.id,action:'read'},deps),{status:404});

 const invAll=await createInvitation({actorId:owner,workspaceId:w.id,email:'all@example.com',role:'member',spaces:{[a.id]:ed},allSpaces:true,requestId:'inv-all-01'},deps);
 const invHidden=await createInvitation({actorId:owner,workspaceId:w.id,email:'hid@example.com',role:'member',spaces:{[a.id]:ed,[b.id]:ed},requestId:'inv-hid-01'},deps);
 const invVisible=await createInvitation({actorId:owner,workspaceId:w.id,email:'vis@example.com',role:'member',spaces:{[a.id]:ed},requestId:'inv-vis-01'},deps);
 await assert.rejects(revokeInvitation({actorId:guest,workspaceId:w.id,invitationId:invAll.id,requestId:'rev-00001'},deps),{status:403});
 await assert.rejects(revokeInvitation({actorId:guest,workspaceId:w.id,invitationId:invHidden.id,requestId:'rev-00002'},deps),{status:403});
 const rev=await revokeInvitation({actorId:guest,workspaceId:w.id,invitationId:invVisible.id,requestId:'rev-00003'},deps);
 assert.equal(rev.revoked,true);
});

test('a scoped admin can edit a member with a hidden archived space and cannot demote hidden editor rights to viewer', async () => {
 const {deps,w,a,b}=await setup();
 await invite(deps,w,{role:'admin',spaces:{[a.id]:ed}});
 await setMembership({actorId:owner,workspaceId:w.id,userId:third,role:'member',spaces:{[a.id]:ed,[b.id]:ed},requestId:'third-0001'},deps);
 await archiveSpace({userId:owner,workspaceId:w.id,spaceId:b.id,requestId:'arch-0001'},deps);
 await assert.rejects(setMembership({actorId:guest,workspaceId:w.id,userId:third,role:'viewer',spaces:{[a.id]:{role:'viewer',canApprove:false}},requestId:'third-0002'},deps),{status:403});
 await setMembership({actorId:guest,workspaceId:w.id,userId:third,role:'member',spaces:{[a.id]:{role:'viewer',canApprove:false}},requestId:'third-0003'},deps);
 const rec=JSON.parse(await deps.redis('GET',workspaceKey(w.id)));
 assert.deepEqual(rec.members[third].spaces[a.id],{role:'viewer',canApprove:false});
 assert.deepEqual(rec.members[third].spaces[b.id],ed);
});
