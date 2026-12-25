import {test,expect} from '@playwright/test';
// The pad avatar replaced the animated orb on the setup page. Its message is fixed text about the steps, never a status.
test('setup has one decorative companion that says what the steps are',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/start');
 const guide=page.getByRole('complementary',{name:'Setup guide'});
 await expect(guide).toBeVisible();
 await expect(guide.locator('.lm-pad-avatar')).toHaveCount(1);
 await expect(guide.locator('.lm-pad-avatar')).toBeVisible();
 await expect(guide.locator('.lm-pad-avatar')).toHaveAttribute('aria-hidden','true');
 await expect(guide).toContainText('Set up your client, test Redis, and write your first note.');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 expect(errors).toEqual([]);
});
test('the companion keeps still with reduced motion and never claims a connection',async({page})=>{
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.goto('/start');
 const guide=page.getByRole('complementary',{name:'Setup guide'});
 await expect(guide.locator('.lm-pad-avatar')).toBeVisible();
 const moving=()=>guide.evaluate(g=>g.getAnimations({subtree:true}).filter(a=>a.playState==='running'&&a.effect.getComputedTiming().duration>1).length);
 for(const step of ['connect','redis','first']){
  await page.evaluate(s=>{document.body.dataset.obStep=s;},step);
  expect(await moving(),step).toBe(0);
  await expect(guide).not.toContainText(/connected|verified|online/i);
 }
});
