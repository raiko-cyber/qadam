import { chromium } from 'playwright-core';
const B='http://localhost:4800/';
const browser = await chromium.launch({ executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe', headless:true,
  args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required'] });
{ const _nc = browser.newContext.bind(browser); browser.newContext = async (o) => { const c = await _nc(o); await c.addInitScript(() => { try { sessionStorage.setItem('qadam.adult', '1'); } catch {} }); return c; }; }   // старые тесты: вход взрослого уже выполнен
const out = [];
const log = (...a)=>{ out.push(a.join(' ')); };
try {
// --- A: настоящая модель + фейковая камера без человека
{
  const ctx = await browser.newContext({ permissions:['camera'] });
  const p = await ctx.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('console',m=>m.type()==='error'&&errs.push(m.text()));
  await p.goto(B+'#parent'); 
  await p.evaluate(()=>{localStorage.setItem('qadam.consent','{"nick":"T"}');localStorage.setItem('qadam.profile',JSON.stringify({format:'mixed',steps:1,quiet:true,warnChanges:false,calmPraise:true}));});
  await p.reload(); await p.click('[data-tab=camera]'); await p.click('#camStart');
  await p.waitForTimeout(9000);
  log('A realModel checks:', await p.locator('.checks').innerText().catch(e=>'ERR '+e.message), '| hint:', await p.locator('#camHint').innerText());
  log('A errors:', JSON.stringify(errs.slice(0,5)));
  await ctx.close();
}
// --- B: сценарий с поддельными точками позы (только в тесте)
const ctx = await browser.newContext({ permissions:['camera'], serviceWorkers:'block' });
await ctx.route('**/js/vision.js', async (route)=>{ const r = await route.fetch(); let s = await r.text();
  s = s.replace('this.landmarker = await loadPose();', 'this.landmarker = window.__fake;').replace('this.brightness = s / (d.length / 4);', 'this.brightness = 120;'); route.fulfill({ response:r, body:s }); });
await ctx.addInitScript(()=>{
  const base = ()=>{ const a=Array.from({length:33},()=>({x:0.5,y:0.5,visibility:0.9}));
    Object.assign(a[0],{x:0.5,y:0.3}); Object.assign(a[11],{x:0.4,y:0.45}); Object.assign(a[12],{x:0.6,y:0.45});
    Object.assign(a[13],{x:0.38,y:0.6}); Object.assign(a[14],{x:0.62,y:0.6}); Object.assign(a[15],{x:0.37,y:0.72}); Object.assign(a[16],{x:0.63,y:0.72});
    Object.assign(a[23],{x:0.43,y:0.75}); Object.assign(a[24],{x:0.57,y:0.75}); return a; };
  window.__poses = { stand: base(), raise: (()=>{const a=base(); Object.assign(a[16],{x:0.62,y:0.22}); Object.assign(a[14],{x:0.63,y:0.33}); return a;})(),
    clap: (()=>{const a=base(); Object.assign(a[15],{x:0.49,y:0.6}); Object.assign(a[16],{x:0.51,y:0.6}); return a;})(), none:null };
  window.__mode='stand';
  navigator.mediaDevices.getUserMedia = async()=>{ const c=document.createElement('canvas'); c.width=640;c.height=480; const g=c.getContext('2d');
    setInterval(()=>{g.fillStyle='hsl('+(Date.now()/20%360)+',60%,60%)';g.fillRect(0,0,640,480);},33); return c.captureStream(30); };
  window.__fake = { detectForVideo(){ const m = localStorage.getItem('test.mode')||'stand'; return { landmarks: window.__poses[m] ? [window.__poses[m]] : [] }; } };
});
const par = await ctx.newPage(); const kid = await ctx.newPage();
var errs=[]; for (const pg of [par,kid]) { pg.on('pageerror',e=>errs.push(e.message)); pg.on('console',m=>m.type()==='error'&&errs.push(m.text())); }
const mode = (m)=>par.evaluate(m=>localStorage.setItem('test.mode',m), m);
await par.goto(B+'#parent'); await kid.goto(B+'#child');
await mode('stand');
// согласие + тест
await par.check('#agree'); await par.fill('#nick','Айко'); await par.click('#consentBtn');
const ans = {q1:'3',q2:'3',q3:'1',q4:'2',q5:'0',q6:'picture'};
for (const [q,v] of Object.entries(ans)) await par.click(`.q label:has(input[name="${q}"][value="${v}"])`); //await par.click(`.q input[name=${q}][value=${v}] >> xpath=..`);
await par.click('#submitTest');
log('B profile:', (await par.locator('.prof').innerText()).replace(/\n/g,' | '));
log('B disclaimer on profile:', await par.locator('.disclaimer').count());
// задание без проверки камеры заблокировано
await par.click('[data-tab=task]');
log('B assign disabled before cam:', await par.locator('[data-assign=raise]').isDisabled());
await par.bringToFront(); await par.click('[data-tab=camera]'); await par.click('#camStart'); await par.waitForTimeout(2500);
log('B gum:', await par.evaluate(async()=>{try{const st=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:640},height:{ideal:480}}}); st.getTracks().forEach(t=>t.stop()); return 'ok';}catch(e){return e.name+': '+e.message}})); log('B dbg:', JSON.stringify(await par.evaluate(()=>({fake: typeof window.__fake, src: !!document.querySelector('#pv')?.srcObject, checks: document.querySelector('.checks')?.innerText, mode: localStorage.getItem('test.mode')})))); log('B camcheck:', (await par.locator('#camHint').innerText()));

