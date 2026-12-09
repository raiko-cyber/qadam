// e2e11: навигация (назад/вперёд/домой/крошки), вход и выход взрослого, история, «нужна помощь» → родителю.
import { chromium } from 'playwright-core';
const B = 'http://localhost:4800/'; const Y4M = process.argv[2]; const D = process.argv[3] || './';
const args = ['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required'];
if (Y4M) args.push('--use-file-for-fake-video-capture=' + Y4M);
const browser = await chromium.launch({ executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe', args });
const out = []; const log = (...a) => out.push(a.join(' ')); const errs = []; const bad = (m) => { errs.push(m); };
const hash = (p) => p.evaluate(() => location.hash);
const crumbs = (p) => p.locator('#nav .crumbs').innerText().then(s => s.replace(/\s+/g, ' ')).catch(() => '—');
try {
  const ctx = await browser.newContext({ viewport:{width:1280,height:800}, permissions:['camera','notifications'], serviceWorkers:'block' });
  const p = await ctx.newPage(); p.on('pageerror', e => bad('page: ' + e.message));
  await p.goto(B); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(400);
  log('home nav hidden:', await p.locator('#nav').isHidden());
  // ---- 1. навигация родителя ----
  await p.click('#demoGo'); await p.waitForTimeout(800);
  await p.goto(B + '#parent'); await p.waitForTimeout(800);
  await (globalThis.adultIn?.(p));
  log('parent crumbs:', await crumbs(p));
  await p.click('[data-tab=report]'); await p.waitForTimeout(400);
  log('after report tab:', await hash(p), '|', await crumbs(p));
  if (await hash(p) !== '#parent/report') bad('tab did not change hash');
  await p.goBack(); await p.waitForTimeout(500);
  const tabOn = await p.locator('[data-tab].on').getAttribute('data-tab');
  log('after back:', await hash(p), 'tab on:', tabOn); if (tabOn === 'report') bad('back did not switch tab');
  await p.click('#navFwd'); await p.waitForTimeout(500);
  log('after forward:', await hash(p), 'tab on:', await p.locator('[data-tab].on').getAttribute('data-tab'));
  if (await p.locator('[data-tab].on').getAttribute('data-tab') !== 'report') bad('forward did not return to report');
  await p.screenshot({ path: D + 'n-parent.png' });
  await p.click('#navHome'); await p.waitForTimeout(800);
  log('home button:', JSON.stringify(await hash(p)), 'nav hidden:', await p.locator('#nav').isHidden());
  // ---- 2. ребёнок: «назад» во время задания спрашивает ----
  await p.goto(B + '#child'); await p.waitForTimeout(1000);
  await p.click('[data-topic=raise]'); await p.waitForTimeout(500); if (await p.locator('#go').count()) await p.click('#go');
  for (let i = 0; i < 30; i++) { await p.waitForTimeout(400); const ph = await p.evaluate(() => JSON.parse(localStorage.getItem('qadam.live') || '{}').phase); if (['check','task'].includes(ph)) break; }
  await p.goBack(); await p.waitForTimeout(600);
  const asked = await p.locator('.exitov:not([hidden])').count();
  log('system back during task → asked:', !!asked, 'hash:', await hash(p)); if (!asked) bad('system back left task without asking');
  await p.screenshot({ path: D + 'n-childback.png' });
  await p.click('#exitNo'); await p.waitForTimeout(300);
  const ph2 = await p.evaluate(() => JSON.parse(localStorage.getItem('qadam.live') || '{}').phase);
  log('"Нет" → still in task:', ph2, 'hash:', await hash(p));
  await p.click('#navBack'); await p.waitForTimeout(300);
  log('nav back → asked:', await p.locator('.exitov:not([hidden])').count() === 1);
  await p.click('#exitYes'); await p.waitForTimeout(3500);
  const rec = await p.evaluate(() => (JSON.parse(localStorage.getItem('qadam.log') || '[]')).slice(-1)[0]);
  log('"Да" → left to:', JSON.stringify(await hash(p)), '| saved:', rec?.result, rec?.endedBy);
  if (!rec || rec.result === 'active') bad('progress not saved on exit');
  if (globalThis.extra) await globalThis.extra(p, ctx, log, bad);
} catch (e) { log('FAIL', e.message); bad(e.message); }
log('errors:', JSON.stringify(errs));
console.log(out.join('\n'));
await browser.close();
