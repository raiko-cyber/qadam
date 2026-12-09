// Вход взрослого: ребёнок не попадёт в панель родителя/учителя случайно.
// Пин-кода нет → удерживать кнопку 2 секунды. Пин-код задан → 4 цифры. Разблокировка живёт до закрытия вкладки.
// Гейт включается на устройстве, где открывали экран ребёнка, или после «Выйти».
import { get, set } from './store.js';
import { t } from './i18n.js';
import { mascotSVG } from './mascot.js';

const HOLD_MS = 2000, RESET_HOLD_MS = 6000;
const k = (role) => 'qadam.adult.' + role;
export const markChildDevice = () => { try { localStorage.setItem('qadam.childDevice', '1'); } catch {} };
export const unlocked = (role) => { try { return sessionStorage.getItem(k(role)) === '1' || sessionStorage.getItem('qadam.adult') != null; } catch { return true; } };
export function needsGate(role) {
  if (unlocked(role)) return false;
  try { return localStorage.getItem('qadam.childDevice') === '1' || localStorage.getItem('qadam.locked.' + role) === '1' || !!get(pinKey(role)); } catch { return false; }
}
const pinKey = (role) => role === 'teacher' ? 'teacherPin' : 'pin';
async function hash(pin) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('qadam:' + pin));
  return [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, '0')).join('');
}
export async function setPin(role, pin) { set(pinKey(role), pin ? await hash(pin) : null); }
export const hasPin = (role) => !!get(pinKey(role));

function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

/** Кнопка «удерживай N мс»: мышь, палец, Enter/пробел. */
function holdButton(label, ms, onDone) {
  const b = el('button', 'holdbtn'); b.type = 'button';
  const ring = el('span', 'hold-fill'); b.append(ring, el('span', 'hold-t', label));
  let timer = null;
  const start = (e) => { if (timer) return; e?.preventDefault?.(); b.classList.add('holding'); ring.style.transitionDuration = ms + 'ms'; timer = setTimeout(() => { timer = null; b.classList.remove('holding'); onDone(); }, ms); };
  const stop = () => { clearTimeout(timer); timer = null; b.classList.remove('holding'); };
  b.addEventListener('pointerdown', start); ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => b.addEventListener(ev, stop));
  b.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) start(e); });
  b.addEventListener('keyup', (e) => { if (e.key === 'Enter' || e.key === ' ') stop(); });
  b.addEventListener('contextmenu', (e) => e.preventDefault());
  return b;
}

/** Экран входа взрослого. onPass вызывается после верного пин-кода или удержания. */
export function mountGate(root, role, onPass) {
  const pass = () => { try { sessionStorage.setItem(k(role), '1'); localStorage.removeItem('qadam.locked.' + role); } catch {} onPass(); };
  root.textContent = '';
  const box = el('div', 'gate'); box.id = 'gate';
  const card = el('section', 'card gate-card');
  const fig = el('div', 'gate-fig'); fig.innerHTML = mascotSVG('lumik');      // своя разметка, без данных пользователя
  card.append(fig, el('h1', null, '🔒 ' + t(role === 'teacher' ? 'g_titleT' : 'g_titleP')));
  if (!hasPin(role)) {
    card.append(el('p', 'muted', t('g_hold')), holdButton(t('g_holdBtn'), HOLD_MS, pass));
  } else {
    let entered = '', fails = 0, lockedUntil = 0;
    const dots = el('div', 'pin-dots'); dots.setAttribute('aria-live', 'polite');
    const msg = el('p', 'pin-msg');
    const draw = () => { dots.textContent = ''; for (let i = 0; i < 4; i++) dots.append(el('i', i < entered.length ? 'on' : '')); dots.setAttribute('aria-label', t('g_pinEntered') + ': ' + entered.length + '/4'); };
    const pad = el('div', 'pinpad');
    const press = async (d) => {
      if (Date.now() < lockedUntil) return;
      if (d === 'del') entered = entered.slice(0, -1); else if (entered.length < 4) entered += d;
      draw();
      if (entered.length === 4) {
        if (await hash(entered) === get(pinKey(role))) return pass();
        fails++; entered = ''; draw();
        if (fails >= 3) { lockedUntil = Date.now() + 30000; fails = 0; msg.textContent = t('g_wait'); setTimeout(() => { msg.textContent = ''; }, 30000); }
        else msg.textContent = t('g_wrong');
        if (navigator.vibrate) navigator.vibrate(80);
      }
    };
    for (const d of ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'del', '0']) {
      const b = el('button', 'pinkey', d === 'del' ? '⌫' : d); b.type = 'button'; b.dataset.key = d;
      b.setAttribute('aria-label', d === 'del' ? t('g_del') : d); b.onclick = () => press(d); pad.append(b);
    }
    draw();
    card.append(el('p', 'muted', t('g_pin')), dots, pad, msg);
    const forgot = el('details', 'pin-forgot'); forgot.append(el('summary', null, t('g_forgot')), el('p', 'muted small', t('g_forgotHow')),
      holdButton(t('g_resetBtn'), RESET_HOLD_MS, () => { set(pinKey(role), null); pass(); }));
    card.append(forgot);
  }
  const back = el('a', 'btn outline gate-back', '← ' + t('nv_main')); back.href = '#';
  card.append(back);
  box.append(card); root.append(box);
}

