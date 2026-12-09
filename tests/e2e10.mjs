// e2e10: карточки для ребёнка, показ движения во время проверки камеры, кнопки выхода.
import { chromium } from 'playwright-core';
const B = 'http://localhost:4800/'; const Y4M = process.argv[2]; const D = process.argv[3] || './';
const args = ['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required'];
if (Y4M) args.push('--use-file-for-fake-video-capture=' + Y4M);
const browser = await chromium.launch({ executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe', args });
{ const _nc = browser.newContext.bind(browser); browser.newContext = async (o) => { const c = await _nc(o); await c.addInitScript(() => { try { sessionStorage.setItem('qadam.adult', '1'); } catch {} }); return c; }; }   // старые тесты: вход взрослого уже выполнен
const out = []; const log = (...a) => out.push(a.join(' ')); const errs = []; const bad = (m) => errs.push(m);
try {
  const ctx = await browser.newContext({ viewport:{width:1280,height:800}, permissions:['camera'], serviceWorkers:'block' });
  await ctx.addInitScript(() => { window.__said = []; const o = speechSynthesis.speak.bind(speechSynthesis); speechSynthesis.speak = (u) => { window.__said.push(u.text); return o(u); }; });
  const kid = await ctx.newPage(); kid.on('pageerror', e => bad(e.message));
  await kid.goto(B); await kid.evaluate(() => localStorage.clear()); await kid.reload(); await kid.waitForTimeout(500);
  await kid.click('#demoGo'); await kid.waitForTimeout(1200);
  log('child header buttons:', await kid.locator('#cardsBtn').count(), await kid.locator('#exitBtn').count(), '| cards entry:', await kid.locator('#cardsGo').count());
  await kid.screenshot({ path: D + 'c-idle.png' });
  // карточки поверх экрана
  await kid.click('#cardsBtn'); await kid.waitForSelector('.cardsov:not([hidden]) .pcard');
  await kid.click('[data-card=yes]'); await kid.waitForTimeout(400);
  log('said strip:', await kid.locator('.cards-said .cs-t').innerText());
  await kid.click('[data-group=want]'); await kid.click('[data-card=toilet]'); await kid.waitForTimeout(500);
  const notes = await kid.evaluate(() => JSON.parse(localStorage.getItem('qadam.notes') || '[]').map(n => n.reason));
  log('alert note:', JSON.stringify(notes)); if (!notes.includes('card:toilet')) bad('toilet card did not alert parent');
  await kid.screenshot({ path: D + 'c-cards.png' });
  await kid.click('#cardsClose'); await kid.waitForTimeout(300);
  log('cards closed:', await kid.locator('.cardsov').isHidden());
  // родитель видит сигнал карточки
  const par = await ctx.newPage(); par.on('pageerror', e => bad(e.message));
  await par.goto(B + '#parent'); await par.click('[data-tab=notes]').catch(()=>{}); await par.waitForTimeout(800);
  const ptxt = await par.locator('body').innerText();
  log('parent sees card:', /карточку/.test(ptxt)); if (!/карточку/.test(ptxt)) bad('parent does not show card note');
  await par.close();
  // задание: во время проверки камеры Лумик уже показывает движение
  await kid.click('[data-topic=raise]'); await kid.waitForTimeout(600); if (await kid.locator('#go').count()) await kid.click('#go');
  await kid.waitForSelector('.demo-cap', { timeout: 15000 }).catch(() => bad('no demo caption in check phase'));
  log('check phase demo:', await kid.locator('.demo-cap').innerText().catch(() => '—'), '| animated:', await kid.locator('.demo-body .figure.still').count() === 0);
  await kid.screenshot({ path: D + 'c-check.png' });
  // если ребёнок есть в кадре, но не идеально — через ~6 с начинается задание
  let ph = ''; for (let i = 0; i < 20; i++) { await kid.waitForTimeout(500); ph = await kid.evaluate(() => JSON.parse(localStorage.getItem('qadam.live') || '{}').phase); if (ph !== 'check') break; }
  log('phase after check:', ph);
  // выход посреди задания
  await kid.click('#exitBtn'); await kid.waitForSelector('.exitov:not([hidden])'); await kid.screenshot({ path: D + 'c-exitq.png' });
  await kid.click('#exitYes'); await kid.waitForTimeout(800); await kid.screenshot({ path: D + 'c-bye.png' });
  await kid.waitForTimeout(2600);
  log('after exit hash:', JSON.stringify(await kid.evaluate(() => location.hash)), '| camera stopped:', await kid.evaluate(() => !document.querySelector('video')?.srcObject?.active));
  // финальный экран: «Ещё задание» и «Выход»
  await kid.goto(B + '#child'); await kid.waitForTimeout(1000);
  const s1 = await kid.evaluate(() => JSON.parse(localStorage.getItem('qadam.task') || 'null')?.status);
  log('task status after exit:', s1);
} catch (e) { log('FAIL', e.message); process.exitCode = 1; }
log('errors:', JSON.stringify(errs));
console.log(out.join('\n'));
await browser.close();