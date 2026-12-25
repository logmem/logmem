import {test,expect} from '@playwright/test';

const SAGE='rgb(234, 241, 236)';
for(const path of ['/','/agents','/agents/claude','/sign-in','/skills','/docs','/blog','/blog/who-now-log-shared-memory-for-agent-teams','/pricing','/connect','/start','/how-to','/plugin','/scorecard','/changelog','/vs/mem0','/vs/koalafix','/privacy','/terms'])test('the new look on '+path+' is light only',async({page})=>{
  await page.addInitScript(()=>localStorage.setItem('lm-app-theme','midnight'));
  await page.goto(path);
  await expect(page.locator('html')).toHaveAttribute('data-theme','light');
  await expect(page.locator('header.nav[data-site-nav]')).toBeVisible();
  await expect(page.locator('.setup-theme-picker')).toHaveCount(0);
  if(path!=='/sign-in')await expect(page.locator('#lm-meadow-footer a[href="/pricing"]')).toHaveCount(1); // Sign-in has no footer.
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test('a theme saved in the app stays in the app after a visit to the public pages',async({page})=>{
  await page.addInitScript(()=>localStorage.setItem('lm-app-theme','sage'));
  await page.goto('/pricing');
  await expect(page.locator('body')).not.toHaveCSS('background-color',SAGE);
  await page.request.post('/api/login',{data:{password:'e2e-only-password'}});
  await page.goto('/app#/home');
  await expect(page.locator('html')).toHaveAttribute('data-app-theme','sage');
  await expect(page.locator('.lmx-workarea')).toHaveCSS('background-color',SAGE);
});

test('the phone menu opens on the homepage, docs and sign-in',async({page})=>{
  await page.setViewportSize({width:375,height:812});
  for(const path of ['/','/pricing','/docs','/sign-in']){
    await page.goto(path);
    const toggle=page.getByRole('button',{name:'Menu',exact:true});
    await expect(toggle).toBeVisible();
    await toggle.click();
    await expect(page.locator('#site-menu').getByRole('link',{name:'How it works',exact:true})).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),path).toBe(true);
  }
});
