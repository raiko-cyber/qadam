import { mountChild } from './child.js';
import { mountParent } from './parent.js';
import { mountTeacher } from './teacher.js';
import { startClassLink } from './classlink.js';
import { t, langSwitch, bindLang } from './i18n.js';
import { onChange, connectRoom } from './store.js';
import { applySettings } from './settings.js';

const root = document.getElementById('app');
let mounted = null;

function home() {
  root.innerHTML = `<div class="home">
    <div class="homehead">${langSwitch()}</div>
    <div class="brand"><div class="logo-big">Қадам</div><p>${t('tagline')}</p></div>
    <div class="choices">
      <a class="choice" href="#parent"><span>👩‍👧</span><b>${t('iAmParent')}</b><small>${t('iAmParentSub')}</small></a>
      <a class="choice" href="#teacher"><span>👩‍🏫</span><b>${t('iAmTeacher')}</b><small>${t('iAmTeacherSub')}</small></a>
      <a class="choice" href="#child" target="qadam-child"><span>🧒</span><b>${t('childScreen')}</b><small>${t('childScreenSub')}</small></a>
    </div>
    <p class="muted small">🔒 ${t('privacyLine')}</p>
    <p class="disclaimer">ℹ️ ${t('disclaimer')}</p></div>`;
  bindLang(root);
}

function route() {
  const r = location.hash.replace('#', '');
  if (r === mounted) return;
  if (['child', 'parent', 'teacher'].includes(mounted)) { location.reload(); return; }
  mounted = r;
  document.body.dataset.route = r || 'home';
  if (r === 'child') mountChild(root);
  else if (r === 'parent') mountParent(root);
  else if (r === 'teacher') mountTeacher(root);
  else home();
}
onChange((k) => { if ((k === 'lang' || k === '*') && (!mounted || mounted === 'home')) home(); });
onChange((k) => { if (['settings', 'profile', '*'].includes(k)) applySettings(); });
applySettings();
connectRoom();
startClassLink();
addEventListener('hashchange', route);
route();

if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
