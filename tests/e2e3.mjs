import { chromium } from 'playwright-core';
const B='http://localhost:4800/';
const browser = await chromium.launch({ executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe', headless:true });
{ const _nc = browser.newContext.bind(browser); browser.newContext = async (o) => { const c = await _nc(o); await c.addInitScript(() => { try { sessionStorage.setItem('qadam.adult', '1'); } catch {} }); return c; }; }   // старые тесты: вход взрослого уже выполнен
const out=[]; const log=(...a)=>out.push(a.join(' ')); const errs=[];
const fakeInit = ()=>{
  navigator.mediaDevices.getUserMedia = async()=>{ const c=document.createElement('canvas'); c.width=640;c.height=480; const g=c.getContext('2d');
    setInterval(()=>{g.fillStyle='#8a8';g.fillRect(0,0,640,480);},33); return c.captureStream(30); };
  const a=Array.from({length:33},()=>({x:0.5,y:0.5,visibility:0.9})); const P=(i,x,y)=>Object.assign(a[i],{x,y});
  P(0,0.5,0.3);P(9,0.48,0.34);P(10,0.52,0.34);P(11,0.4,0.45);P(12,0.6,0.45);P(13,0.38,0.6);P(14,0.62,0.6);P(15,0.37,0.72);P(16,0.63,0.72);
  window.__fake={detectForVideo(){ const m=localStorage.getItem('test.mode'); if(m==='raise'){const b=a.map(p=>({...p})); Object.assign(b[16],{x:0.62,y:0.22}); Object.assign(b[14],{x:0.62,y:0.33}); return {landmarks:[b]};} return {landmarks:[a]}; }};
};
const route = async (route)=>{ const r = await route.fetch(); let s = await r.text();
  s = s.replace('this.landmarker = await loadPose();', 'this.landmarker = window.__fake;').replace('this.brightness = s / (d.length / 4);', 'this.brightness = 120;');
  route.fulfill({ response:r, body:s }); };
try {
  const tab = await browser.newContext({ serviceWorkers:'block' }); await tab.route('**/js/vision.js', route); await tab.addInitScript(fakeInit);
  const phone = await browser.newContext({ serviceWorkers:'block', viewport:{width:390,height:800} });
  const tp = await tab.newPage(), kid = await tab.newPage(), ph = await phone.newPage();
  for (const p of [tp,kid,ph]) { p.on('pageerror',e=>errs.push(e.message)); p.on('console',m=>m.type()==='error'&&errs.push(m.text())); }
  await tp.goto(B+'#parent');
  await tp.check('#agree'); await tp.click('#consentBtn');
  await tp.evaluate(()=>localStorage.setItem('qadam.profile', JSON.stringify({format:'picture',steps:1,quiet:true,warnChanges:false,calmPraise:true,ts:Date.now()})));
  await tp.reload(); await tp.click('[data-tab=profile]').catch(()=>{});
  await tp.click('#syncCreate'); await tp.waitForTimeout(1500);
  const code = (await tp.locator('.roomcode b').innerText()).trim();
  log('tablet code:', code, '| status:', await tp.locator('#syncCard h2').innerText());
  await ph.goto(B+'#parent'); await ph.fill('#syncInput', code); await ph.click('#syncJoin'); await ph.waitForTimeout(2500);
  log('phone after join live:', (await ph.locator('.live').innerText()).replace(/\n/g,' '), '| consent synced:', await ph.evaluate(()=>!!localStorage.getItem('qadam.consent')));
  await kid.goto(B+'#child'); await kid.bringToFront(); await kid.waitForTimeout(1500);
  await kid.click('[data-topic=raise]'); await kid.waitForSelector('#b-help',{timeout:10000});
  await kid.click('#b-help'); await kid.waitForTimeout(3000);
  log('phone live:', (await ph.locator('.live').innerText()).replace(/\n/g,' '), '| toast:', (await ph.locator('.toast').allInnerTexts()).join(' / '));
  await ph.click('.live [data-ack]'); await kid.waitForTimeout(3000);
  log('kid after phone ack:', await kid.locator('.helpnote').innerText());
  await kid.evaluate(()=>localStorage.setItem('test.mode','raise')); await kid.waitForTimeout(3500);
  await ph.click('[data-tab=report]'); await ph.waitForTimeout(800);
  log('phone report:', (await ph.locator('.pmain').innerText()).replace(/\n/g,' | ').slice(0,400));
  await ph.screenshot({path:'./phone.png'});
} catch(e) { log('FAIL', e.message.split('\n')[0]); }
log('errors:', JSON.stringify(errs));
console.log(out.join('\n')); await browser.close();