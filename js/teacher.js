// Панель учителя: класс, задания классу, журнал «кто прошёл, а кто нет», отметки, выгрузка CSV.
// Только псевдонимы детей. Видео не передаётся — в журнал приходит лишь результат задания.
import { get, set } from './store.js';
import { lang, langSwitch, bindLang, pick, t } from './i18n.js';
import { TASKS } from './tasks.js';
import { setClass } from './classlink.js';
import { logout, pinSettings, confirmBox } from './gate.js';
import { ring, bell } from './notify.js';
import { historyFeed } from './history.js';
import { parseHash } from './nav.js';
const newKey = () => [...crypto.getRandomValues(new Uint8Array(16))].map((x) => x.toString(16).padStart(2, '0')).join('');

const L = {
  ru: { title: 'Панель учителя', create: 'Создать класс', className: 'Название класса (например, «Группа 1»)', code: 'Код класса',
    howJoin: 'Как подключить ребёнка: родитель открывает «Я родитель» → «Профиль» → «Класс учителя» и вводит этот код и псевдоним ребёнка. Или проведите занятие на этом планшете (ниже).',
    students: 'Ученики', addSt: 'Добавить', stPh: 'Псевдоним или инициалы', stNote: 'Не вводите полные имена — только псевдоним или инициалы.',
    tasks: 'Задания классу', tasksNote: 'Отмеченные задания появятся у детей сверху с пометкой «от учителя». Журнал показывает только их (если ничего не отмечено — все).',
    journal: 'Журнал', today: 'Сегодня', week: '7 дней', all: 'Всё время',
    self: 'Сам', withHelp: 'Со взрослым', notDone: 'Не завершил', never: 'Не проходил',
    passed: 'Пройдено', indep: 'Самостоятельно', mark: 'Отметка / комментарий', markPh: 'напр. «зачёт», «молодец»',
    notYet: 'Ещё не прошли', allDone: 'Все прошли все задания', csv: '⬇ Скачать CSV', noStudents: 'Добавьте учеников или подключите детей по коду.',
    lessonTitle: 'Занятие на этом планшете', lessonFor: 'Ученик', lessonBtn: '🧒 Открыть экран ребёнка', lessonConsent: 'Согласие родителей этого ученика получено',
    updated: 'обновлено', leave: 'Выйти из класса на этом устройстве', leaveQ: 'Выйти из класса на этом устройстве?',
    legend: 'Обозначения', attempts: 'попыток' },
  kk: { title: 'Мұғалім панелі', create: 'Сынып құру', className: 'Сынып атауы (мысалы, «1-топ»)', code: 'Сынып коды',
    howJoin: 'Баланы қосу: ата-ана «Мен ата-анамын» → «Профиль» → «Мұғалім сыныбы» бөлімін ашып, осы кодты және баланың бүркеншік атын енгізеді. Немесе сабақты осы планшетте өткізіңіз (төменде).',
    students: 'Оқушылар', addSt: 'Қосу', stPh: 'Бүркеншік ат немесе инициалдар', stNote: 'Толық есімді жазбаңыз — тек бүркеншік ат немесе инициалдар.',
    tasks: 'Сыныпқа тапсырмалар', tasksNote: 'Белгіленген тапсырмалар балаларда жоғарыда «мұғалімнен» белгісімен шығады. Журнал тек соларды көрсетеді (ештеңе белгіленбесе — бәрін).',
    journal: 'Журнал', today: 'Бүгін', week: '7 күн', all: 'Барлық уақыт',
    self: 'Өзі', withHelp: 'Ересекпен', notDone: 'Аяқтамады', never: 'Өтпеген',
    passed: 'Өтті', indep: 'Өз бетімен', mark: 'Баға / пікір', markPh: 'мыс. «сынақ», «жарайсың»',
    notYet: 'Әлі өтпегендер', allDone: 'Барлығы барлық тапсырманы өтті', csv: '⬇ CSV жүктеу', noStudents: 'Оқушыларды қосыңыз немесе балаларды код арқылы қосыңыз.',
    lessonTitle: 'Осы планшеттегі сабақ', lessonFor: 'Оқушы', lessonBtn: '🧒 Бала экранын ашу', lessonConsent: 'Осы оқушының ата-анасының келісімі алынды',
    updated: 'жаңартылды', leave: 'Осы құрылғыда сыныптан шығу', leaveQ: 'Осы құрылғыда сыныптан шығу керек пе?',
    legend: 'Белгілер', attempts: 'әрекет' },
};
const tt = (k) => L[lang()]?.[k] ?? L.ru[k];
const ALPH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);
const RANK = { done: 3, done_help: 2, help: 1, stopped: 1 };
const CELL = { done: ['✅', 'c-self'], done_help: ['🤝', 'c-help'], help: ['⏳', 'c-nd'], stopped: ['⏳', 'c-nd'] };
const BOM = String.fromCharCode(0xFEFF);

