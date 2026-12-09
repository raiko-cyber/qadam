// Центр уведомлений: колокольчик со счётчиком, звук/вибрация, браузерные уведомления (только после согласия), тихие часы.
// «Нужна помощь» — всегда со звуком и сверху. Тексты — только через textContent.
import { get, set } from './store.js';
import { t } from './i18n.js';
import { alertTone } from './speech.js';

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
/** Тихие часы хранятся только на этом телефоне: { on, from: '21:00', to: '08:00' }. */
export const quietHours = () => ({ on: false, from: '21:00', to: '08:00', ...(get('quietHours') || {}) });
export function inQuiet(d = new Date()) {
  const q = quietHours(); if (!q.on) return false;
  const m = d.getHours() * 60 + d.getMinutes(), p = (s) => { const [h, mm] = String(s).split(':').map(Number); return (h || 0) * 60 + (mm || 0); };
  const a = p(q.from), b = p(q.to);
  return a <= b ? m >= a && m < b : m >= a || m < b;     // через полночь
}
export const pushState = () => !('Notification' in self) ? 'unsupported' : Notification.permission;
/** Сигнал о новом уведомлении. urgent («нужна помощь») звучит всегда, остальное — не в тихие часы. */
export function ring(urgent, title, body, tag) {
  const quiet = !urgent && inQuiet();
  if (urgent) { alertTone(); navigator.vibrate?.([200, 100, 200]); } else if (!quiet) navigator.vibrate?.(60);
  if (pushState() === 'granted' && document.hidden) {
    try { new Notification(title, { body, tag, silent: quiet, requireInteraction: !!urgent }); } catch {}
  }
}
/** Колокольчик со счётчиком непрочитанных. */
export function bell(count, onClick, id = 'bellBtn') {
  const b = el('button', 'btn small outline bellbtn'); b.id = id; b.type = 'button';
  b.setAttribute('aria-label', t('bell') + (count ? ': ' + count + ' ' + t('unread') : ''));
  b.append(el('span', null, '🔔'));
  if (count) b.append(el('b', 'bell-count', String(count > 99 ? '99+' : count)));
  b.onclick = onClick; return b;
}
/** Карточка: браузерные уведомления (разрешение спрашиваем только по нажатию) и тихие часы. */
export function notifySettings(onChange = () => {}) {
  const card = el('section', 'card notifset'); card.id = 'notifSet';
  card.append(el('h2', null, '⚙️ ' + t('nsTitle')));
  const st = pushState();
  const p = el('p', 'muted small', t(st === 'granted' ? 'pushOn' : st === 'denied' ? 'pushDenied' : st === 'unsupported' ? 'pushNo' : 'pushOff'));
  card.append(p);
  if (st === 'default') {
    const b = el('button', 'btn primary', '🔔 ' + t('pushBtn')); b.id = 'pushBtn';
    b.onclick = () => Notification.requestPermission().then(() => onChange()).catch(() => {});
    card.append(b);
  }
  const q = quietHours();
  const row = el('div', 'quietrow');
  const chk = el('input'); chk.type = 'checkbox'; chk.id = 'quietOn'; chk.checked = q.on;
  const lab = el('label', 'check'); lab.append(chk, el('span', null, ' 🌙 ' + t('quietTitle')));
  const from = el('input'); from.type = 'time'; from.id = 'quietFrom'; from.value = q.from; from.setAttribute('aria-label', t('quietFrom'));
  const to = el('input'); to.type = 'time'; to.id = 'quietTo'; to.value = q.to; to.setAttribute('aria-label', t('quietTo'));
  const save = () => set('quietHours', { on: chk.checked, from: from.value || '21:00', to: to.value || '08:00' });
  chk.onchange = from.onchange = to.onchange = save;
  const times = el('div', 'quiettimes'); times.append(el('span', null, t('quietFrom')), from, el('span', null, t('quietTo')), to);
  row.append(lab, times);
  card.append(row, el('p', 'muted small', t('quietNote')));
  return card;
}
