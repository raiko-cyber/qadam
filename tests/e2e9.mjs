// e2e9: закрытые логические дыры — подключение к комнате не затирает данные, списки объединяются,
// демо не уходит на сервер, журнал класса закрыт ключом учителя, «Струны» закрыты до 3 заданий, Range для iPhone.
import { chromium } from 'playwright-core';
const B = 'http://localhost:4800/';
const out = []; const log = (...a) => out.push(a.join(' ')); const errs = []; const bad = (m) => { errs.push(m); };
const code = () => [...Array(6)].map(() => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('');
const post = (u, b) => fetch(B + u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) });
const browser = await chromium.launch({ executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe', headless:true });
{ const _nc = browser.newContext.bind(browser); browser.newContext = async (o) => { const c = await _nc(o); await c.addInitScript(() => { try { sessionStorage.setItem('qadam.adult', '1'); } catch {} }); return c; }; }   // старые тесты: вход взрослого уже выполнен
try {
  // 1) телефон родителя: настоящий профиль и отчёт в комнате
  const R = code();
  const phone = await (await browser.newContext({ serviceWorkers:'block' })).newPage(); phone.on('pageerror', e => bad(e.message));
  await phone.goto(B + '#parent');
  await phone.evaluate((R) => { localStorage.clear();
    localStorage.setItem('qadam.consent', JSON.stringify({ nick:'Алма', ts:1 }));
    localStorage.setItem('qadam.profile', JSON.stringify({ format:'picture', steps:2, ts:1 }));
    localStorage.setItem('qadam.log', JSON.stringify([{ id:'p1', taskId:'raise', result:'done', startedAt:1000, endedAt:2000 }]));
    localStorage.setItem('qadam._room', R); }, R);
  await phone.reload(); await phone.waitForTimeout(3500);
  // 2) планшет: свой (более новый) профиль и своя запись, подключается к той же комнате
  const tab = await (await browser.newContext({ serviceWorkers:'block' })).newPage(); tab.on('pageerror', e => bad(e.message));
  await tab.goto(B + '#child');
  await tab.evaluate((R) => { localStorage.clear(); const now = Date.now();
    localStorage.setItem('qadam.consent', JSON.stringify({ nick:'Планшет', ts:now }));
    localStorage.setItem('qadam.profile', JSON.stringify({ format:'audio', steps:1, ts:now }));
    localStorage.setItem('qadam.log', JSON.stringify([{ id:'t1', taskId:'clap', result:'done', startedAt:3000, endedAt:4000 }]));
    localStorage.setItem('qadam._ts', JSON.stringify({ consent:now, profile:now, log:now }));
    localStorage.setItem('qadam._room', R); }, R);
  await tab.reload(); await tab.waitForTimeout(4000);
  const tabState = await tab.evaluate(() => ({ nick: JSON.parse(localStorage.getItem('qadam.consent')).nick, fmt: JSON.parse(localStorage.getItem('qadam.profile')).format, ids: JSON.parse(localStorage.getItem('qadam.log')).map(r => r.id).sort().join(',') }));
  const phoneState = await phone.evaluate(() => ({ nick: JSON.parse(localStorage.getItem('qadam.consent')).nick, fmt: JSON.parse(localStorage.getItem('qadam.profile')).format, ids: JSON.parse(localStorage.getItem('qadam.log')).map(r => r.id).sort().join(',') }));
  log('join: tablet', JSON.stringify(tabState), '| phone', JSON.stringify(phoneState));
  if (phoneState.nick !== 'Алма' || phoneState.fmt !== 'picture') bad('parent data overwritten on join');
  if (tabState.nick !== 'Алма' || tabState.ids !== 'p1,t1' || phoneState.ids !== 'p1,t1') bad('join did not adopt room data / merge log');
  // 3) устаревший список уведомлений не стирает новые
  const R2 = code();
  await post('api/sync/' + R2, { key:'notes', value:[{ id:'a', ts:2, type:'help', read:false }, { id:'b', ts:1, type:'help', read:false }], ts:1, from:'x', fresh:true });
  const st = await (await post('api/sync/' + R2, { key:'notes', value:[{ id:'b', ts:1, type:'help', read:true }], ts:1, from:'y', fresh:true })).json();
  log('notes merge:', JSON.stringify(st.value?.map(n => n.id + (n.read ? '✓' : ''))));
  if (st.value?.length !== 2) bad('stale notes wiped newer ones');
  // 4) вредный профиль не принимается
  const x = await post('api/sync/' + R2, { key:'profile', value:{ format:'<img src=x onerror=alert(1)>' }, ts:1, from:'z', fresh:true });
  log('xss profile status:', x.status); if (x.status !== 400) bad('xss profile accepted');
  // 5) демо на планшете, подключённом к комнате семьи, не затирает настоящий профиль
  const demo = await (await browser.newContext({ serviceWorkers:'block' })).newPage(); demo.on('pageerror', e => bad(e.message));
  await demo.goto(B); await demo.evaluate((R) => { localStorage.clear(); localStorage.setItem('qadam._room', R); }, R);
  await demo.reload(); await demo.waitForTimeout(800); await demo.click('#demoGo'); await demo.waitForTimeout(3500);
  const afterDemo = await phone.evaluate(() => JSON.parse(localStorage.getItem('qadam.consent')).nick);
  log('demo joined family room → parent nick still:', afterDemo); if (afterDemo !== 'Алма') bad('demo overwrote family consent');
  // 5b) демо-показ: планшет с отстающими на 3 минуты часами всё равно «на связи» у родителя; лимита 3 заданий нет
  const R4 = code();
  const ctxT = await browser.newContext({ serviceWorkers:'block' });
  await ctxT.addInitScript(() => { const real = Date.now; Date.now = () => real() - 180000; });
  const tab2 = await ctxT.newPage(); tab2.on('pageerror', e => bad(e.message));
  await tab2.goto(B); await tab2.evaluate((R) => { localStorage.clear(); localStorage.setItem('qadam._room', R); }, R4); await tab2.reload(); await tab2.waitForTimeout(600);
  await tab2.click('#demoGo'); await tab2.waitForTimeout(2000);
  const par2 = await (await browser.newContext({ serviceWorkers:'block' })).newPage(); par2.on('pageerror', e => bad(e.message));
  await par2.goto(B + '#parent'); await par2.evaluate((R) => { localStorage.clear(); localStorage.setItem('qadam._room', R); }, R4); await par2.reload(); await par2.waitForTimeout(4000);
  const liveTxt = await par2.locator('.live').first().innerText().catch(() => '');
  log('parent sees skewed tablet:', JSON.stringify(liveTxt.slice(0, 80)), '| demo nick on parent:', await par2.evaluate(() => JSON.parse(localStorage.getItem('qadam.consent') || 'null')?.nick));
  if (/нет связи|офлайн|байланыс жоқ|offline/i.test(liveTxt) || !liveTxt) bad('parent shows tablet offline due to clock skew');
  await tab2.evaluate(() => { const now = Date.now(); localStorage.setItem('qadam.log', JSON.stringify([1,2,3,4].map(i => ({ id:'s'+i, taskId:'raise', result:'done', source:'child', startedAt: now - 1000*i, endedAt: now - 500*i })))); });
  await tab2.goto(B + '#child'); await tab2.waitForTimeout(1500);
  log('demo after 4 self-chosen tasks, topics visible:', await tab2.locator('.theme[data-theme] [data-topic]').count());
  if (!(await tab2.locator('.theme[data-theme] [data-topic]').count())) bad('demo blocked by session limit');
  // 5c) Лумик повторяет подсказку голосом не больше 2 раз
  const mctx = await browser.newContext({ serviceWorkers:'block' });
  await mctx.addInitScript(() => { window.__said = []; const o = speechSynthesis.speak.bind(speechSynthesis); speechSynthesis.speak = (u) => { window.__said.push(u.text); return o(u); }; });
  const mp = await mctx.newPage(); await mp.clock.install();
  await mp.goto(B); await mp.evaluate(() => { localStorage.clear(); localStorage.setItem('qadam.consent', JSON.stringify({ nick:'Айко', ts:1 })); });
  await mp.goto(B + '#meet'); await mp.waitForSelector('#mGo'); await mp.click('#mGo'); await mp.clock.runFor(3000);
  const before = await mp.evaluate(() => window.__said.length);
  await mp.clock.runFor(90000); await mp.waitForTimeout(300);
  const said = await mp.evaluate(() => window.__said);
  log('Lumik repeats in 90 s idle:', said.length - before);
  if (said.length - before > 2) bad('Lumik nags more than twice: ' + (said.length - before));
  // 6) журнал класса: без ключа учителя — только задания
  const C = code();
  await post('api/class/' + C + '/meta', { key:'secret1', ts:Date.now(), name:'1А', students:['Ая'], tasks:['raise'], marks:{} });
  await post('api/class/' + C + '/result', { id:'r1', nick:'Ая', taskId:'raise', result:'done' });
  const open = await (await fetch(B + 'api/class/' + C)).json();
  const full = await (await fetch(B + 'api/class/' + C + '?key=secret1')).json();
  const hijack = await post('api/class/' + C + '/meta', { key:'evil', ts:1e15, name:'x', tasks:[] });
  const fake = await post('api/class/' + C + '/result', { id:'r1', nick:'Другой', taskId:'raise', result:'stopped' });
  const after = await (await fetch(B + 'api/class/' + C + '?key=secret1')).json();
  log('class: public results', open.results.length, 'students?', !!open.meta?.students, '| teacher results', full.results.length, '| hijack', hijack.status, '| overwrite kept', after.results[0]?.nick);
  if (open.results.length || open.meta?.students || full.results.length !== 1 || hijack.status !== 403 || after.results[0]?.nick !== 'Ая') bad('class journal not protected');
  // 7) «Струны» закрыты без 3 заданий
  const air = await (await browser.newContext({ serviceWorkers:'block' })).newPage(); air.on('pageerror', e => bad(e.message));
  await air.goto(B); await air.evaluate(() => localStorage.clear());
  await air.goto(B + 'games/air-strings.html'); await air.waitForTimeout(2000);
  const lockedTxt = (await air.locator('#qEnd').innerText()).replace(/\n+/g, ' ');
  log('air without tasks:', await air.locator('#qEnd').isVisible(), lockedTxt);
  if (!(await air.locator('#qEnd').isVisible())) bad('air strings open without tasks');
  // 8) Range для iPhone
  const rg = await fetch(B + 'media/kk/index.json', { headers: { Range: 'bytes=0-9' } });
  log('range:', rg.status, rg.headers.get('content-range')); if (rg.status !== 206) bad('no range support');
} catch (e) { log('FAIL', e.message); process.exitCode = 1; }
log('errors:', JSON.stringify(errs));
console.log(out.join('\n'));
await browser.close();