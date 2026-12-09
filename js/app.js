import { mountChild } from './child.js';
import { mountParent } from './parent.js';
import { mountTeacher } from './teacher.js';
import { mountMeet } from './meet.js';
import { mountAbc } from './abc.js';
import { mountCards } from './cards.js';
import { mountSafety } from './safety.js';
import { startClassLink } from './classlink.js';
import { t, langSwitch, bindLang } from './i18n.js';
import { onChange, connectRoom, get, set, pendingCount, flushDirty } from './store.js';
import { applySettings } from './settings.js';
import { mascotSVG } from './mascot.js';
import { renderNav, fadeIn, guard, parseHash } from './nav.js';
import { needsGate, mountGate, markChildDevice } from './gate.js';

const root = document.getElementById('app');
let mounted = null;

function home() {
  root.innerHTML = `<div class="home">
    <div class="homehead">${langSwitch()}</div>
    <div class="brand hero">
      <i class="hstar" style="left:8%;top:18%"></i><i class="hstar" style="left:88%;top:14%"></i><i class="hstar" style="left:90%;top:80%"></i>
      <i class="hfly" style="left:30%;top:16%"></i><i class="hfly" style="left:52%;top:10%"></i><i class="hfly f2" style="left:74%;top:22%"></i>
      <div class="hero-row">${mascotSVG('hero-mascot')}<div><div class="logo-big">Қадам</div><div class="slogan">QaDam · ${t('slogan')}</div></div></div>
    </div>
    <p class="tagline">${t('tagline')}</p>
    <button class="demo-go" id="demoGo"><b>▶ ${t('demoBtn')}</b><small>${t('demoSub')}</small></button>
    <div class="tests-row" aria-label="${t('testsTitle')}">
      <a class="test-go" id="parentTestGo" href="#parent"><span>📝</span><b>${t('parentTest')}</b><small>${t('parentTestSub')}</small></a>
      <a class="test-go" id="childTestGo" href="#meet"><span>🎒</span><b>${t('childTest')}</b><small>${t('childTestSub')}</small></a>
    </div>
    <div class="choices">
      <a class="choice" href="#parent"><span>👩‍👧</span><b>${t('iAmParent')}</b><small>${t('iAmParentSub')}</small></a>
      <a class="choice" href="#teacher"><span>👩‍🏫</span><b>${t('iAmTeacher')}</b><small>${t('iAmTeacherSub')}</small></a>
      <a class="choice" href="#child" target="qadam-child"><span>🧒</span><b>${t('childScreen')}</b><small>${t('childScreenSub')}</small></a>
    </div>
    <p class="muted small">🔒 ${t('privacyLine')}</p>
    <p class="disclaimer">ℹ️ ${t('disclaimer')}</p></div>`;
  bindLang(root);
  root.querySelector('#demoGo').onclick = startDemo;
  // «Тест для родителя» открывает сразу вопросы (даже если профиль уже есть)
  root.querySelector('#parentTestGo').onclick = () => sessionStorage.setItem('qadam.openTest', '1');
  // игре-тесту нужно согласие: без него ставим псевдоним по умолчанию, родитель сможет поменять
  root.querySelector('#childTestGo').onclick = () => { if (!get('consent')) set('consent', { nick: 'Айко', ts: Date.now(), demo: true }); };
}

/** Демо без регистрации: готовый псевдоним и спокойный профиль по умолчанию, сразу экран ребёнка. */
function startDemo() {
  if (!get('consent')) set('consent', { nick: 'Айко', ts: Date.now(), demo: true });
  if (!get('profile')) set('profile', { format: 'mixed', steps: 1, quiet: true, warnChanges: true, calmPraise: true, moreTime: true, interest: 'star', skipped: true, demo: true, ts: Date.now() });
  location.hash = '#child';
}

let mountedHash = location.hash;
function route() {
  const r = parseHash().base;
  // идёт задание у ребёнка, а нажали системную «назад»: возвращаем экран и мягко спрашиваем «Закончить?»
  if (r !== mounted && guard.busy()) { const target = location.hash || '#'; history.pushState(null, '', mountedHash || '#'); guard.ask(target); return; }
  mountedHash = location.hash;
  renderNav();
  if (r === mounted) return;                                   // вложенный экран того же раздела — раздел сам перерисуется
  if (['child', 'parent', 'teacher', 'meet', 'abc', 'cards', 'safety'].includes(mounted)) { location.reload(); return; }
  mounted = r;
  fadeIn(root);
  document.body.dataset.route = r || 'home';
  if (['child', 'meet', 'abc', 'cards'].includes(r)) markChildDevice();
  if ((r === 'parent' || r === 'teacher') && needsGate(r)) { mountGate(root, r, () => { fadeIn(root); (r === 'parent' ? mountParent : mountTeacher)(root); }); return; }
  if (r === 'child') mountChild(root);
  else if (r === 'parent') mountParent(root);
  else if (r === 'teacher') mountTeacher(root);
  else if (r === 'safety') mountSafety(root);
  else if (r === 'meet') { document.body.dataset.route = 'child'; mountMeet(root); }
  else if (r === 'abc') { document.body.dataset.route = 'child'; mountAbc(root); }
  else if (r === 'cards') { document.body.dataset.route = 'child'; mountCards(root, { back: { href: '#child', label: '🏠 ' + (get('lang') === 'kk' ? 'Тапсырмаларға' : 'К заданиям') } }); }
  else home();
}
onChange((k) => { if ((k === 'lang' || k === '*') && (!mounted || mounted === 'home')) home(); });
onChange((k) => { if (k === 'lang') renderNav(); });
// игра, алфавит и учитель перерисовываются при смене языка (прогресс сохранён)
onChange((k) => { if (k === 'lang' && ['meet', 'abc', 'teacher'].includes(mounted)) location.reload(); });
onChange((k) => { if (['settings', 'profile', '*'].includes(k)) applySettings(); });
applySettings();
// Офлайн: понятная плашка для взрослых (ребёнку технические сообщения не показываем)
let netT = null;
function netbar(state) {
  const bar = document.getElementById('netbar'); if (!bar) return;
  clearTimeout(netT);
  if (state === 'off') { const n = pendingCount(); bar.textContent = '📴 ' + t('netOff') + (n ? ' (' + n + ' ' + t('netWait') + ')' : ''); bar.className = 'netbar off'; bar.hidden = false; }
  else if (state === 'back') { bar.textContent = '✅ ' + t('netBack'); bar.className = 'netbar back'; bar.hidden = false; netT = setTimeout(() => { bar.hidden = true; }, 4000); }
  else bar.hidden = true;
}
addEventListener('offline', () => netbar('off'));
addEventListener('online', () => { netbar('back'); flushDirty(); });
onChange(() => { if (!navigator.onLine) netbar('off'); });
if (!navigator.onLine) netbar('off');
connectRoom();
startClassLink();
addEventListener('hashchange', route);
route();

if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});