await par.click('[data-tab=task]'); await par.click('[data-assign=raise]');
await kid.bringToFront(); await kid.waitForTimeout(1000); await kid.evaluate(()=>{window.__got=[]; const b=new BroadcastChannel('qadam'); b.onmessage=e=>window.__got.push(e.data);}); await par.evaluate(()=>new BroadcastChannel('qadam').postMessage({key:'ping'})); await kid.waitForTimeout(300); log('B kiddbg', JSON.stringify(await kid.evaluate(()=>({task: localStorage.getItem('qadam.task'), html: document.querySelector('.cmain')?.innerText, hash: location.hash})))); await kid.waitForSelector('#go'); log('B kid ready:', await kid.locator('h1').innerText());
await kid.click('#go'); await kid.waitForSelector('#b-ok', {timeout:8000});
log('B kid task fmt:', await kid.evaluate(()=>JSON.parse(localStorage.getItem('qadam.live')).format), '| instr:', await kid.locator('.instr').innerText());
await kid.setViewportSize({width:1180,height:820}); await kid.waitForTimeout(1200); await kid.screenshot({path:'./child.png'}); log('B parent live:', await par.locator('.live').innerText());
// вне кадра — подсказка
await mode('none'); await kid.waitForTimeout(800);
log('B issue kid:', await kid.locator('.issue').innerText(), '| parent:', (await par.locator('.live').innerText()).replace(/\n/g,' '));
await mode('stand'); await kid.waitForTimeout(400);
// таймаут 10с → "давай ещё раз"
await kid.waitForTimeout(10800);
log('B after 10s live:', (await par.locator('.live').innerText()).replace(/\n/g,' '));
await kid.click('#b-no'); await kid.waitForTimeout(300);
log('B after notUnderstood:', await kid.evaluate(()=>JSON.parse(localStorage.getItem('qadam.live')).format));
await kid.click('#b-no'); await kid.waitForTimeout(300);
log('B after notUnderstood2:', await kid.evaluate(()=>JSON.parse(localStorage.getItem('qadam.live')).format));
await kid.click('#b-no'); await kid.waitForTimeout(800);
log('B help screen:', await kid.locator('.helpnote').innerText().catch(()=>'none'));
log('B parent toast:', await par.locator('.toast').allInnerTexts(), '| live:', (await par.locator('.live').innerText()).replace(/\n/g,' '));
await par.bringToFront(); await par.click('.live [data-ack]'); await kid.bringToFront(); await kid.waitForTimeout(2000);
log('B after ack kid:', await kid.locator('.helpnote').innerText(), '| parent:', (await par.locator('.live').innerText()).replace(/\n/g,' '));
await mode('raise'); await kid.waitForTimeout(800);
log('B kid done:', await kid.locator('.child').innerText());
await kid.waitForTimeout(4000);
log('B kid finish:', await kid.locator('.child').innerText(), '| cam tracks live:', await kid.evaluate(()=>!!document.querySelector('#cv').srcObject));
await kid.click('#fin');
// задание 2: хлопок, сам, первый формат
await mode('stand');
await par.click('[data-tab=task]'); await par.click('[data-assign=clap]');
await kid.bringToFront(); await kid.waitForSelector('#go'); await kid.click('#go'); await kid.waitForSelector('#b-ok');
await kid.waitForTimeout(500); await mode('clap'); await kid.waitForTimeout(800);
log('B clap done:', await kid.locator('.child').innerText());
await par.click('[data-tab=report]');
log('B report:', (await par.locator('.card').innerText()).replace(/\n/g,' | '));
await par.click('[data-tab=notes]');
log('B notes:', (await par.locator('.notes').innerText()).replace(/\n/g,' | '));
// казахский
await par.click('[data-lang=kk]'); await kid.waitForTimeout(300);
log('B kk tab:', await par.locator('.tabs').innerText(), '| kid:', await kid.locator('.child').innerText());
await par.setViewportSize({width:1024,height:768}); await par.click('[data-tab=report]'); await par.screenshot({path:'./parent.png'});
log('errors:', JSON.stringify(errs));
} catch(e) { log('FAIL', e.message.split('\n')[0]); log('errs', JSON.stringify(typeof errs!=='undefined'?errs:[])); }
console.log(out.join('\n'));
await browser.close();