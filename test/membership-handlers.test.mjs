import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createMemoryRedis} from '../src/lib/memory-redis.mjs';
import {createWorkspace,createSpace,setMembership} from '../src/http/workspaces.mjs';
import {createInvitation,acceptInvitation} from '../src/http/workspace-invites.mjs';
import {createHandler} from '../api/memberships.mjs';
import {mockReq,mockRes} from './oauth-helpers.mjs';
const userId='user_owner00000001',scopedAdmin='user_admin00000001',third='user_third00000001';
test('membership API binds identity, requires intent, and does not expose invitation hashes',async()=>{
 const redis=createMemoryRedis();const {workspace:w,space:s}=await createWorkspace({userId,name:'Business',firstSpaceName:'Ops',requestId:'create-001'},{redis});
 const d={redis,env:{LOGMEM_CUSTOMER_DASHBOARD:'1'},session:async()=>({status:'signed-in',userId,email:'owner@example.com'})},h=createHandler(d);
 const b={action:'invite',workspaceId:w.id,email:'member@example.com',role:'member',spaces:{[s.id]:{role:'editor',canApprove:false}},requestId:'invite-001'};
 let r=mockRes();await h(mockReq({method:'POST',url:'/api/memberships',body:b}),r);assert.equal(r.statusCode,403);
 r=mockRes();await h(mockReq({method:'POST',url:'/api/memberships',headers:{origin:'https://logmem.test','x-logmem-intent':'memberships'},body:b}),r);assert.equal(r.statusCode,200);assert.ok(JSON.parse(r.body).token);
 r=mockRes();await h(mockReq({url:'/api/memberships?workspaceId='+w.id}),r);assert.equal(r.statusCode,200);assert.ok(!r.body.includes('emailDigest'));assert.ok(!r.body.includes('hash'));assert.ok(!r.body.includes('lmi_'));
 r=mockRes();await createHandler({...d,session:async()=>({status:'signed-in',userId:'user_other00000001'})})(mockReq({url:'/api/memberships?workspaceId='+w.id}),r);assert.equal(r.statusCode,404);
});
test('GET /api/memberships filters hidden spaces and hidden invitations for scoped admins while owners see all',async()=>{
 const redis=createMemoryRedis();const deps={redis};
 const {workspace:w,space:a}=await createWorkspace({userId,name:'Business',firstSpaceName:'Alpha',requestId:'create-001'},deps);
 const {space:b}=await createSpace({userId,workspaceId:w.id,name:'Beta',requestId:'space-0002'},deps);
 const ed={role:'editor',canApprove:false};
 const adminInv=await createInvitation({actorId:userId,workspaceId:w.id,email:'admin@example.com',role:'admin',spaces:{[a.id]:ed},requestId:'invite-admin-1'},deps);
 await acceptInvitation({userId:scopedAdmin,verifiedEmail:'admin@example.com',token:adminInv.token},deps);
 await setMembership({actorId:userId,workspaceId:w.id,userId:third,role:'member',spaces:{[a.id]:ed,[b.id]:ed},requestId:'member-third-1'},deps);
 const invHidden=await createInvitation({actorId:userId,workspaceId:w.id,email:'b@example.com',role:'member',spaces:{[b.id]:ed},requestId:'invite-b-001'},deps);
 const invMixed=await createInvitation({actorId:userId,workspaceId:w.id,email:'ab@example.com',role:'member',spaces:{[a.id]:ed,[b.id]:ed},requestId:'invite-ab-01'},deps);
 const invAll=await createInvitation({actorId:userId,workspaceId:w.id,email:'all@example.com',role:'member',spaces:{[b.id]:ed},allSpaces:true,requestId:'invite-all-1'},deps);

 const scopedHandler=createHandler({redis,env:{LOGMEM_CUSTOMER_DASHBOARD:'1'},session:async()=>({status:'signed-in',userId:scopedAdmin,email:'admin@example.com'})});
 const resScoped=mockRes();await scopedHandler(mockReq({url:'/api/memberships?workspaceId='+w.id}),resScoped);
 assert.equal(resScoped.statusCode,200);
 const bodyScoped=JSON.parse(resScoped.body);
 const thirdRow=bodyScoped.members.find(m=>m.userId===third);
 assert.deepEqual(Object.keys(thirdRow.spaces),[a.id]);
 assert.equal(bodyScoped.invitations.find(i=>i.id===invHidden.id),undefined);
 const mixedRow=bodyScoped.invitations.find(i=>i.id===invMixed.id);
 assert.deepEqual(Object.keys(mixedRow.spaces),[a.id]);
 const allRow=bodyScoped.invitations.find(i=>i.id===invAll.id);
 assert.equal(allRow.allSpaces,true);
 assert.deepEqual(allRow.spaces,{});

 const ownerHandler=createHandler({redis,env:{LOGMEM_CUSTOMER_DASHBOARD:'1'},session:async()=>({status:'signed-in',userId,email:'owner@example.com'})});
 const resOwner=mockRes();await ownerHandler(mockReq({url:'/api/memberships?workspaceId='+w.id}),resOwner);
 assert.equal(resOwner.statusCode,200);
 const bodyOwner=JSON.parse(resOwner.body);
 assert.deepEqual(Object.keys(bodyOwner.members.find(m=>m.userId===third).spaces).sort(),[a.id,b.id].sort());
 assert.deepEqual(bodyOwner.invitations.map(i=>i.id).sort(),[invHidden.id,invMixed.id,invAll.id].sort());
});
