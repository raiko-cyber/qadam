import { chromium } from 'playwright-core';
const [,, url, out, w, h] = process.argv;
const b = await chromium.launch({ executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe' });
const p = await b.newPage({viewport:{width:+w||800,height:+h||600}}); await p.goto(url); await p.waitForTimeout(1200);
await p.screenshot({path: out, omitBackground: true}); await b.close();