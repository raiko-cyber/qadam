import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe', args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'] });
const D = process.argv[2];
for (const [n, vp] of Object.entries({ phone:{width:390,height:844}, laptop:{width:1440,height:860} })) {
  const ctx = await b.newContext({ viewport: vp, isMobile: n==='phone', hasTouch: n==='phone', permissions:['camera'], serviceWorkers:'block' });
  const p = await ctx.newPage();
  await p.goto('http://localhost:4800/'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(800);
  await p.screenshot({ path: D + n + '-home.png' });
  await p.click('#demoGo'); await p.waitForTimeout(1500); await p.screenshot({ path: D + n + '-child.png' });
  const w = await p.evaluate(() => document.documentElement.scrollWidth); console.log(n, 'child scrollWidth', w);
  await p.goto('http://localhost:4800/#meet'); await p.waitForTimeout(1200); await p.click('#mGo'); await p.waitForTimeout(1200); await p.screenshot({ path: D + n + '-meet.png' });
  console.log(n, 'meet scrollWidth', await p.evaluate(() => document.documentElement.scrollWidth));
  await p.goto('http://localhost:4800/#abc'); await p.waitForTimeout(1200); await p.screenshot({ path: D + n + '-abc.png' });
  console.log(n, 'abc scrollWidth', await p.evaluate(() => document.documentElement.scrollWidth));
  await p.goto('http://localhost:4800/#child'); await p.waitForTimeout(1000); await p.click('[data-topic=raise]'); await p.waitForTimeout(4000);
  await p.screenshot({ path: D + n + '-task.png' });
  console.log(n, 'task scrollWidth', await p.evaluate(() => document.documentElement.scrollWidth));
  await p.goto('http://localhost:4800/#parent'); await p.waitForTimeout(1200); await p.screenshot({ path: D + n + '-parent.png' });
  console.log(n, 'parent scrollWidth', await p.evaluate(() => document.documentElement.scrollWidth));
  await ctx.close();
}
await b.close();