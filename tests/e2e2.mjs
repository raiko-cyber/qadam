import { chromium } from 'playwright-core';
const B='http://localhost:4800/';
const browser = await chromium.launch({ executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe', headless:true, args:['--autoplay-policy=no-user-gesture-required'] });
{ const _nc = browser.newContext.bind(browser); browser.newContext = async (o) => { const c = await _nc(o); await c.addInitScript(() => { try { sessionStorage.setItem('qadam.adult', '1'); } catch {} }); return c; }; }   // старые тесты: вход взрослого уже выполнен
const out=[]; const log=(...a)=>out.push(a.join(' '));
const errs=[];
try {
// A: настоящая модель лица грузится
{
  const ctx = await browser.newContext({ serviceWorkers:'block' });
  const p = await ctx.newPage(); p.on('pageerror',e=>errs.push('A '+e.message));
  await p.goto(B+'#child');
  const r = await p.evaluate(async()=>{ const m = await import('/js/vision.js'); const f = await m.loadFace(); return typeof f.detectForVideo; });
  log('A face model:', r);
  await ctx.close();
}
const ctx = await browser.newContext({ serviceWorkers:'block' });
await ctx.route('**/js/vision.js', async (route)=>{ const r = await route.fetch(); let s = await r.text();
  s = s.replace('this.landmarker = await loadPose();', 'this.landmarker = window.__fake;')
       .replace('if (this.useFace) this.face = await loadFace();', 'if (this.useFace) this.face = window.__fakeFace;')
       .replace('this.brightness = s / (d.length / 4);', 'this.brightness = 120;');
  route.fulfill({ response:r, body:s }); });
await ctx.addInitScript(()=>{
  navigator.mediaDevices.getUserMedia = async()=>{ const c=document.createElement('canvas'); c.width=640;c.height=480; const g=c.getContext('2d');
    setInterval(()=>{g.fillStyle='hsl('+(Date.now()/20%360)+',60%,60%)';g.fillRect(0,0,640,480);},33); return c.captureStream(30); };
  const base = ()=>{ const a=Array.from({length:33},()=>({x:0.5,y:0.5,visibility:0.9}));
    const P=(i,x,y)=>Object.assign(a[i],{x,y});
    P(0,0.5,0.3); P(9,0.48,0.34); P(10,0.52,0.34); P(11,0.4,0.45); P(12,0.6,0.45); P(13,0.38,0.6); P(14,0.62,0.6);
    P(15,0.37,0.72); P(16,0.63,0.72); P(19,0.37,0.75); P(20,0.63,0.75); P(23,0.43,0.75); P(24,0.57,0.75); return a; };
  const pose = (m)=>{ const a=base(); const s=Math.sin(Date.now()/150);
    if(m==='brush'){ Object.assign(a[16],{x:0.53+0.03*s,y:0.38}); Object.assign(a[20],{x:0.52+0.03*s,y:0.35}); }
    if(m==='wash'){ Object.assign(a[15],{x:0.49+0.02*s,y:0.62}); Object.assign(a[16],{x:0.52-0.02*s,y:0.62}); }
    if(m==='hold'){ Object.assign(a[16],{x:0.66,y:0.25}); Object.assign(a[14],{x:0.64,y:0.36}); }
    if(m==='wave'){ const w=Math.sin(Date.now()/250); Object.assign(a[16],{x:0.66+0.08*w,y:0.25}); Object.assign(a[14],{x:0.64,y:0.36}); }
    return a; };
  window.__fake = { detectForVideo(){ const m=localStorage.getItem('test.mode')||'stand'; return { landmarks: (m==='none'||m==='smileclose')?[]:[pose(m)] }; } };
  window.__fakeFace = { detectForVideo(){ const m=localStorage.getItem('test.mode')||'stand'; const sm = (m==='smile'||m==='smileclose')?0.8:0.05; if (m==='none') return { faceBlendshapes: [] };
    return { faceBlendshapes:[{categories:[{categoryName:'mouthSmileLeft',score:sm},{categoryName:'mouthSmileRight',score:sm}]}] }; } };
});
const kid = await ctx.newPage(); kid.on('pageerror',e=>errs.push(e.message)); kid.on('console',m=>m.type()==='error'&&errs.push(m.text()));
await kid.setViewportSize({width:1180,height:820});
await kid.goto(B+'#child');
await kid.evaluate(()=>{ localStorage.setItem('qadam.profile', JSON.stringify({format:'mixed',steps:1,quiet:true,warnChanges:false,calmPraise:false,interest:'train'})); localStorage.setItem('test.mode','stand'); localStorage.setItem('qadam.consent', JSON.stringify({nick:'T',ts:1})); });
await kid.reload();
await kid.screenshot({path:'./topics.png'});
await kid.evaluate(()=>localStorage.setItem('qadam.task', JSON.stringify({id:'t1',taskId:'brush',assignedAt:Date.now(),status:'assigned'})));
await kid.waitForTimeout(2000); await kid.screenshot({path:'./ready.png'});
await kid.click('#go'); await kid.waitForSelector('#b-ok'); await kid.waitForTimeout(1500); await kid.screenshot({path:'./stage-video.png'});
await kid.click('#restBtn'); await kid.waitForTimeout(12000); await kid.screenshot({path:'./rest.png'});
log('after 12s rest, still level 1:', JSON.stringify(await kid.evaluate(()=>{const l=JSON.parse(localStorage.getItem('qadam.live'));return [l.level,l.attempt,l.resting]})));
await kid.click('#restBack');
await kid.evaluate(()=>localStorage.setItem('test.mode','brush')); await kid.waitForTimeout(7500); await kid.screenshot({path:'./done.png'});
await kid.waitForSelector('#fin',{timeout:6000}); await kid.click('#fin');
log('topics:', (await kid.locator('.topic').allInnerTexts()).join(' | ').replace(/\n/g,' '));
for (const [id, mode, wait] of [['brush','brush',8000],['wash','wash',8000],['wave','wave',4000],['smile','smile',2500],['raise','stand',0]]) {
  await kid.evaluate(()=>{ localStorage.setItem('test.mode','stand'); localStorage.removeItem('qadam.log'); });
  await kid.waitForTimeout(300);
  await kid.click('[data-topic='+id+']');
  await kid.waitForSelector('#b-ok', {timeout:10000});
  if (id==='brush') { await kid.evaluate(()=>localStorage.setItem('test.mode','brush')); await kid.waitForTimeout(3500); await kid.screenshot({path:'./stage.png'}); log('brush half:', await kid.locator('.meter i').getAttribute('style'), await kid.locator('.ctoast').innerText()); await kid.waitForTimeout(4500); }
  else if (id==='raise') { await kid.waitForTimeout(1500); log('raise not done while standing:', await kid.locator('#b-ok').count()); await kid.evaluate(()=>{ const r = JSON.parse(localStorage.getItem('qadam.task')); }); }
  else { await kid.evaluate(m=>localStorage.setItem('test.mode',m), mode); await kid.waitForTimeout(wait); }
  if (id!=='raise') { log(id, '→', (await kid.locator('.cbottom').innerText()).replace(/\n/g,' ')); await kid.waitForSelector('#fin',{timeout:6000}); await kid.click('#fin'); }
}

// улыбка близко к планшету: тела нет, лицо есть
await kid.evaluate(()=>{ localStorage.removeItem('qadam.log'); localStorage.removeItem('qadam.task'); localStorage.setItem('test.mode','none'); });
await kid.waitForTimeout(2000);
await kid.click('[data-topic=smile]'); await kid.waitForTimeout(2500);
await kid.evaluate(()=>localStorage.setItem('test.mode','smileclose')); await kid.waitForTimeout(2500);
log('smile close-up:', (await kid.locator('.cbottom').innerText()).replace(/\n/g,' '));
await kid.waitForSelector('#fin',{timeout:6000}); await kid.click('#fin');
// зависание: рука поднята, но не машет — лестница всё равно должна пойти дальше
await kid.evaluate(()=>{ localStorage.removeItem('qadam.log'); localStorage.setItem('test.mode','stand'); localStorage.setItem('qadam.profile', JSON.stringify({format:'picture',steps:1,quiet:true,warnChanges:false,calmPraise:true})); });
await kid.waitForTimeout(300);
await kid.click('[data-topic=wave]'); await kid.waitForSelector('#b-ok');
await kid.evaluate(()=>localStorage.setItem('test.mode','hold')); await kid.waitForTimeout(32000);
log('stuck fix level after 32s:', JSON.stringify(await kid.evaluate(()=>{const l=JSON.parse(localStorage.getItem('qadam.live'));return [l.level,l.levels,l.format]})));
// лимит сессии
await kid.evaluate(()=>{ localStorage.setItem('qadam.task','null'); const now=Date.now(); localStorage.setItem('qadam.log', JSON.stringify([1,2,3].map(i=>({id:'x'+i,source:'child',startedAt:now,result:'done'})))); });
await kid.reload(); await kid.waitForTimeout(1500);
log('session limit:', await kid.locator('.cfull h1').innerText());
// smile with stand pose should not count: check smile stays when not smiling
log('report rows:', JSON.stringify(JSON.parse(await kid.evaluate(()=>localStorage.getItem('qadam.log'))).map(r=>[r.taskId,r.result,r.source,r.format])));
} catch(e) { log('FAIL', e.message.split('\n')[0]); }
log('errors:', JSON.stringify(errs));
console.log(out.join('\n')); await browser.close();