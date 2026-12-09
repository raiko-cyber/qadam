// e2e7: «Воздушные струны» как игра-награда: грузится только с нашего сервера, закрыта до 3 заданий, через 2 минуты мягко заканчивается.
import { chromium } from 'playwright-core';
const B = 'http://localhost:4800/';
const browser = await chromium.launch({ executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe', headless:true,
  args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required'] });
{ const _nc = browser.newContext.bind(browser); browser.newContext = async (o) => { const c = await _nc(o); await c.addInitScript(() => { try { sessionStorage.setItem('qadam.adult', '1'); } catch {} }); return c; }; }   // старые тесты: вход взрослого уже выполнен
const out = []; const log = (...a) => out.push(a.join(' ')); const errs = [];
try {
  const ctx = await browser.newContext({ permissions:['camera'], serviceWorkers:'block', viewport:{ width:1100, height:800 } });
  const ext = [];
  ctx.on('request', (r) => { const u = new URL(r.url()); if (u.origin !== new URL(B).origin) ext.push(u.host); });
  const kid = await ctx.newPage(); kid.on('pageerror', e => errs.push(e.message));
  await kid.goto(B + '#child');
  await kid.evaluate(() => { localStorage.clear(); localStorage.setItem('qadam.consent', JSON.stringify({ nick:'Айко', ts:1 })); });
  await kid.reload(); await kid.waitForSelector('.air-go');
  log('locked card:', await kid.locator('.air-go').innerText(), '| link?', await kid.locator('a.air-go').count());
  await kid.evaluate(() => { const now = Date.now(); localStorage.setItem('qadam.log', JSON.stringify([1,2,3].map(i => ({ id:'t'+i, taskId:'raise', result:'done', startedAt: now - 60000, endedAt: now - 1000*i, source:'parent' })))); });
  await kid.reload(); await kid.waitForSelector('a.air-go');
  log('unlocked:', await kid.locator('a.air-go').innerText());
  const g = await ctx.newPage(); g.on('pageerror', e => errs.push(e.message)); g.on('console', m => m.type()==='error' && errs.push(m.text()));
  await g.clock.install();
  await g.goto(B + 'games/air-strings.html');
  log('credit:', await g.locator('.qcredit').innerText(), '| back:', await g.locator('#qBack').getAttribute('href'));
  log('volume:', await g.evaluate(() => QADAM_VOLUME));
  await g.click('#go');
  await g.clock.runFor(15000);
  await g.waitForTimeout(8000);
  log('status after camera:', JSON.stringify(await g.locator('#status').innerText()), '| hud shown:', await g.locator('#hud').isVisible());
  log('end hidden before 2 min:', !(await g.locator('#qEnd').isVisible()));
  await g.clock.runFor(110000); await g.waitForTimeout(500);
  log('end visible after 2 min:', await g.locator('#qEnd').isVisible(), '|', (await g.locator('#qEnd').innerText()).replace(/\n/g, ' '));
  await g.screenshot({ path: './air-end.png' });
  log('external hosts:', JSON.stringify([...new Set(ext)]));
} catch (e) { log('FAIL', e.message); process.exitCode = 1; }
log('errors:', JSON.stringify(errs.slice(0, 5)));
console.log(out.join('\n'));
await browser.close();