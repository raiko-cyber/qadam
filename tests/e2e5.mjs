// e2e5: ребёнок проходит игру-знакомство с Лумиком, родитель видит диаграмму профиля.
import { chromium } from 'playwright-core';
const B = 'http://localhost:4800/';
const browser = await chromium.launch({ executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe', headless:true, args:['--autoplay-policy=no-user-gesture-required'] });
{ const _nc = browser.newContext.bind(browser); browser.newContext = async (o) => { const c = await _nc(o); await c.addInitScript(() => { try { sessionStorage.setItem('qadam.adult', '1'); } catch {} }); return c; }; }   // старые тесты: вход взрослого уже выполнен
const out = []; const log = (...a) => out.push(a.join(' '));
const errs = [];
try {
  const ctx = await browser.newContext({ serviceWorkers:'block', viewport:{ width:1100, height:900 } });
  const kid = await ctx.newPage();
  kid.on('pageerror', e => errs.push(e.message)); kid.on('console', m => m.type()==='error' && errs.push(m.text()));
  await kid.goto(B + '#child');
  await kid.evaluate(() => { localStorage.clear(); localStorage.setItem('qadam.consent', JSON.stringify({ nick:'Айко', ts:1 })); });
  await kid.goto(B + '#meet'); await kid.waitForSelector('#mGo');
  log('intro:', await kid.locator('.mbubble').innerText());
  const target = (v) => kid.waitForFunction((v) => document.querySelector('.mplay')?.dataset.target === v, v);
  const next = async () => { await kid.waitForSelector('#mNext'); await kid.click('#mNext'); };
  await kid.click('#mGo');
  await kid.click('[data-opt=car]'); await next();                         // рюкзак
  await kid.click('[data-opt=sky]'); await next();                         // домик
  await kid.click('[data-opt=quiet]'); await next();                       // музыка
  for (const it of ['apple', 'ball', 'cat']) {                             // принеси предмет: картинка, голос, текст
    await target(it);
    if (it === 'cat') { await kid.click('.mplay .mitem:not([data-item=cat])'); }            // «не тот» предмет — не ошибка, просто повтор
    await kid.click('[data-item=' + it + ']'); await kid.waitForTimeout(300);
  }
  await next();
  for (const seq of [['star'], ['moon','star'], ['cloud','sun','moon']]) { // шаги
    await target(seq.join(','));
    for (const s of seq) await kid.click('.mplay [data-item=' + s + ']');
    await kid.waitForTimeout(300);
  }
  await next();
  await kid.waitForSelector('[data-opt=forest]'); log('rain board:', (await kid.locator('.mplay').innerText()).replace(/\n/g, ' '));
  await kid.click('#mRest'); log('rest visible:', await kid.locator('.restov').isVisible()); await kid.click('#mBack');
  await kid.click('[data-opt=forest]'); await next();                      // дождь
  await target('bug'); await kid.click('[data-item=bug]');                 // найди: спокойная
  await kid.waitForSelector('.mplay.busy'); await kid.click('.mplay.busy [data-item=bug]'); await next();   // насыщенная
  for (const f of ['happy', 'sad', 'sad']) { await kid.waitForSelector('[data-opt=' + f + ']:not(.picked)'); await kid.click('[data-opt=' + f + ']'); await kid.waitForTimeout(1700); }
  await next();
  await kid.waitForSelector('[data-opt=pull]');                            // застрял
  for (let i = 0; i < 3; i++) await kid.click('[data-opt=pull]');
  log('stuck hint:', await kid.locator('.mbubble').innerText());
  await kid.click('[data-opt=call]'); await next();
  await kid.waitForSelector('[data-opt=good]'); await kid.click('[data-opt=good]');   // как ты сейчас
  await kid.waitForSelector('#mHome');
  log('finish:', await kid.locator('.mbubble').innerText(), '| path:', await kid.locator('.stone.done').count() + '/10');
  const meet = await kid.evaluate(() => JSON.parse(localStorage.getItem('qadam.meet')));
  log('saved games:', Object.keys(meet.games).join(','), '| fetch tries:', meet.games.fetch.text.tries, '| steps held:', meet.games.steps.held, '| rain:', meet.games.rain.reaction, '| bunny:', meet.games.bunny.matches, '| stuck:', JSON.stringify(meet.games.stuck));
  // родитель
  const par = await ctx.newPage();
  par.on('pageerror', e => errs.push(e.message)); par.on('console', m => m.type()==='error' && errs.push(m.text()));
  await par.goto(B + '#parent'); await par.click('[data-tab=profile]');
  await par.waitForSelector('#meetCard svg.radar');
  log('radar polygon:', await par.locator('#meetCard .r-game').count(), '| dots:', await par.locator('#meetCard .r-dot').count(), '| gray axes:', await par.locator('#meetCard .r-axis.r-none').count());
  log('list:', (await par.locator('#meetCard .rlist').innerText()).replace(/\n/g, ' | '));
  log('likes:', (await par.locator('#meetCard .likes').innerText()).replace(/\n/g, ' | '));
  log('helps:', (await par.locator('#meetCard .helps').innerText()).replace(/\n/g, ' | '));
  log('disclaimer:', await par.locator('#meetCard .disclaimer').innerText());
  await par.click('#meetApply'); await par.waitForTimeout(500);
  log('profile after apply:', JSON.stringify(await par.evaluate(() => { const p = JSON.parse(localStorage.getItem('qadam.profile')); return { format: p.format, steps: p.steps, quiet: p.quiet, warnChanges: p.warnChanges, source: p.source }; })));
  // частично пройденная игра: оси серые
  await par.evaluate(() => { const m = JSON.parse(localStorage.getItem('qadam.meet')); delete m.games.bunny; delete m.games.stuck; localStorage.setItem('qadam.meet', JSON.stringify(m)); });
  await par.reload(); await par.click('[data-tab=profile]'); await par.waitForSelector('#meetCard svg.radar');
  log('partial: gray axes:', await par.locator('#meetCard .r-axis.r-none').count(), '| nodata labels:', await par.locator('#meetCard .r-label .r-nd').count());
  // вредные данные не выполняются как код
  await par.evaluate(() => { const m = JSON.parse(localStorage.getItem('qadam.meet')); m.games.backpack.choice = '<img src=x onerror="window.__x=1">'; m.left = { game: '<b>x</b>' }; localStorage.setItem('qadam.meet', JSON.stringify(m)); });
  await par.reload(); await par.click('[data-tab=profile]'); await par.waitForSelector('#meetCard svg.radar'); await par.waitForTimeout(300);
  log('xss executed:', await par.evaluate(() => !!window.__x), '| img in card:', await par.locator('#meetCard img').count());
  await par.screenshot({ path: './meet-parent.png', fullPage: true });
} catch (e) { log('FAIL', e.message); process.exitCode = 1; }
log('errors:', JSON.stringify(errs.slice(0, 5)));
console.log(out.join('\n'));
await browser.close();