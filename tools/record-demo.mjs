// Запись запасного видео демо: node tools/record-demo.mjs <камера.y4m> <папка>/  (нужен запущенный serve.mjs)
// Камера: ffmpeg -stream_loop 3 -i media/wave.mp4 -vf scale=640:360,fps=15 -t 24 -pix_fmt yuv420p wave.y4m
import { chromium } from 'playwright-core';
const [,, Y4M, DIR] = process.argv; const B = 'http://localhost:4800/';
const b = await chromium.launch({ executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe', args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--use-file-for-fake-video-capture=' + Y4M] });
const R = [...Array(6)].map(() => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random()*32)]).join('');
const tctx = await b.newContext({ viewport:{width:1280,height:800}, permissions:['camera'], serviceWorkers:'block', recordVideo:{ dir: DIR + 'tab', size:{width:1280,height:800} } });
const pctx = await b.newContext({ viewport:{width:390,height:800}, isMobile:true, hasTouch:true, serviceWorkers:'block', recordVideo:{ dir: DIR + 'phone', size:{width:390,height:800} } });
const T = await tctx.newPage(), P = await pctx.newPage();
const cap = (pg, text) => pg.evaluate((text) => { let d = document.getElementById('__cap'); if (!d) { d = document.createElement('div'); d.id='__cap'; d.style.cssText='position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:99999;background:rgba(42,36,97,.92);color:#FFF4DC;font:700 20px Nunito,system-ui,sans-serif;padding:10px 20px;border-radius:16px;max-width:92%;text-align:center;box-shadow:0 6px 20px #0005;pointer-events:none'; document.body.append(d); } d.textContent = text; }, text).catch(()=>{});
const w = (ms) => T.waitForTimeout(ms);
for (const [pg, h] of [[T, ''], [P, '#parent']]) { await pg.goto(B + h); await pg.evaluate((R) => { localStorage.clear(); localStorage.setItem('qadam._room', R); }, R); }
await T.reload(); await P.reload(); await w(1200);
await cap(T, 'Қадам: задания для детей с РАС. Вход без регистрации — одна кнопка'); await cap(P, 'Телефон родителя');
await w(4000);
await T.click('#demoGo'); await w(1500);
await cap(T, 'Ребёнок выбирает задание: «Помахать рукой»'); await P.reload(); await w(2000); await cap(P, 'Родитель видит, что делает ребёнок');
await w(2500);
await T.click('[data-topic=wave]'); await w(1500); if (await T.locator('#go').count()) await T.click('#go');
await cap(T, 'Лумик показывает, ребёнок повторяет. Камера проверяет движение прямо на планшете — видео никуда не уходит');
await cap(P, 'Статус задания — в реальном времени');
for (let i = 0; i < 30; i++) { await w(500); const ph = await T.evaluate(() => JSON.parse(localStorage.getItem('qadam.live')||'{}').phase); if (ph === 'done' || ph === 'finish') break; }
await cap(T, 'Получилось! Награда — по интересу ребёнка'); await w(4500);
await P.click('[data-tab=report]', { timeout: 3000 }).catch(()=>{}); await w(600); await cap(P, 'Отчёт: что получилось и что помогло'); await w(3500);
await T.goto(B + '#meet'); await w(1200); await cap(T, 'Игра-знакомство с Лумиком: 10 мини-игр без ошибок и таймеров'); await T.click('#mGo'); await w(2500);
await T.locator('.mplay [data-item]').first().click({ timeout: 3000 }).catch(()=>{}); await w(3000);
await T.goto(B + '#abc'); await w(1000); await T.click('#aAlpha [data-v=kk]', { timeout: 3000 }).catch(()=>{}); await w(600);
await cap(T, 'Әліппе: 42 казахские буквы, каждая озвучена казахским голосом'); await T.click('[data-letter="Ә"]', { timeout: 3000 }).catch(()=>{}); await w(2500); await T.click('[data-letter="Қ"]', { timeout: 3000 }).catch(()=>{}); await w(2500);
await P.click('[data-tab=profile]', { timeout: 3000 }).catch(()=>{}); await w(600); await P.evaluate(() => document.getElementById('meetCard')?.scrollIntoView({ block:'start' })); await cap(P, 'Профиль: игра с Лумиком покажет, что помогает ребёнку'); await w(3500);
await T.goto(B + '#child'); await w(1200); await cap(T, 'После 3 заданий открывается игра-награда «Воздушные струны»'); await w(4000);
await cap(T, 'Қадам — қадам сайын. Шаг за шагом.'); await cap(P, 'qadam-1zcf.onrender.com'); await w(3000);
await tctx.close(); await pctx.close(); await b.close();
console.log('ok', R);