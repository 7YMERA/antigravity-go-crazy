import { chromium } from 'playwright';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || (fs.existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
  args: ['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']
});
const errors = [];
fs.mkdirSync('qa-shots', {recursive:true});
for (const [width,height] of [[390,844],[1300,800]]) {
  const page = await browser.newPage({viewport:{width,height},hasTouch:width===390});
  page.on('pageerror',e=>{ console.error(e); errors.push(e.message); });
  page.on('console',m=>{if(m.type()==='error'){console.error(m.text());errors.push(m.text());}});
  page.on('response',r=>{if(r.status()>=400) errors.push(r.url());});
  await page.goto((process.env.URL || 'http://127.0.0.1:3000/')+'?debug&shot',{timeout:90000});
  await page.waitForFunction(()=>window.__stage);
  const capture = async name => {
    const calls = await page.evaluate(async()=>{
      await document.fonts.ready;
      const {stage,hud}=window.__stage;
      stage.step(.05);hud.sync();
      if (document.documentElement.scrollWidth>innerWidth+1 || [...document.images].some(i=>!i.naturalWidth)) throw Error('layout');
      for(const el of document.querySelectorAll('.hs-hud button')){
        const b=el.getBoundingClientRect();
        if(b.width && (b.left < -1 || b.right>innerWidth+1 || b.bottom>innerHeight+1)) throw Error(el.outerHTML);
      }
      return stage.state.drawCalls;
    });
    console.log(width,name,calls);
    await page.screenshot({path:'qa-shots/'+width+'-'+name+'.png',timeout:90000});
  };
  await capture('original');
  await page.click('#trial-toggle');
  await capture('trial');
  await page.click('#hint');
  await page.click('.suggested');
  await page.click('#undo');
  for(let level=0;level<3;level++){
    await page.keyboard.press('l');
    await page.keyboard.press('5');
    assert.equal(await page.evaluate(()=>window.__stage.stage.state.trial.solved),false);
    if(level===1){
      await page.click('#btn-theme');
      await page.evaluate(()=>window.__stage.stage.state.epochSmooth=1);
      await page.keyboard.press('1');
      await capture('coupled');
    }
    await page.evaluate(()=>{
      const t=window.__stage.stage.state.trial;
      for(let n=0;n<21 && !t.solved;n++) document.querySelectorAll('[data-gear]')[t.hint].click();
      if(!t.solved || t.moves.length!==t.par) throw Error('Failed hint or undo');
    });
    if(level===2) await capture('locked');
    await page.click('#continue');
  }
  assert(await page.isVisible('#btn-align-all'));
  await page.click('#btn-align-all');
  assert(await page.evaluate(()=>window.__stage.stage.state.ringLocked.every(Boolean)));
  await page.click('#trial-toggle');
  await page.keyboard.press('Escape');
  assert(await page.evaluate(()=>window.__stage.stage.state.ringLocked.every(Boolean)));
  await page.close();
}
await browser.close();
assert.deepEqual(errors,[]);
