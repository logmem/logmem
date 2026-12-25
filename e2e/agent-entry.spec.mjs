import {test,expect} from '@playwright/test';
async function pickTheme(page,theme){const needsMenu=await page.evaluate(()=>{const b=document.querySelector('.nav-toggle');return !!b&&b.offsetParent!==null&&b.getAttribute('aria-expanded')!=='true';});if(needsMenu)await page.locator('.nav-toggle').click();await page.locator('.setup-theme-picker').hover();await page.getByRole('button',{name:theme+' theme',exact:true}).click();}
import {signInPage} from '../src/http/sign-in-page.mjs';
test('a guide walks through three steps, keeps its place and hands sign-in the right return address',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/agents');await page.locator('.agent-card').filter({has:page.getByRole('heading',{name:'Claude',exact:true})}).click();
 await expect(page).toHaveURL(/\/agents\/claude$/);await expect(page.locator('#add')).toBeVisible();await expect(page.locator('#test')).toBeHidden();
 await page.getByRole('link',{name:'It is connected'}).click();await expect(page.getByRole('heading',{name:'Check that it works.'})).toBeFocused();
 await page.reload();await expect(page.locator('#test')).toBeVisible();await expect(page.locator('#add')).toBeHidden();
 await page.getByRole('link',{name:'It works',exact:true}).click();await expect(page.locator('#start pre')).toContainText('logmem start claude');
 await page.goBack();await expect(page.locator('#test')).toBeVisible();
 await page.getByRole('link',{name:'Connect it'}).click();
 const link=page.getByRole('link',{name:'Sign in and continue setup in your workspace'});const url=new URL(await link.getAttribute('href'),'https://logmem.si');
 expect(url.searchParams.get('returnTo')).toBe('/app?setup=guided&client=claude&step=2#/home');
 await page.route('**/sign-in?**',r=>r.fulfill({contentType:'text/html',body:signInPage({client:'claude',returnTo:url.searchParams.get('returnTo')})}));
 await link.click();await expect(page.locator('#signin-root')).toHaveAttribute('data-return-to',url.searchParams.get('returnTo'));
 expect(errors).toEqual([]);
});
test('copy gives the exact start prompt, and every guide fits the screen',async({page})=>{
 await page.addInitScript(()=>{Object.defineProperty(navigator,'clipboard',{value:{writeText:async t=>{window.copied=t;}}});});
 await page.goto('/agents/codex#start');await page.locator('#start').getByRole('button',{name:'Copy'}).click();
 expect(await page.evaluate(()=>window.copied)).toBe((await page.locator('#start pre').first().textContent()).trim());
 for(const id of ['chatgpt','gemini-cli','muse','vaulted-key'])for(const step of ['add','test','start']){await page.goto('/agents/'+id+'#'+step);await expect(page.locator('#'+step)).toBeVisible();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),id+step).toBe(true);}
});
test('without scripts every step of a guide is readable',async({browser,baseURL})=>{
 const context=await browser.newContext({javaScriptEnabled:false,baseURL});const page=await context.newPage();await page.goto('/agents/claude');
 for(const step of ['add','test','start'])await expect(page.locator('#'+step)).toBeVisible();await context.close();
});
test('the skill reader opens on the skills page',async({page})=>{
 await page.goto('/skills');await page.locator('.agent-card').filter({has:page.getByRole('heading',{name:'logmem-decisions',exact:true})}).getByRole('link',{name:'Read SKILL.md'}).click();
 await expect(page.getByRole('region',{name:'Skill reader'}).locator('pre')).toContainText('irreversible');await expect(page).toHaveURL(/\/skills$/);
});
test('inline skill failures retry safely and render source text without execution',async({page})=>{
 let calls=0;await page.route('**/skills/logmem/SKILL.md',r=>r.fulfill({status:++calls===1?503:200,contentType:'text/plain',body:calls===1?'Unavailable':'# Safe skill\n<script>window.skillExecuted=true</script>'}));
 await page.goto('/skills');await page.locator('.agent-card').filter({has:page.getByRole('heading',{name:'logmem',exact:true})}).getByRole('link',{name:'Read SKILL.md'}).click();
 await expect(page.getByRole('alert')).toContainText('Could not load this skill');await page.getByRole('button',{name:'Retry skill'}).click();
 await expect(page.getByRole('region',{name:'Skill reader'}).locator('pre')).toContainText('<script>');expect(await page.evaluate(()=>window.skillExecuted)).toBeUndefined();
 await page.getByRole('button',{name:'Save and exit',exact:true}).click();await page.getByRole('button',{name:'Resume setup'}).click();await expect(page.getByRole('heading',{name:/^Read skills/})).toBeVisible();
});
test('Codex guide leads with the hosted link, OpenCode leads with the local server, and both offer the other',async({page})=>{
 for(const [id,first,second] of [['codex','Hosted: easiest, invite only','Local: your own Redis'],['opencode','Local: your own Redis','Hosted: easiest, invite only']]){
  await page.goto('/agents/'+id);const options=page.locator('#add details');
  await expect(options.nth(0).locator('summary')).toHaveText(first);await expect(options.nth(0)).toHaveAttribute('open','');
  await expect(options.nth(1).locator('summary')).toHaveText(second);await expect(options.nth(1)).not.toHaveAttribute('open','');
 }
});