export function mountTeacher(root) {
  const S = { results: get('teacherResults', []) || [], period: 'today', updatedAt: 0, lessonNick: '' };
  if (get('teacher') && !get('teacher').key) set('teacher', { ...get('teacher'), key: newKey() });   // старые классы без ключа
  const cls = () => get('teacher');
  const pushMeta = (c = cls()) => c && fetch('api/class/' + c.code + '/meta', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ key: c.key, ts: c.ts, name: c.name, students: c.students, tasks: c.tasks, marks: c.marks }) }).catch(() => {});
  const saveCls = (patch) => { const c = { ...cls(), ...patch, ts: Date.now() }; set('teacher', c); pushMeta(c); };

  async function pull() {
    const c = cls(); if (!c) return;
    try {
      const d = await fetch('api/class/' + c.code + '?key=' + encodeURIComponent(c.key || ''), { cache: 'no-store' }).then((r) => r.json());
      const byId = new Map(S.results.map((r) => [r.id, r]));
      d.results.forEach((r) => byId.set(r.id, r));
      // сервер мог перезапуститься (бесплатный тариф засыпает) — возвращаем ему нашу копию
      if (d.results.length < byId.size) fetch('api/class/' + c.code + '/restore', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: c.key, results: [...byId.values()] }) }).catch(() => {});
      if (!d.meta || (d.meta.ts || 0) < (c.ts || 0)) pushMeta(c);
      // колокольчик: новые результаты учеников (кроме первой загрузки)
      const fresh = S.loaded ? d.results.filter((r) => !S.results.some((x) => x.id === r.id && x.result === r.result) && ['done', 'done_help', 'help'].includes(r.result)) : [];
      S.loaded = true;
      if (fresh.length) {
        set('teacherNotes', [...fresh.map((r) => ({ id: r.id + r.result, ts: Date.now(), nick: String(r.nick || ''), taskId: r.taskId, result: r.result, read: false })), ...(get('teacherNotes', []) || [])].slice(0, 50));
        const help = fresh.find((r) => r.result === 'help');
        ring(!!help, 'Қадам — ' + t('bell'), fresh.map((r) => r.nick + ': ' + (TASKS[r.taskId] ? pick(TASKS[r.taskId].name) : '')).join(', '), 'tn');
      }
      S.results = [...byId.values()];
      set('teacherResults', S.results.slice(-5000));
      S.updatedAt = Date.now();
    } catch {}
    // в истории не сбрасываем выбранные фильтры, если нового нет
    const inHist = /^(history|student\/)/.test(parseHash().sub);
    if (!root.querySelector('input:focus, select:focus') && (!inHist || S.lastCount !== S.results.length)) render();
    S.lastCount = S.results.length;
  }

  function inPeriod(r) {
    const ts = r.endedAt || r.startedAt;
    if (S.period === 'all') return true;
    const d = new Date(); d.setHours(0, 0, 0, 0);
    return ts >= (S.period === 'today' ? d.getTime() : Date.now() - 7 * 864e5);
  }
  function table() {
    const c = cls();
    const res = S.results.filter(inPeriod);
    const students = [...new Set([...(c.students || []), ...res.map((r) => r.nick)])];
    const taskIds = c.tasks?.length ? c.tasks : Object.keys(TASKS);
    const rows = students.map((nick) => {
      const cells = taskIds.map((id) => {
        const mine = res.filter((r) => r.nick === nick && r.taskId === id);
        return { id, b: mine.sort((a, b) => RANK[b.result] - RANK[a.result])[0], n: mine.length };
      });
      const passed = cells.filter((x) => x.b && (x.b.result === 'done' || x.b.result === 'done_help')).length;
      const self = cells.filter((x) => x.b?.result === 'done').length;
      return { nick, cells, passed, self };
    });
    return { students, taskIds, rows };
  }
  function csv() {
    const { taskIds, rows } = table();
    const lab = (b) => !b ? tt('never') : b.result === 'done' ? tt('self') : b.result === 'done_help' ? tt('withHelp') : tt('notDone');
    const lines = [[tt('students'), ...taskIds.map((id) => pick(TASKS[id].name)), tt('passed'), tt('indep'), tt('mark')],
      ...rows.map((r) => [r.nick, ...r.cells.map((x) => lab(x.b)), r.passed + '/' + taskIds.length, r.self + '/' + taskIds.length, cls().marks?.[r.nick] || ''])];
    const text = BOM + lines.map((l) => l.map((v) => '"' + String(v).replace(/"/g, '""') + '"').join(';')).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
    a.download = 'qadam-journal-' + cls().code + '.csv'; a.click();
  }

  /** Центр уведомлений учителя: «нужна помощь» сверху. Псевдонимы — только textContent. */
  function teacherNotesBox(tn) {
    const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
    const box = mk('section', 'card tnotes'); box.id = 'tNotes';
    box.append(mk('h2', null, '🔔 ' + t('bell')));
    const list = tn.slice().sort((a, b) => ((b.result === 'help' && !b.read) - (a.result === 'help' && !a.read)) || b.ts - a.ts);
    if (!list.length) box.append(mk('p', 'muted', t('tNotesEmpty')));
    const ul = mk('ul', 'notes');
    for (const n of list) {
      const li = mk('li', (n.result === 'help' ? 'help' : 'done') + (n.read ? ' read' : ''));
      li.append(mk('span', null, n.result === 'help' ? '🆘' : n.result === 'done' ? '✅' : '🤝'));
      const d = mk('div'); d.append(mk('b', null, n.nick + ' — ' + (n.result === 'help' ? t('tn_help') : t('tn_done')) + (TASKS[n.taskId] ? ': ' + pick(TASKS[n.taskId].name) : '')), mk('small', null, new Date(n.ts).toTimeString().slice(0, 5)));
      li.append(d); ul.append(li);
    }
    box.append(ul);
    const row = mk('div', 'opts');
    const read = mk('button', 'btn outline', t('markRead')); read.id = 'tRead'; read.onclick = () => { set('teacherNotes', tn.map((n) => ({ ...n, read: true }))); render(); };
    const clr = mk('button', 'btn outline danger', '🗑 ' + t('clearAll')); clr.id = 'tClear'; clr.onclick = () => confirmBox(t('clearQ'), t('clearAll'), t('exitNo'), () => { set('teacherNotes', []); render(); });
    row.append(read, clr); box.append(row);
    return box;
  }
  /** История ученика (#teacher/student/<ник>) или всего класса (#teacher/history). */
  function renderHistory(sub) {
    const nick = sub.startsWith('student/') ? decodeURIComponent(sub.slice(8)) : null;
    root.innerHTML = `<div class="parent teacher"><header class="phead"><a class="logo" href="#">Қадам</a>${langSwitch()}<button class="btn small outline logoutbtn" id="logoutBtn">🚪 ${t('g_logout')}</button></header>
      <main class="pmain"><section class="card" id="tHist"><h2></h2><p><a class="btn outline small" href="#teacher">← ${tt('journal')}</a></p></section></main></div>`;
    bindLang(root);
    root.querySelector('#logoutBtn').onclick = () => logout('teacher');
    root.querySelector('#tHist h2').textContent = '📅 ' + (nick ? t('h_studentHist') + ': ' + nick : t('h_classHist'));
    const recs = nick ? S.results.filter((r) => r.nick === nick) : S.results;
    root.querySelector('#tHist').append(historyFeed(recs, { withNick: !nick, period: 'all', emptyKey: 'h_emptyT', onNick: (n) => { location.hash = '#teacher/student/' + encodeURIComponent(n); } }));
  }
  addEventListener('hashchange', () => { if (parseHash().base === 'teacher') render(); });
  function render() {
    const c = cls();
    const sub = parseHash().sub;
    if (c && (sub === 'history' || sub.startsWith('student/'))) return renderHistory(sub);
    if (!c) {
      root.innerHTML = `<div class="parent teacher"><header class="phead"><a class="logo" href="#">Қадам</a>${langSwitch()}<button class="btn small outline logoutbtn" id="logoutBtn">🚪 ${t('g_logout')}</button></header>
        <main class="pmain"><section class="card"><h1>👩‍🏫 ${tt('title')}</h1>
        <label class="field">${tt('className')}<input id="cname" maxlength="60"></label>
        <button class="btn primary" id="create">${tt('create')}</button>
        <p class="muted small">🔒 ${tt('stNote')}</p></section>
        <p class="disclaimer">ℹ️ ${t('disclaimer')}</p></main></div>`;
      bindLang(root);
    root.querySelector('#logoutBtn').onclick = () => logout('teacher');
    root.querySelector('.pmain').append(pinSettings('teacher'));
    const tn = get('teacherNotes', []) || [];
    root.querySelector('.phead').insertBefore(bell(tn.filter((n) => !n.read).length, () => { S.showNotes = !S.showNotes; render(); }), root.querySelector('#logoutBtn'));
    if (S.showNotes) root.querySelector('.pmain').prepend(teacherNotesBox(tn));
      root.querySelector('#logoutBtn').onclick = () => logout('teacher');
      root.querySelector('#create').onclick = () => {
        const code = [...crypto.getRandomValues(new Uint8Array(6))].map((x) => ALPH[x % ALPH.length]).join('');
        set('teacher', { code, key: newKey(), name: root.querySelector('#cname').value.trim(), students: [], tasks: [], marks: {}, ts: Date.now() });
        pushMeta(); render();
      };
      return;
    }
    const { students, taskIds, rows } = table();
    const byNick = {};
    rows.forEach((r) => r.cells.forEach((x) => { if (!x.b || !['done', 'done_help'].includes(x.b.result)) (byNick[r.nick] = byNick[r.nick] || []).push(TASKS[x.id].icon); }));
    root.innerHTML = `<div class="parent teacher"><header class="phead"><a class="logo" href="#">Қадам</a>${langSwitch()}<button class="btn small outline logoutbtn" id="logoutBtn">🚪 ${t('g_logout')}</button></header>
      <main class="pmain">
      <section class="card"><h1>👩‍🏫 ${esc(c.name) || tt('title')}</h1>
        <div class="roomcode">${tt('code')}: <b>${c.code}</b></div>
        <p class="muted small">${tt('howJoin')}</p></section>
      <section class="card"><h2>📒 ${tt('journal')} <small class="muted">${S.updatedAt ? '· ' + tt('updated') + ' ' + new Date(S.updatedAt).toTimeString().slice(0, 5) : ''}</small></h2>
        <div class="opts">${['today', 'week', 'all'].map((p) => `<button class="opt ${S.period === p ? 'on' : ''}" data-period="${p}">${tt(p)}</button>`).join('')}
          <button class="btn outline small" id="csv">${tt('csv')}</button><a class="btn outline small" id="classHist" href="#teacher/history">📅 ${t('h_classHist')}</a></div>
        ${students.length ? `<div class="jwrap"><table class="journal"><thead><tr><th>${tt('students')}</th>
          ${taskIds.map((id) => `<th>${TASKS[id].icon}<small>${esc(pick(TASKS[id].name))}</small></th>`).join('')}
          <th>${tt('passed')}</th><th>${tt('indep')}</th><th>${tt('mark')}</th></tr></thead><tbody>
          ${rows.map((r) => `<tr><th><a class="linkbtn" data-hist="${esc(r.nick)}" href="#teacher/student/${encodeURIComponent(r.nick)}">${esc(r.nick)}</a></th>${r.cells.map((x) => { const [ic, cl] = x.b ? CELL[x.b.result] : ['—', 'c-none'];
              return `<td class="${cl}" title="${x.n} ${tt('attempts')}">${ic}</td>`; }).join('')}
            <td><b>${r.passed}/${taskIds.length}</b></td><td>${Math.round(r.self / taskIds.length * 100)}%</td>
            <td><input class="markin" data-mark="${esc(r.nick)}" value="${esc(c.marks?.[r.nick] || '')}" placeholder="${tt('markPh')}" maxlength="200"></td></tr>`).join('')}
          </tbody></table></div>
          <p class="muted small">${tt('legend')}: ✅ ${tt('self')} · 🤝 ${tt('withHelp')} · ⏳ ${tt('notDone')} · — ${tt('never')}</p>
          <h3>${tt('notYet')}</h3>
          ${Object.keys(byNick).length ? `<ul class="notyet">${Object.entries(byNick).map(([n, ics]) => `<li><b>${esc(n)}</b> ${ics.join(' ')}</li>`).join('')}</ul>` : `<p>🎉 ${tt('allDone')}</p>`}`
        : `<p class="muted">${tt('noStudents')}</p>`}
      </section>
      <section class="card"><h2>🧒 ${tt('students')}</h2>
        <div class="chips">${(c.students || []).map((s) => `<span class="chip">${esc(s)} <button data-del="${esc(s)}" aria-label="×">×</button></span>`).join('')}</div>
        <div class="syncrow"><input id="stIn" maxlength="30" placeholder="${tt('stPh')}"><button class="btn outline" id="stAdd">${tt('addSt')}</button></div>
        <p class="muted small">🔒 ${tt('stNote')}</p></section>
      <section class="card"><h2>🎯 ${tt('tasks')}</h2>
        <div class="tasklist">${Object.entries(TASKS).map(([id, x]) => `<label class="tcheck"><input type="checkbox" data-task="${id}" ${(c.tasks || []).includes(id) ? 'checked' : ''}> ${x.icon} ${esc(pick(x.name))}</label>`).join('')}</div>
        <p class="muted small">${tt('tasksNote')}</p></section>
      <section class="card"><h2>📷 ${tt('lessonTitle')}</h2>
        <label class="field">${tt('lessonFor')}<select id="lessonNick">${(c.students || []).map((s) => `<option ${s === S.lessonNick ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></label>
        <label class="tcheck"><input type="checkbox" id="lessonConsent"> ${tt('lessonConsent')}</label>
        <button class="btn primary" id="lessonGo" disabled>${tt('lessonBtn')}</button></section>
      <p><button class="btn ghost small" id="leave">${tt('leave')}</button></p>
      <p class="disclaimer">ℹ️ ${t('disclaimer')}</p></main></div>`;
    bindLang(root);
    const $ = (s) => root.querySelector(s);
    root.querySelectorAll('[data-period]').forEach((b) => b.onclick = () => { S.period = b.dataset.period; render(); });
    $('#csv').onclick = csv;
    const addSt = () => { const v = $('#stIn').value.trim(); if (v && !(c.students || []).includes(v)) saveCls({ students: [...(c.students || []), v] }); render(); };
    $('#stAdd').onclick = addSt; $('#stIn').onkeydown = (e) => { if (e.key === 'Enter') addSt(); };
    root.querySelectorAll('[data-del]').forEach((b) => b.onclick = () => { saveCls({ students: c.students.filter((s) => s !== b.dataset.del) }); render(); });
    root.querySelectorAll('[data-task]').forEach((b) => b.onchange = () => saveCls({ tasks: [...root.querySelectorAll('[data-task]:checked')].map((x) => x.dataset.task) }));
    root.querySelectorAll('[data-mark]').forEach((inp) => inp.onchange = () => saveCls({ marks: { ...(cls().marks || {}), [inp.dataset.mark]: inp.value } }));
    const sync = () => { $('#lessonGo').disabled = !($('#lessonConsent').checked && $('#lessonNick').value); };
    $('#lessonConsent').onchange = sync; $('#lessonNick').onchange = () => { S.lessonNick = $('#lessonNick').value; sync(); };
    $('#lessonGo').onclick = () => {
      S.lessonNick = $('#lessonNick').value;
      setClass(c.code, S.lessonNick);
      // согласие урока хранится отдельно и не уходит родителю через синхронизацию
      set('lesson', { nick: S.lessonNick, ts: Date.now(), by: 'teacher' });
      open('#child', 'qadam-child');
    };
    $('#leave').onclick = () => confirmBox(tt('leaveQ'), t('exitYes'), t('exitNo'), () => { set('teacher', null); set('teacherResults', null); set('lesson', null); setClass(''); S.results = []; render(); });
  }

  render(); pull();
  setInterval(pull, 10000);
}