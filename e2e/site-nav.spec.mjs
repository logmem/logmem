import {test,expect} from '@playwright/test';
import {MENU,HOME_MENU} from '../public/site-nav-model.js';

const PAGES=['/agents','/agents/codex','/skills','/onboarding','/pricing','/connect','/how-to','/privacy','/terms'];

for(const path of PAGES){
  test('phone menu opens and shows every link on '+path,async({page})=>{
    await page.setViewportSize({width:375,height:812});
    await page.goto(path);
    const toggle=page.getByRole('button',{name:'Menu',exact:true});
    await expect(toggle).toBeVisible();
    const landscape=await page.locator('html[data-look="landscape"]').count()>0; // The new look keeps its one button in view.
    await expect(page.locator('.nav-cta').first()).toBeVisible({visible:landscape});
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded','true');
    for(const item of landscape?HOME_MENU:MENU)await expect(page.locator('#site-menu').getByRole('link',{name:item.label,exact:true}).first()).toBeVisible();
    if(!landscape){
      await page.getByRole('button',{name:'Agent setup menu'}).click();
      await expect(page.locator('#nav-sub-agents').getByRole('link',{name:'Codex',exact:true})).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.locator('#nav-sub-agents')).toBeHidden();
    }
    await page.keyboard.press('Escape');
    await expect(toggle).toHaveAttribute('aria-expanded','false');
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  });
}

test('desktop menu shows every link without a menu button, and Set up opens the agent guides',async({page})=>{
  await page.setViewportSize({width:1280,height:800});
  await page.goto('/pricing');
  await expect(page.getByRole('button',{name:'Menu',exact:true})).toBeHidden();
  for(const item of HOME_MENU)await expect(page.locator('header.nav').getByRole('link',{name:item.label,exact:true}).first()).toBeVisible();
  await page.locator('header.nav').getByRole('link',{name:'Set up',exact:true}).first().click();
  await expect(page).toHaveURL(/\/agents$/);
});

test('onboarding plan step links to pricing instead of saying there is none',async({page})=>{
  await page.goto('/onboarding?intent=request-invite');
  await expect(page.getByText('No pricing yet')).toHaveCount(0);
});