/** «Выйти»: подтверждение, панель закрывается на этом устройстве, данные остаются. */
export function confirmBox(text, yesLabel, noLabel, onYes) {
  const ov = el('div', 'confirmov'); ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true');
  const box = el('div', 'confirm-box'); box.append(el('h2', null, text));
  const row = el('div', 'exit-row');
  const yes = el('button', 'pcard'); yes.id = 'confirmYes'; yes.append(el('span', 'pc-ic', '✅'), el('b', null, yesLabel));
  const no = el('button', 'pcard'); no.id = 'confirmNo'; no.append(el('span', 'pc-ic', '↩️'), el('b', null, noLabel));
  yes.onclick = () => { ov.remove(); onYes(); }; no.onclick = () => ov.remove();
  row.append(yes, no); box.append(row); ov.append(box); document.body.append(ov); no.focus();
}
export function logout(role) {
  confirmBox(t('g_logoutQ'), t('g_logoutYes'), t('exitNo'), () => {
    try { sessionStorage.removeItem(k(role)); sessionStorage.removeItem('qadam.adult'); localStorage.setItem('qadam.locked.' + role, '1'); } catch {}
    location.hash = ''; location.reload();
  });
}

/** Карточка настроек пин-кода (родитель или учитель). */
export function pinSettings(role) {
  const card = el('section', 'card pincard'); card.id = 'pinCard';
  card.append(el('h2', null, '🔒 ' + t('g_pinTitle')), el('p', 'muted small', t(hasPin(role) ? 'g_pinOn' : 'g_pinOff')));
  const inp = el('input'); inp.id = 'pinNew'; inp.inputMode = 'numeric'; inp.maxLength = 4; inp.pattern = '[0-9]{4}'; inp.autocomplete = 'off';
  inp.setAttribute('aria-label', t('g_pinNew')); inp.placeholder = '••••';
  const lab = el('label', 'field', t('g_pinNew')); lab.append(inp);
  const save = el('button', 'btn primary', t('g_pinSave')); save.id = 'pinSave';
  const msg = el('p', 'small');
  save.onclick = async () => { if (!/^\d{4}$/.test(inp.value)) { msg.textContent = t('g_pin4'); return; } await setPin(role, inp.value); inp.value = ''; msg.textContent = '✅ ' + t('g_pinSaved'); card.querySelector('.muted').textContent = t('g_pinOn'); };
  card.append(lab, save);
  if (hasPin(role)) { const off = el('button', 'btn outline', t('g_pinRemove')); off.id = 'pinOff'; off.onclick = async () => { await setPin(role, ''); msg.textContent = t('g_pinOff'); off.remove(); }; card.append(off); }
  card.append(msg);
  return card;
}
