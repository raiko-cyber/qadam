// e2e6: алфавит — слушать букву, игра «Найди букву» (без ошибок), оба алфавита.
import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe' });
{ const _nc = b.newContext.bind(b); b.newContext = async (o) => { const c = await _nc(o); await c.addInitScript(() => { try { sessionStorage.setItem('qadam.adult', '1'); } catch {} }); return c; }; }   // старые тесты: вход взрослого уже выполнен
const ctx = await b.newContext({viewport:{width:1100,height:900}, serviceWorkers:'block'}); const p = await ctx.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
await p.goto('http://localhost:4800/#abc'); await p.waitForSelector('.abcl');
await p.click('#aAlpha [data-v=kk]'); await p.click('[data-letter="Қ"]'); await p.waitForTimeout(400); 
console.log('bubble kk:', await p.locator('.mbubble').innerText());
await p.click('#aMode [data-v=find]'); await p.waitForTimeout(300);
const tg = await p.locator('.mplay').getAttribute('data-target'); await p.click('.mplay .abcl:not([data-letter="'+tg+'"])'); console.log('wrong:', await p.locator('.mbubble').innerText());
await p.click('.mplay [data-letter="'+tg+'"]'); console.log('right:', await p.locator('.mbubble').innerText()); await p.screenshot({path:'./abc.png'});
await p.click('#aAlpha [data-v=ru]'); await p.click('#aMode [data-v=listen]'); console.log('ru count:', await p.locator('.abcl').count());
await p.click('#aAlpha [data-v=kk]'); console.log('kk count:', await p.locator('.abcl').count());
console.log('errors:', JSON.stringify(errs)); await b.close();