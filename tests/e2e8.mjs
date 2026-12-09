// e2e8: казахская озвучка — при казахском языке звучат записанные mp3 (голос ISSAI), а не русский синтез.
import { chromium } from 'playwright-core';
const B = 'http://localhost:4800/';
const browser = await chromium.launch({ executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe', headless:true, args:['--autoplay-policy=no-user-gesture-required'] });
{ const _nc = browser.newContext.bind(browser); browser.newContext = async (o) => { const c = await _nc(o); await c.addInitScript(() => { try { sessionStorage.setItem('qadam.adult', '1'); } catch {} }); return c; }; }   // старые тесты: вход взрослого уже выполнен
const out = []; const log = (...a) => out.push(a.join(' ')); const errs = [];
try {
  const ctx = await browser.newContext({ serviceWorkers:'block' });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
  const mp3 = []; p.on('response', r => { if (r.url().includes('/media/kk/') && r.url().endsWith('.mp3')) mp3.push(r.status()); });
  await p.addInitScript(() => {           // считаем, сколько раз включался русский синтез
    window.__tts = []; const orig = speechSynthesis.speak.bind(speechSynthesis);
    speechSynthesis.speak = (u) => { window.__tts.push(u.lang + ':' + u.text); return orig(u); };
  });
  await p.goto(B + '#child');
  await p.evaluate(() => { localStorage.clear(); localStorage.setItem('qadam.lang', '"kk"'); localStorage.setItem('qadam.consent', JSON.stringify({ nick:'Айко', ts:1 })); });
  await p.goto(B + '#meet'); await p.waitForSelector('#mGo'); await p.waitForTimeout(1500);
  log('meet intro:', await p.locator('.mbubble').innerText());
  await p.click('#mGo'); await p.waitForTimeout(1500);
  await p.goto(B + '#abc'); await p.waitForSelector('.abcl'); await p.click('#aAlpha [data-v=kk]'); await p.click('[data-letter="Ә"]'); await p.waitForTimeout(1500);
  log('abc bubble:', (await p.locator('.mbubble').innerText()).replace(/\n/g, ' '));
  log('kk mp3 responses:', JSON.stringify(mp3));
  log('russian tts used:', JSON.stringify(await p.evaluate(() => window.__tts)));
} catch (e) { log('FAIL', e.message); process.exitCode = 1; }
log('errors:', JSON.stringify(errs.slice(0, 5)));
console.log(out.join('\n'));
await browser.close();