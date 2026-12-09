// История: лента по дням («Сегодня», «Вчера», «7 декабря») с фильтрами. Для родителя и учителя.
// Каждая запись: задание, «сам / с подсказкой / со взрослым», какая подсказка помогла, время. Только textContent.
import { t, lang, pick } from './i18n.js';
import { TASKS } from './tasks.js';

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
/** Итог записи: self — сам с первого показа, hint — после другой подсказки, adult — со взрослым, notDone. */
export function outcome(r) {
  if (r.result === 'done') return (Number(r.level) || 0) > 0 || (r.formatsTried || []).length > 1 ? 'hint' : 'self';
  if (r.result === 'done_help') return 'adult';
  if (r.result === 'help' || r.result === 'stopped') return 'notDone';
  return null;
}
const OUT = { self: ['🌟', 'h_self'], hint: ['💡', 'h_hint'], adult: ['🤝', 'h_adult'], notDone: ['⏳', 'h_notDone'] };
const when = (r) => Number(r.endedAt || r.startedAt || r.ts) || 0;
const dayStart = (ts) => { const d = new Date(ts); d.setHours(0, 0, 0, 0); return d.getTime(); };
export function dayLabel(ts, now = Date.now()) {
  const d = dayStart(ts), today = dayStart(now);
  if (d === today) return t('today');
  if (d === today - 864e5 || (today - d > 0 && today - d < 864e5 * 1.5)) return t('yesterday');
  try { return new Intl.DateTimeFormat(lang() === 'kk' ? 'kk-KZ' : 'ru-RU', { day: 'numeric', month: 'long' }).format(new Date(ts)); }
  catch { return new Date(ts).toLocaleDateString(); }
}

/**
 * Лента с фильтрами. records — записи журнала; opts.withNick — показывать псевдоним (учитель);
 * opts.onNick(nick) — клик по псевдониму. Возвращает DOM-элемент.
 */
export function historyFeed(records, opts = {}) {
  const st = { period: opts.period || 'week', task: 'all' };
  const box = el('div', 'hist'); box.id = opts.id || 'histFeed';
  const recs = records.filter((r) => outcome(r) && TASKS[r.taskId]);
  function draw() {
    box.textContent = '';
    const f = el('div', 'opts hist-filters'); f.setAttribute('role', 'group'); f.setAttribute('aria-label', t('h_filter'));
    for (const p of ['week', 'month', 'all']) {
      const b = el('button', 'opt' + (st.period === p ? ' on' : ''), t('h_' + p)); b.dataset.period = p; b.setAttribute('aria-pressed', String(st.period === p));
      b.onclick = () => { st.period = p; draw(); }; f.append(b);
    }
    const sel = el('select', 'hist-task'); sel.id = 'histTask'; sel.setAttribute('aria-label', t('h_byTask'));
    sel.append(new Option(t('h_allTasks'), 'all'));
    for (const id of [...new Set(recs.map((r) => r.taskId))]) sel.append(new Option(TASKS[id].icon + ' ' + pick(TASKS[id].name), id));
    sel.value = st.task; sel.onchange = () => { st.task = sel.value; draw(); };
    f.append(sel); box.append(f);
    const now = Date.now(), lim = { week: 7 * 864e5, month: 31 * 864e5, all: Infinity }[st.period];
    const list = recs.filter((r) => now - when(r) < lim && (st.task === 'all' || r.taskId === st.task)).sort((a, b) => when(b) - when(a));
    if (!list.length) { const e = el('div', 'empty'); e.append(el('span', 'empty-ic', '🌱'), el('p', null, t(recs.length ? 'h_emptyFilter' : (opts.emptyKey || 'h_empty')))); box.append(e); return; }
    let cur = null, ul = null;
    for (const r of list) {
      const day = dayLabel(when(r), now);
      if (day !== cur) { cur = day; box.append(el('h3', 'hist-day', day)); ul = el('ul', 'hist-list'); box.append(ul); }
      const o = outcome(r), [ic, key] = OUT[o];
      const li = el('li', 'hist-item o-' + o);
      li.append(el('span', 'hi-ic', TASKS[r.taskId].icon));
      const body = el('div', 'hi-body');
      const title = el('b');
      if (opts.withNick && r.nick) {
        const nb = el('button', 'linkbtn', String(r.nick)); nb.dataset.hist = String(r.nick); nb.onclick = () => opts.onNick?.(String(r.nick));
        title.append(nb, document.createTextNode(' · '));
      }
      title.append(document.createTextNode(pick(TASKS[r.taskId].name)));
      const meta = el('small', null, new Date(when(r)).toTimeString().slice(0, 5) + (['picture', 'audio', 'mixed', 'slow'].includes(r.format) && o !== 'notDone' ? ' · ' + t('h_helped') + ': ' + t('fmt_' + r.format) : ''));
      body.append(title, meta);
      li.append(body, el('span', 'hi-out', ic + ' ' + t(key)));
      ul.append(li);
    }
  }
  draw();
  return box;
}