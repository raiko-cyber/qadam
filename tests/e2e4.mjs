import { chromium } from 'playwright-core';
const B='http://localhost:4800/';
const browser = await chromium.launch({ executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe', headless:true });
{ const _nc = browser.newContext.bind(browser); browser.newContext = async (o) => { const c = await _nc(o); await c.addInitScript(() => { try { sessionStorage.setItem('qadam.adult', '1'); } catch {} }); return c; }; }   // старые тесты: вход взрослого уже выполнен
const out=[]; const log=(...a)=>out.push(a.join(' ')); const errs=[];
const fakeInit = ()=>{
  navigator.mediaDevices.getUserMedia = async()=>{ const c=document.createElement('canvas'); c.width=640;c.height=480; const g=c.getContext('2d');
    setInterval(()=>{g.fillStyle='#8a8';g.fillRect(0,0,640,480);},33); return c.captureStream(30); };
  // сидит за столом: плечи широко (близко), локти и кисти скрыты столом
  const a=Array.from({length:33},()=>({x:0.5,y:0.95,visibility:0.05})); const P=(i,x,y)=>Object.assign(a[i],{x,y,visibility:0.95});
  P(0,0.5,0.25);P(9,0.47,0.31);P(10,0.53,0.31);P(11,0.22,0.55);P(12,0.78,0.55);
  window.__fake={detectForVideo(){ const m=localStorage.getItem('test.mode'); if(m==='raise'){const b=a.map(p=>({...p})); Object.assign(b[16],{x:0.8,y:0.12,visibility:0.9}); Object.assign(b[14],{x:0.8,y:0.33,visibility:0.9}); return {landmarks:[b]};} return {landmarks:[a]}; }};
};
const route = async (route)=>{ const r = await route.fetch(); let s = await r.text();
  s = s.replace('this.landmarker = await loadPose();', 'this.landmarker = window.__fake;').replace('this.brightness = s / (d.length / 4);', 'this.brightness = 120;');
  route.fulfill({ response:r, body:s }); };
try {
  const tctx = await browser.newContext({ serviceWorkers:'block' });
  const home = await browser.newContext({ serviceWorkers:'block' }); await home.route('**/js/vision.js', route); await home.addInitScript(fakeInit);
  const tp = await tctx.newPage(), par = await home.newPage(), kid = await home.newPage();
  for (const p of [tp,par,kid]) { p.on('pageerror',e=>errs.push(e.message)); p.on('console',m=>m.type()==='error'&&errs.push(m.text())); }
  await tp.goto(B); log('home choices:', (await tp.locator('.choice b').allInnerTexts()).join(' | '));
  await tp.goto(B+'#teacher'); await tp.fill('#cname','Группа 1'); await tp.click('#create');
  for (const n of ['А.К.','Б.С.']) { await tp.fill('#stIn', n); await tp.click('#stAdd'); }
  await tp.check('[data-task=raise]'); await tp.check('[data-task=clap]'); await tp.waitForTimeout(500);
  const code = (await tp.locator('.roomcode b').innerText()).trim(); log('class code:', code);
  // родитель: согласие, режим «сидя», класс
  await par.goto(B+'#parent'); await par.check('#agree'); await par.click('#consentBtn');
  await par.evaluate(()=>{ localStorage.setItem('qadam.profile', JSON.stringify({format:'picture',steps:2,quiet:true,warnChanges:false,calmPraise:true,ts:Date.now()})); localStorage.setItem('qadam.settings', JSON.stringify({posture:'sit'})); });
  await par.reload(); await par.click('[data-tab=profile]').catch(()=>{});
  await par.fill('#classCode', code); await par.fill('#classNick','А.К.'); await par.click('#classJoin'); await par.waitForTimeout(1500);
  log('parent class card:', (await par.locator('#classCard').innerText()).replace(/\n/g,' ').slice(0,120));
  await kid.goto(B+'#child'); await kid.bringToFront(); await kid.waitForTimeout(2000);
  log('kid idle:', (await kid.locator('.cfull').innerText()).replace(/\n/g,' ').slice(0,200));
  await kid.click('.fromteacher [data-topic=raise]'); await kid.waitForSelector('#b-ok',{timeout:15000});
  log('kid seated instr:', await kid.locator('.instr').innerText());
  await kid.evaluate(()=>localStorage.setItem('test.mode','raise')); await kid.waitForTimeout(6000);
  await kid.waitForSelector('#fin',{timeout:10000}); await kid.click('#fin'); await kid.waitForTimeout(1000);
  log('kid idle after:', (await kid.locator('.fromteacher').innerText()).replace(/\n/g,' '));
  await kid.evaluate(()=>window.dispatchEvent(new Event('focus'))); await kid.waitForTimeout(2000);
  await tp.bringToFront(); await tp.reload(); await tp.waitForTimeout(2500);
  log('journal:', (await tp.locator('.journal').innerText()).replace(/\t/g,' ').replace(/\n/g,' | '));
  log('not yet:', (await tp.locator('.notyet').innerText()).replace(/\n/g,' | '));
  await tp.fill('[data-mark="А.К."]','молодец'); await tp.locator('[data-mark="А.К."]').press('Tab'); await tp.waitForTimeout(500);
  const dl = tp.waitForEvent('download'); await tp.click('#csv'); const d = await dl; await d.saveAs('./j.csv');
  await tp.setViewportSize({width:1100,height:900}); await tp.screenshot({path:'./teacher.png', fullPage:false});
} catch(e) { log('FAIL', e.message.split('\n')[0]); }
log('errors:', JSON.stringify(errs));
console.log(out.join('\n')); await browser.close();