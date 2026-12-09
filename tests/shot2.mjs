import { chromium } from 'playwright-core';
const [,, out] = process.argv;
const b = await chromium.launch({ executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe' });
const p = await b.newPage({viewport:{width:1200,height:900}}); await p.goto('http://localhost:4800/#child');
await p.evaluate(()=>{localStorage.setItem('qadam.consent','{"nick":"Айко"}');localStorage.setItem('qadam.stars','3');});
await p.reload(); await p.waitForTimeout(1200); await p.screenshot({path: out}); await b.close();