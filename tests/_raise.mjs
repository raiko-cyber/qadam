import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe', args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--use-file-for-fake-video-capture=' + process.argv[2]] });
const p = await (await b.newContext({ viewport:{width:1280,height:800}, permissions:['camera'], serviceWorkers:'block' })).newPage();
await p.goto('http://localhost:4800/'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(500);
await p.click('#demoGo'); await p.waitForTimeout(1000); await p.click('[data-topic=raise]'); await p.waitForTimeout(800);
if (await p.locator('#go').count()) await p.click('#go');
for (let i = 0; i < 8; i++) { await p.waitForTimeout(2500); const l = await p.evaluate(() => JSON.parse(localStorage.getItem('qadam.live')||'{}')); console.log(i, l.phase, l.level ?? '', l.format ?? ''); await p.screenshot({ path: process.argv[3] + 'ra' + i + '.png' }); }
await b.close();