import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {AGENT_CLIENTS} from '../public/agent-clients.js';
import {startPrompt} from '../public/app/start-prompt.js';
import {createHandler} from '../api/sign-in.mjs';
import {mockReq,mockRes} from './oauth-helpers.mjs';
const read = path => readFile(new URL('../'+path,import.meta.url),'utf8');
test('public agent paths and skills are crawlable and listed without protected routes',async()=>{
 const robots=await read('public/robots.txt'),sitemap=await read('public/sitemap.xml');
 assert.match(robots,/Disallow: \/api\//);assert.match(robots,/Disallow: \/sign-in/);
 for(const id of Object.keys(AGENT_CLIENTS)){
  assert.ok(sitemap.includes('https://logmem.si/agents/'+id));
  const html=await read('public/agents/'+id+'.html');
  assert.ok(html.indexOf('Read the skills first')>0&&html.indexOf('Read the skills first')<html.indexOf('id="add"'),id+' puts the skills before the connection');
  assert.match(html,/Sign-in authenticates a person/);assert.match(html,/Verify, then assign work/);
  assert.ok(html.includes('/sign-in?client='+id));assert.ok(html.includes('/skills/logmem-onboard-agent/SKILL.md'));
 }
 for(const path of ['/app','/keys','/connections','/api/','/sign-in'])assert.ok(!sitemap.includes('<loc>https://logmem.si'+path));
});
test('published skills match reviewed repository sources, including relative references',async()=>{
 async function walk(dir){for(const item of await readdir(new URL('../'+dir,import.meta.url),{withFileTypes:true})){
  const path=dir+'/'+item.name;if(item.isDirectory())await walk(path);else if(item.name.endsWith('.md'))assert.equal(await read('public/'+path),await read(path),path);
 }}await walk('skills');
});
test('AI reading guides give skills-first setup and avoid claiming public access',async()=>{
 const guide=await read('public/llms.txt');
 assert.match(guide,/skills first/);assert.match(guide,/Managed access is invite only/);assert.match(guide,/not a public crawl target/);
 for(const id of Object.keys(AGENT_CLIENTS))assert.ok(guide.includes('/agents/'+id));
});
test('llm.txt and llm.tx redirect to the one reading guide instead of copying it',async()=>{
 const {redirects}=JSON.parse(await read('vercel.json'));
 for(const source of ['/llm.txt','/llm.tx'])assert.deepEqual(redirects.find(r=>r.source===source),{source,destination:'/llms.txt',permanent:true});
 for(const name of ['llm.txt','llm.tx'])await assert.rejects(read('public/'+name),{code:'ENOENT'});
});
test('every web copy of the start prompt equals the canonical skill block',async()=>{
 const skill=await read('skills/logmem-onboard-agent/SKILL.md');
 const canon=skill.match(/## 3\. Start prompt[\s\S]*?```text\n([\s\S]*?)\n```/)[1];
 assert.equal(startPrompt('<agent id>'),canon);
 for(const id of Object.keys(AGENT_CLIENTS)){
  const html=await read('public/agents/'+id+'.html');
  assert.equal(html.match(/<pre>(logmem start [\s\S]*?)<\/pre>/)[1],canon.replaceAll('<agent id>',id),id);
 }
 assert.match(await read('public/app/setup-guide.js'),/startPrompt\(m\.client\)/);
});
test('each guide is one flow with three linked steps, and it returns people to setup after sign-in',async()=>{
 const {setupReturn}=await import('../public/app/setup-model.js');
 const connect=await read('public/connect.html');
 for(const id of Object.keys(AGENT_CLIENTS)){
  const html=await read('public/agents/'+id+'.html');
  for(const step of ['add','test','start']){assert.equal(html.split('id="'+step+'"').length,2,id);assert.ok(html.includes('href="#'+step+'"'),id+' links to '+step);}
  assert.ok(html.includes(('href="/sign-in?'+new URLSearchParams({client:id,returnTo:setupReturn(id,2)})).replaceAll('&','&amp;')),id);
  assert.ok(!html.includes('setup-public.js'),id+' has no second setup tool');
  const self=html.match(/set itself up<\/summary>[\s\S]*?<pre>([\s\S]*?)<\/pre>/);
  if(self)assert.ok(connect.includes('>'+self[1]+'</pre>'),id+' self-setup prompt equals the Connect copy');
 }
});
test('branded client sign-in context is allowlisted and does not alter destination validation',async()=>{
 const env={CLERK_PUBLISHABLE_KEY:'pk_test_'+Buffer.from('test-login.clerk.accounts.dev$').toString('base64')};
 const h=createHandler({env});
 for(const [id,client] of Object.entries(AGENT_CLIENTS)){
  const res=mockRes();await h(mockReq({url:'/sign-in?client='+id}),res);
  assert.equal(res.statusCode,200);assert.ok(res.body.includes('Continue '+client.name+' setup.'));
  assert.match(res.body,/data-return-to="\/app"/);assert.match(res.body,/does not connect or launch an agent/);
 }
 const res=mockRes();await h(mockReq({url:'/sign-in?client='+encodeURIComponent('\"><script>alert(1)</script>')}),res);
 assert.ok(!res.body.includes('alert(1)'));assert.match(res.body,/Pick up where you left off/);
 const bad=mockRes();await h(mockReq({url:'/sign-in?client=codex&returnTo=https://evil.example'}),bad);assert.equal(bad.statusCode,400);
});
test('every local-first agent page also offers the hosted link, and the three on /connect lead with it',async()=>{
 const local=Object.entries(AGENT_CLIENTS).filter(([,c])=>c.path==='local').map(([id])=>id);
 assert.deepEqual(local.sort(),['antigravity','claude-code','codex','cursor','gemini-cli','opencode']);
 for(const id of local){
  const html=await read('public/agents/'+id+'.html');
  assert.ok(html.includes('<code>https://logmem.si/mcp</code>'),id);assert.ok(html.includes('href="/connect"'),id);
  assert.ok(html.includes('Local: your own Redis')&&html.includes('Hosted: easiest, invite only'),id);
  const hostedFirst=html.indexOf('Hosted: easiest')<html.indexOf('Local: your own Redis');
  assert.equal(hostedFirst,['codex','cursor','claude-code'].includes(id),id);
 }
});
