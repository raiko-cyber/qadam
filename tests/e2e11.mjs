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
  // вход взрослого: на этом устройстве открывали экран ребёнка → нужен вход
  const gate1 = await p.locator('#gate').count();
  log('gate shown after child screen:', !!gate1); if (!gate1) bad('no adult gate on child device');
  await p.locator('.holdbtn').hover(); await p.mouse.down(); await p.waitForTimeout(800); await p.mouse.up(); await p.waitForTimeout(300);
  log('short press keeps gate:', await p.locator('#gate').count() === 1);
  await p.mouse.down(); await p.waitForTimeout(2300); await p.mouse.up(); await p.waitForTimeout(600);
  log('hold 2 s opens parent:', await p.locator('.parent .tabs').count() === 1);
  await p.screenshot({ path: D + 'n-gate-after.png' });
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
  // ---- пин-код и «Выйти» ----
  await p.goto(B + '#parent/settings'); await p.waitForTimeout(800);
  await p.fill('#pinNew', '2580'); await p.click('#pinSave'); await p.waitForTimeout(300);
  await p.click('#logoutBtn'); await p.click('#confirmYes'); await p.waitForTimeout(1200);
  log('after logout:', JSON.stringify(await hash(p)), '| data kept:', await p.evaluate(() => !!localStorage.getItem('qadam.consent')));
  await p.goto(B + '#parent'); await p.waitForTimeout(800);
  log('pin pad shown:', await p.locator('.pinpad').count() === 1);
  for (const d of '1111') await p.click('[data-key="' + d + '"]');
  await p.waitForTimeout(300); log('wrong pin:', await p.locator('.pin-msg').innerText());
  await p.screenshot({ path: D + 'n-pin.png' });
  for (const d of '2580') await p.click('[data-key="' + d + '"]');
  await p.waitForTimeout(800); const inP = await p.locator('.parent .tabs').count() === 1;
  log('right pin opens parent:', inP); if (!inP) bad('pin did not open parent');
  await p.goto(B + '#teacher'); await p.waitForTimeout(600);
  log('teacher also gated (child device):', await p.locator('#gate').count() === 1);
  // ---- «Нужна помощь» с планшета доходит до телефона родителя ----
  const R = Array.from({ length: 6 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('');
  const unlock = async (c) => { await c.addInitScript(() => { try { sessionStorage.setItem('qadam.adult', '1'); } catch {} }); return c; };
  const phone = await (await unlock(await browser.newContext({ serviceWorkers:'block', viewport:{ width:390, height:844 } }))).newPage(); phone.on('pageerror', e => bad('phone: ' + e.message));
  await phone.goto(B + '#parent');
  await phone.evaluate((R) => { localStorage.clear(); localStorage.setItem('qadam.consent', JSON.stringify({ nick:'Алма', ts:1 }));
    localStorage.setItem('qadam.profile', JSON.stringify({ format:'mixed', steps:1, quiet:true, ts:1 })); localStorage.setItem('qadam._room', R); }, R);
  await phone.reload(); await phone.waitForTimeout(2500);
  log('auto permission request:', await phone.evaluate(() => Notification.permission), '(must stay "default")');
  const tab = await (await browser.newContext({ serviceWorkers:'block', permissions:['camera'] })).newPage(); tab.on('pageerror', e => bad('tab: ' + e.message));
  await tab.goto(B + '#child'); await tab.evaluate((R) => { localStorage.clear(); localStorage.setItem('qadam._room', R); }, R);
  await tab.reload(); await tab.waitForTimeout(3500);
  await tab.click('[data-topic=clap]'); await tab.waitForTimeout(500); if (await tab.locator('#go').count()) await tab.click('#go');
  await tab.waitForSelector('#b-help', { timeout: 20000 });
  await tab.click('#b-help'); 
  let got = false; for (let i = 0; i < 20 && !got; i++) { await phone.waitForTimeout(500); got = await phone.locator('.toast.help').count() > 0; }
  log('help reached phone:', got, '| bell:', await phone.locator('#bellBtn .bell-count').innerText().catch(() => '0'));
  if (!got) bad('help did not reach parent phone');
  await phone.click('#bellBtn'); await phone.waitForTimeout(500);
  const first = await phone.locator('.notes li').first().getAttribute('class');
  log('help is first in list:', first); if (!/help/.test(first || '')) bad('help not on top');
  await phone.screenshot({ path: D + 'n-notes.png', fullPage: true });
  await phone.click('#quietOn'); await phone.waitForTimeout(200);
  log('quiet hours saved:', await phone.evaluate(() => localStorage.getItem('qadam.quietHours')));
  await phone.click('#clearNotes'); await phone.click('#confirmYes'); await phone.waitForTimeout(500);
  log('cleared:', await phone.locator('.notes li').count() === 0);
  // ---- офлайн: плашка и очередь ----
  await phone.goto(B + '#parent/settings'); await phone.waitForTimeout(1000);
  await phone.context().setOffline(true); await phone.waitForTimeout(500);
  log('offline bar:', await phone.locator('#netbar').isVisible() ? await phone.locator('#netbar').innerText() : 'hidden');
  await phone.fill('#nickEdit', 'Офлайн'); await phone.click('#nickSave'); await phone.waitForTimeout(800);
  log('queued while offline:', await phone.evaluate(() => localStorage.getItem('qadam._dirty')));
  await phone.context().setOffline(false);
  let synced = false; for (let i = 0; i < 30 && !synced; i++) { await phone.waitForTimeout(500); synced = await tab.evaluate(() => JSON.parse(localStorage.getItem('qadam.consent') || 'null')?.nick === 'Офлайн'); }
  log('sent after reconnect:', synced, '| bar:', await phone.locator('#netbar').innerText().catch(() => ''));
  if (!synced) bad('offline change was not sent after reconnect');
  // ---- настройки: размер текста, имя ребёнка, удалить всё (и на сервере) ----
  await phone.goto(B + '#parent/settings'); await phone.waitForTimeout(800);
  await phone.click('[data-set="text:xl"]'); await phone.waitForTimeout(300);
  log('text size:', await phone.evaluate(() => document.documentElement.dataset.text + ' ' + getComputedStyle(document.documentElement).fontSize));
  await phone.fill('#nickEdit', '<b>Тимур</b>'); await phone.click('#nickSave'); await phone.waitForTimeout(1500);
  log('nick on tablet:', await tab.evaluate(() => JSON.parse(localStorage.getItem('qadam.consent') || 'null')?.nick), '| rendered as text:', await phone.locator('.phead b, .pmain h2 b').count() === 0);
  await phone.screenshot({ path: D + 'n-settings.png', fullPage: true });
  log('tablet has profile before wipe:', await tab.evaluate(() => !!localStorage.getItem('qadam.profile')));
  await phone.click('#wipeAll'); await phone.click('#confirmYes'); await phone.waitForTimeout(2500);
  const wiped = await tab.evaluate(() => ({ profile: localStorage.getItem('qadam.profile'), log: localStorage.getItem('qadam.log'), consent: localStorage.getItem('qadam.consent') }));
  log('after wipe on tablet:', JSON.stringify(wiped));
  if (wiped.profile && wiped.profile !== 'null') bad('wipe did not reach the other device');
  // новое устройство в той же комнате не получает старые данные с сервера
  const fresh = await (await browser.newContext({ serviceWorkers:'block' })).newPage();
  await fresh.goto(B); await fresh.evaluate((R) => { localStorage.clear(); localStorage.setItem('qadam._room', R); }, R); await fresh.reload(); await fresh.waitForTimeout(2500);
  log('server copy after wipe:', await fresh.evaluate(() => localStorage.getItem('qadam.consent') + ' ' + localStorage.getItem('qadam.notes')));
  // ---- история ----
  const hp = await (await unlock(await browser.newContext({ serviceWorkers:'block', viewport:{ width:1100, height:900 } }))).newPage(); hp.on('pageerror', e => bad('hist: ' + e.message));
  await hp.goto(B + '#parent/history');
  await hp.evaluate(() => { localStorage.clear(); const D = 864e5, now = Date.now();
    localStorage.setItem('qadam.consent', JSON.stringify({ nick:'Алма', ts:1 })); localStorage.setItem('qadam.profile', JSON.stringify({ format:'mixed', steps:1, ts:1 }));
    localStorage.setItem('qadam.log', JSON.stringify([
      { id:'a', taskId:'clap', result:'done', level:0, format:'mixed', formatsTried:['mixed'], startedAt:now - 60000, endedAt:now - 50000 },
      { id:'b', taskId:'wave', result:'done', level:1, format:'slow', formatsTried:['mixed','slow'], startedAt:now - D - 60000, endedAt:now - D },
      { id:'c', taskId:'raise', result:'done_help', format:'mixed', startedAt:now - 3 * D, endedAt:now - 3 * D + 9000 },
      { id:'d', taskId:'clap', result:'stopped', startedAt:now - 20 * D, endedAt:now - 20 * D + 5000 },
      { id:'e', taskId:'raise', result:'done', level:0, format:'<img src=x onerror=alert(1)>', startedAt:now - 2 * D, endedAt:now - 2 * D } ])); });
  await hp.reload(); await hp.waitForTimeout(1200);
  const days = await hp.locator('.hist-day').allInnerTexts();
  log('history days (week):', JSON.stringify(days));
  if (days[0] !== 'Сегодня' || days[1] !== 'Вчера') bad('day labels wrong');
  const items = await hp.locator('.hist-item').allInnerTexts();
  log('items:', items.map(s => s.replace(/\s+/g, ' ')).join(' | '));
  log('xss safe:', await hp.locator('.hist img').count() === 0);
  await hp.click('[data-period=month]'); await hp.waitForTimeout(200);
  log('month items:', await hp.locator('.hist-item').count());
  await hp.selectOption('#histTask', 'raise'); await hp.waitForTimeout(200);
  log('raise only:', await hp.locator('.hist-item').count());
  await hp.screenshot({ path: D + 'n-history.png', fullPage: true });
  // ученик: «Мои шаги»
  await hp.goto(B + '#child'); await hp.waitForTimeout(1000);
  await hp.click('#stepsGo'); await hp.waitForTimeout(600);
  const fl = await hp.locator('.stepsov .sfly').count();
  log('child steps fireflies:', fl, '| digits shown:', /\d/.test(await hp.locator('.stepsov').innerText()));
  if (fl !== 4) bad('steps fireflies count');
  await hp.screenshot({ path: D + 'n-steps.png' });
  await hp.click('#stepsClose');
  // учитель: история класса и ученика
  await hp.goto(B + '#teacher'); await hp.waitForTimeout(1500);
  await hp.evaluate(() => { const now = Date.now();
    localStorage.setItem('qadam.teacher', JSON.stringify({ code:'TSTHIS', key:'k'.repeat(32), name:'Группа', students:['Аян','Мира'], tasks:[], marks:{}, ts:now }));
    localStorage.setItem('qadam.teacherResults', JSON.stringify([
      { id:'r1', nick:'Аян', taskId:'clap', result:'done', level:0, format:'picture', startedAt:now - 9000, endedAt:now - 5000 },
      { id:'r2', nick:'Мира', taskId:'wave', result:'done_help', format:'mixed', startedAt:now - 8000, endedAt:now - 4000 } ])); });
  await hp.goto(B + '#teacher/history'); await hp.reload(); await hp.waitForTimeout(1500);
  log('class history items:', await hp.locator('#tHist .hist-item').count(), '| crumbs:', await crumbs(hp));
  await hp.click('#tHist [data-hist="Мира"]'); await hp.waitForTimeout(600);
  log('student view:', decodeURIComponent(await hash(hp)), '| items:', await hp.locator('#tHist .hist-item').count(), '| crumbs:', await crumbs(hp));
  await hp.screenshot({ path: D + 'n-thist.png' });
  await hp.goBack(); await hp.waitForTimeout(600);
  log('back to class history:', await hash(hp));
  if (globalThis.extra) await globalThis.extra(p, ctx, log, bad);
} catch (e) { log('FAIL', e.message); bad(e.message); }
log('errors:', JSON.stringify(errs));
console.log(out.join('\n'));
await browser.close();