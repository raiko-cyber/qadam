// Общая навигация: «Назад», «Вперёд», «Домой», хлебные крошки, плавная смена экранов.
// Тексты вставляются только через textContent. Экран ребёнка может «держать» уход (идёт задание) — guard.
import { t } from './i18n.js';

/** Экран ребёнка ставит сюда: busy() — идёт задание; ask(target) — спросить «Закончить?» и уйти на target ('back' или хеш). */
export const guard = { busy: () => false, ask: () => {} };
export function clearGuard() { guard.busy = () => false; guard.ask = () => {}; }

const BASE = { child: 'nv_child', meet: 'nv_child', abc: 'nv_child', cards: 'nv_child', parent: 'nv_parent', safety: 'nv_parent', teacher: 'nv_teacher' };
const LEAF = { meet: 'meetGo', abc: 'abcGo', cards: 'cards' };
const SUB = { profile: 'tabProfile', camera: 'tabCamera', task: 'tabTask', notes: 'tabNotes', report: 'tabReport', history: 'tabHistory', settings: 'tabSettings', steps: 'mySteps' };

export const parseHash = (h = location.hash) => { const [base = '', ...rest] = h.replace(/^#/, '').split('/'); return { base, sub: rest.join('/') }; };

/** Уйти по хешу или назад, спросив экран ребёнка, если там идёт задание. */
export function go(target) {
  if (guard.busy()) { guard.ask(target); return; }
  if (target === 'back') { if (history.length > 1) history.back(); else location.hash = ''; }
  else if (target === 'forward') history.forward();
  else location.hash = target;
}

function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
function btn(id, icon, label, onClick) {
  const b = el('button', 'navbtn'); b.id = id; b.type = 'button'; b.setAttribute('aria-label', label); b.title = label;
  b.append(el('span', 'nv-ic', icon), el('span', 'nv-t', label)); b.onclick = onClick; return b;
}

/** Перерисовать полосу навигации под текущий хеш. На главной её нет. */
export function renderNav() {
  const nav = document.getElementById('nav'); if (!nav) return;
  const { base, sub } = parseHash();
  nav.textContent = '';
  nav.hidden = !base;
  if (!base) return;
  const row = el('div', 'navrow');
  row.append(btn('navBack', '←', t('nv_back'), () => go('back')), btn('navFwd', '→', t('nv_fwd'), () => go('forward')), btn('navHome', '🏠', t('nv_home'), () => go('')));
  // хлебные крошки — для взрослых экранов (и подсказка «где я» у ребёнка)
  const crumbs = el('ol', 'crumbs'); crumbs.setAttribute('aria-label', t('nv_where'));
  const add = (label, href) => { const li = el('li'); if (href != null) { const a = el('a', null, label); a.href = href; a.onclick = (e) => { e.preventDefault(); go(href); }; li.append(a); } else { li.textContent = label; li.setAttribute('aria-current', 'page'); } crumbs.append(li); };
  add(t('nv_main'), '#');
  const leaf = LEAF[base] ? t(LEAF[base]) : SUB[sub.split('/')[0]] ? t(SUB[sub.split('/')[0]]) : sub.startsWith('student/') ? decodeURIComponent(sub.slice(8)) : null;
  add(t(BASE[base] || 'nv_main'), leaf ? (['meet', 'abc', 'cards'].includes(base) ? '#child' : '#' + base) : null);
  if (leaf) add(leaf, null);
  row.append(crumbs);
  nav.append(row);
}

/** Плавное появление нового экрана (выключено при «без анимации» через CSS). */
export function fadeIn(root) { root.classList.remove('fadein'); void root.offsetWidth; root.classList.add('fadein'); }
