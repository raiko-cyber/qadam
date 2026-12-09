// e2e9: закрытые логические дыры — подключение к комнате не затирает данные, списки объединяются,
// демо не уходит на сервер, журнал класса закрыт ключом учителя, «Струны» закрыты до 3 заданий, Range для iPhone.
import { chromium } from 'playwright-core';
const B = 'http://localhost:4800/';
const out = []; const log = (...a) => out.push(a.join(' ')); const errs = []; const bad = (m) => { errs.push(m); };
const code = () => [...Array(6)].map(() => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('');
const post = (u, b) => fetch(B + u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) });
const browser = await chromium.launch({ executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe', headless:true });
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
  // 5) демо не уходит на сервер
  const R3 = code();
  const demo = await (await browser.newContext({ serviceWorkers:'block' })).newPage();
  await demo.goto(B); await demo.evaluate((R) => { localStorage.clear(); localStorage.setItem('qadam._room', R); }, R3);
  await demo.reload(); await demo.waitForTimeout(800); await demo.click('#demoGo'); await demo.waitForTimeout(2500);
  const snap = await demo.evaluate(async (R) => { const ctl = new AbortController(); const r = await fetch('api/sync/' + R + '/events', { signal: ctl.signal }); const rd = r.body.getReader(); const t = setTimeout(() => ctl.abort(), 1200); let s = ''; try { for (;;) { const { value, done } = await rd.read(); if (done) break; s += new TextDecoder().decode(value); } } catch {} clearTimeout(t); return s; }, R3);
  log('demo synced keys:', JSON.stringify([...snap.matchAll(/"key":"(\w+)"/g)].map(m => m[1])));
  if (/"key":"(consent|profile)"/.test(snap)) bad('demo data pushed to room');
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
