import { resolveViewer } from '../src/http/viewer.mjs';
import { seedSample, startWorkspace } from '../src/http/workspace-start.mjs';
import {customerIdentity,requireIntent,jsonBody,customerError} from '../src/http/customer-http.mjs';
import {createSpace,renameSpace,archiveSpace,unarchiveSpace,leaveWorkspace,summary,WorkspaceError} from '../src/http/workspaces.mjs';
export const config={runtime:'nodejs',maxDuration:30};
export function createHandler(deps={}){return async(req,res)=>{
 res.setHeader('Cache-Control','no-store');
 try {
  const {session:s,redis,env}=await customerIdentity(req,deps);
  if(req.method!=='POST')return res.status(405).json({error:'method_not_allowed'});
  requireIntent(req,'workspace');const b=jsonBody(req);
  const options={redis,limits:deps.limits};
  let result;
  if(b.action==='create-workspace')result=await startWorkspace(s,b,{...options,env});
  else if(b.action==='create-space')result=await createSpace({userId:s.userId,workspaceId:b.workspaceId,name:b.name,requestId:b.requestId},options);
  else if(b.action==='rename-space')result=await renameSpace({userId:s.userId,workspaceId:b.workspaceId,spaceId:b.spaceId,name:b.name,requestId:b.requestId},options);
  else if(b.action==='archive-space')result=await archiveSpace({userId:s.userId,workspaceId:b.workspaceId,spaceId:b.spaceId,requestId:b.requestId},options);
  else if(b.action==='unarchive-space')result=await unarchiveSpace({userId:s.userId,workspaceId:b.workspaceId,spaceId:b.spaceId,requestId:b.requestId},options);
  else if(b.action==='leave-workspace')result=await leaveWorkspace({userId:s.userId,workspaceId:b.workspaceId,requestId:b.requestId},options);
  else throw new WorkspaceError('invalid_action');
  if(result.space?.sampleTemplate) {
   const v=await resolveViewer(req,{workspaceId:result.space.workspaceId,spaceId:result.space.id,action:'write'},deps);
   Object.assign(result,await seedSample(result.space,v.redis));
  }
  if(result.workspace)result.workspace=summary(result.workspace);
  return res.status(200).json(result);
 }catch(e){return customerError(res,e,'workspace-handler');}
};}
export default createHandler();
