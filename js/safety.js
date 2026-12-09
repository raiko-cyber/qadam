// «Безопасность: приступ» (перенесено из Sözqanat по запросу мам детей с эпилепсией; эпилепсия часто сопутствует аутизму).
// НЕ распознаёт приступ и НЕ ставит диагноз: помощник для взрослого рядом с ребёнком.
// Таймер, первая помощь голосом, сигнал на 5-й минуте (103), SMS/WhatsApp близким с местом, дневник и отчёт для невролога.
import { get, set } from './store.js';
import { lang, langSwitch, bindLang } from './i18n.js';
import { speak, stopSpeech } from './speech.js';

const L = (ru, kk) => ({ ru, kk });
const P = (o) => (lang() === 'kk' ? o.kk : o.ru);
const ALERT_SEC = 300;
const STEPS = [
  L('Сохраняйте спокойствие. Время приступа уже идёт.', 'Сабыр сақтаңыз. Ұстама уақыты есептелуде.'),
  L('Уберите рядом твёрдые и острые предметы. Под голову положите что-то мягкое.', 'Айналадағы қатты және өткір заттарды алыңыз. Басының астына жұмсақ нәрсе қойыңыз.'),
  L('Ничего не кладите в рот. Не держите и не сдерживайте движения.', 'Аузына ештеңе салмаңыз. Қозғалысын ұстамаңыз.'),
  L('Когда судороги стихнут, уложите ребёнка на бок.', 'Тырысу басылғанда, баланы бір жағына жатқызыңыз.'),
  L('Будьте рядом, пока ребёнок полностью не придёт в себя.', 'Бала толық есін жиғанша қасында болыңыз.'),
];
const ALARM = L('Приступ длится больше пяти минут. Звоните сто три!', 'Ұстама бес минуттан асты. Жүз үшке қоңырау шалыңыз!');
const CALL103 = [L('приступ длится дольше 5 минут', 'ұстама 5 минуттан ұзаққа созылса'), L('приступы идут один за другим и ребёнок не приходит в себя', 'ұстама қайталанып, бала есін жимаса'),
  L('трудно дышать, синеют губы', 'тыныс алуы қиын, ерні көгерсе'), L('травма, приступ в воде', 'жарақат алса, ұстама суда болса'), L('это первый приступ в жизни', 'бұл өміріндегі алғашқы ұстама болса')];
const TRIG = [['sleep', L('Недосып', 'Ұйқысыздық')], ['fever', L('Температура', 'Қызу')], ['med', L('Пропуск лекарства', 'Дәрі ішілмеді')],
  ['stress', L('Стресс, испуг', 'Күйзеліс, қорқыныш')], ['screen', L('Яркий свет, экран', 'Жарқын жарық, экран')], ['unk', L('Не знаю', 'Білмеймін')]];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const mmss = (s) => String(s / 60 | 0).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
const hhmm = (d) => new Date(d).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
const dmy = (d) => new Date(d).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' });
const digits = (s) => String(s || '').replace(/[^\d+]/g, '');
const sos = () => get('sos', null) || { contacts: [], plan: '' };
const diary = () => get('seizures', []) || [];
const nick = () => get('consent')?.nick || '';

export function mountSafety(root) {
  const Z = { view: 'home', start: 0, tick: null, alarmed: false, step: 0, voice: true, lock: null, ended: null };
  const say = (o) => { if (Z.voice) speak(o, lang()); };
  function beep() {
    try { const a = new AudioContext(); [0, 0.35, 0.7].forEach((t0) => { const o = a.createOscillator(), g = a.createGain(); o.frequency.value = 880; o.connect(g).connect(a.destination); g.gain.setValueAtTime(0.35, a.currentTime + t0); o.start(a.currentTime + t0); o.stop(a.currentTime + t0 + 0.25); }); } catch {}
    navigator.vibrate?.([400, 150, 400, 150, 400]);
  }
  function stopTimer() { clearInterval(Z.tick); Z.tick = null; document.body.classList.remove('szalarm'); Z.lock?.release?.().catch(() => {}); Z.lock = null; stopSpeech(); }
  function start() {
    Z.start = Date.now(); Z.alarmed = false; Z.step = 0; Z.view = 'sos';
    navigator.wakeLock?.request('screen').then((l) => { Z.lock = l; }).catch(() => {});
    draw(); say(STEPS[0]);
    Z.tick = setInterval(tick, 500);
  }
  function tick() {
    const sec = (Date.now() - Z.start) / 1000 | 0;
    const el = root.querySelector('#sztime'); if (el) el.textContent = mmss(sec);
    const st = Math.min(STEPS.length - 1, sec / 15 | 0);
    if (st !== Z.step) { Z.step = st; root.querySelectorAll('.szsteps li').forEach((li, i) => li.classList.toggle('on', i === st)); if (sec < ALERT_SEC) say(STEPS[st]); }
    if (sec >= ALERT_SEC && !Z.alarmed) { Z.alarmed = true; document.body.classList.add('szalarm'); beep(); say(ALARM); }
    if (sec >= ALERT_SEC && sec % 30 === 0) beep();
  }
  const sosText = (where) => P(L('SOS Қадам: у ребёнка ' + nick() + ' приступ, начался в ' + hhmm(Z.start || Date.now()) + '.', 'SOS Қадам: ' + nick() + ' баланың ұстамасы ' + hhmm(Z.start || Date.now()) + ' басталды.')) + (where ? ' ' + P(L('Где: ', 'Қайда: ')) + where : '');
  function share() {
    const m = document.createElement('div'); m.className = 'szmodal';
    m.innerHTML = '<div class="szbox card"><h2>📨 ' + P(L('Сообщить близким', 'Жақындарға хабарлау')) + '</h2><p class="muted" id="szgeo"></p><div class="szlinks" id="szlinks"></div><button class="btn outline" id="szx">✕</button></div>';
    document.body.append(m); m.onclick = (e) => { if (e.target === m || e.target.id === 'szx') m.remove(); };
    const fill = (where) => {
      const txt = sosText(where), cs = sos().contacts.filter((c) => digits(c.p));
      m.querySelector('#szgeo').textContent = '📍 ' + (where ? P(L('Место добавлено в сообщение', 'Орын хабарламаға қосылды')) : P(L('Определяем место… (или без адреса)', 'Орын анықталуда… (немесе мекенжайсыз)')));
      m.querySelector('#szlinks').innerHTML = (cs.length
        ? '<a class="btn primary" href="sms:' + cs.map((c) => digits(c.p)).join(',') + '?body=' + encodeURIComponent(txt) + '">💬 SMS: ' + cs.map((c) => esc(c.n || c.p)).join(', ') + '</a>' + cs.map((c) => '<a class="btn outline" target="_blank" rel="noopener" href="https://wa.me/' + digits(c.p).replace('+', '') + '?text=' + encodeURIComponent(txt) + '">🟢 WhatsApp: ' + esc(c.n || c.p) + '</a>').join('')
        : '<p>' + P(L('Контакты ещё не добавлены (ниже, в «Настройках SOS»).', 'Байланыстар әлі қосылмаған («SOS баптаулары» бөлімінде).')) + '</p><a class="btn primary" href="sms:?body=' + encodeURIComponent(txt) + '">💬 SMS</a>') +
        '<p class="muted small">' + esc(txt) + '</p>';
    };
    fill('');
    navigator.geolocation?.getCurrentPosition((p) => fill('https://maps.google.com/?q=' + p.coords.latitude.toFixed(5) + ',' + p.coords.longitude.toFixed(5)), () => fill(''), { timeout: 5000, maximumAge: 60000 });
  }
  function finish() {
    const sec = (Date.now() - Z.start) / 1000 | 0; stopTimer();
    Z.ended = { id: Date.now().toString(36), at: Z.start, sec, trig: [], note: '' }; Z.view = 'end'; draw();
  }
  function vHome() {
    const s = sos(), d = diary(), last = d[0], m30 = d.filter((x) => Date.now() - x.at < 30 * 864e5);
    return '<section class="card szstart"><button class="btn szbig" id="szGo">🛡 ' + P(L('Приступ начался', 'Ұстама басталды')) + '</button>' +
      '<p class="muted">' + P(L('Одна кнопка: таймер, первая помощь голосом, сигнал на 5-й минуте, SMS близким с местом.', 'Бір батырма: таймер, алғашқы көмек дауыспен, 5-минутта белгі, жақындарға орнымен SMS.')) + '</p></section>' +
      '<section class="card"><h2>📒 ' + P(L('Дневник приступов', 'Ұстама күнделігі')) + '</h2>' +
      (d.length ? '<div class="szstat"><div><b>' + m30.length + '</b><small>' + P(L('за 30 дней', '30 күнде')) + '</small></div><div><b>' + mmss(Math.round(d.reduce((a, x) => a + x.sec, 0) / d.length)) + '</b><small>' + P(L('средняя длительность', 'орташа ұзақтығы')) + '</small></div><div><b>' + (last ? dmy(last.at) : '—') + '</b><small>' + P(L('последний', 'соңғысы')) + '</small></div></div>' +
        '<ul class="szlist">' + d.slice(0, 20).map((x) => '<li><b>' + dmy(x.at) + ' ' + hhmm(x.at) + '</b> · ' + mmss(x.sec) + (x.sec >= ALERT_SEC ? ' ⚠️' : '') + (x.trig.length ? ' · ' + x.trig.map((t) => P(TRIG.find((r) => r[0] === t)?.[1] || L(t, t))).join(', ') : '') + (x.note ? '<br><small>' + esc(x.note) + '</small>' : '') + '</li>').join('') + '</ul>' +
        '<div class="opts"><button class="btn outline" id="szReport">🩺 ' + P(L('Отчёт для невролога', 'Невропатологқа есеп')) + '</button><button class="btn outline" id="szAdd">＋ ' + P(L('Записать прошлый', 'Өткенін жазу')) + '</button></div>'
        : '<p class="muted">' + P(L('Пока пусто. После приступа запись появится здесь автоматически.', 'Әзірге бос. Ұстамадан кейін жазба осында өзі пайда болады.')) + '</p><button class="btn outline" id="szAdd">＋ ' + P(L('Записать прошлый', 'Өткенін жазу')) + '</button>') + '</section>' +
      '<section class="card"><h2>⚙️ ' + P(L('Настройки SOS', 'SOS баптаулары')) + '</h2>' +
      '<label>' + P(L('Близкие (имя и телефон)', 'Жақындар (аты мен телефоны)')) + '</label>' +
      [0, 1, 2].map((i) => '<div class="szrow"><input data-cn="' + i + '" placeholder="' + P(L('Имя', 'Аты')) + '" value="' + esc(s.contacts[i]?.n || '') + '"><input data-cp="' + i + '" inputmode="tel" placeholder="+7 7xx xxx xx xx" value="' + esc(s.contacts[i]?.p || '') + '"></div>').join('') +
      '<label>' + P(L('План врача (что дать, когда звонить)', 'Дәрігер жоспары (не беру, қашан қоңырау шалу)')) + '</label><textarea id="szPlan" rows="2">' + esc(s.plan) + '</textarea>' +
      '<button class="btn primary" id="szSave">' + P(L('Сохранить', 'Сақтау')) + '</button> <span class="small" id="szMsg"></span>' +
      '<p class="muted small">' + P(L('Данные хранятся только на этом устройстве и не отправляются на сервер.', 'Деректер тек осы құрылғыда сақталады, серверге жіберілмейді.')) + '</p></section>';
  }
  function vSos() {
    const s = sos();
    return '<section class="card sz"><div class="sztimer"><small>' + P(L('Идёт', 'Жалғасуда')) + '</small><b id="sztime">00:00</b><small>' + P(L('Начало ', 'Басталды ')) + hhmm(Z.start) + '</small></div>' +
      '<div class="szwarn">🚑 ' + P(L('Больше 5 минут: звоните 103!', '5 минуттан асты: 103-ке қоңырау шалыңыз!')) + '</div>' +
      '<div class="szacts"><a class="btn szred" href="tel:103">📞 103</a><button class="btn primary" id="szSms">📨 ' + P(L('Сообщить близким', 'Жақындарға хабарлау')) + '</button><button class="btn outline" id="szVoice">' + (Z.voice ? '🔊' : '🔇') + ' ' + P(L('Голос', 'Дауыс')) + '</button></div>' +
      (s.plan ? '<p class="szplan">🩺 <b>' + P(L('План врача:', 'Дәрігер жоспары:')) + '</b> ' + esc(s.plan) + '</p>' : '') +
      '<h3>' + P(L('Что делать', 'Не істеу керек')) + '</h3><ol class="szsteps">' + STEPS.map((x, i) => '<li class="' + (i === Z.step ? 'on' : '') + '">' + P(x) + '</li>').join('') + '</ol>' +
      '<h3>📞 ' + P(L('Сразу звоните 103, если:', '103-ке бірден қоңырау шалыңыз, егер:')) + '</h3><ul>' + CALL103.map((c) => '<li>' + P(c) + '</li>').join('') + '</ul>' +
      '<button class="btn primary szend" id="szEnd">✅ ' + P(L('Приступ закончился', 'Ұстама аяқталды')) + '</button>' +
      '<p class="muted small">' + P(L('Қадам не распознаёт приступы и не ставит диагноз. Это подсказка для взрослого, решения принимает врач.', 'Қадам ұстаманы анықтамайды және диагноз қоймайды. Бұл ересекке көмекші, шешімді дәрігер қабылдайды.')) + '</p></section>';
  }
  function vEnd() {
    const e = Z.ended;
    return '<section class="card"><h2>✅ ' + P(L('Приступ записан', 'Ұстама жазылды')) + '</h2><p>' + dmy(e.at) + ' ' + hhmm(e.at) + ' · <b>' + mmss(e.sec) + '</b></p>' +
      '<label>' + P(L('Что могло спровоцировать?', 'Неден болуы мүмкін?')) + '</label><div class="opts szchips">' + TRIG.map(([id, l]) => '<button class="opt" data-tr="' + id + '">' + P(l) + '</button>').join('') + '</div>' +
      '<label>' + P(L('Заметка (необязательно)', 'Жазба (міндетті емес)')) + '</label><textarea id="szNote" rows="2"></textarea>' +
      '<button class="btn primary" id="szKeep">' + P(L('Сохранить в дневник', 'Күнделікке сақтау')) + '</button></section>';
  }
  function report() {
    const d = diary(), w = window.open('', '_blank'); if (!w) return;
    const cnt = {}; d.forEach((x) => x.trig.forEach((t) => { cnt[t] = (cnt[t] || 0) + 1; }));
    w.document.write('<meta charset="utf-8"><title>Қадам</title><body style="font-family:sans-serif;max-width:720px;margin:24px auto"><h1>' + P(L('Дневник приступов', 'Ұстама күнделігі')) + ' · ' + esc(nick()) + '</h1><p>' + P(L('Записей: ', 'Жазбалар: ')) + d.length + ' · ' + P(L('за 30 дней: ', '30 күнде: ')) + d.filter((x) => Date.now() - x.at < 30 * 864e5).length + '</p>' +
      '<p>' + P(L('Частые триггеры: ', 'Жиі себептер: ')) + (Object.entries(cnt).sort((a, b) => b[1] - a[1]).map(([t, n]) => P(TRIG.find((r) => r[0] === t)?.[1] || L(t, t)) + ' (' + n + ')').join(', ') || '—') + '</p>' +
      '<table border="1" cellpadding="6" style="border-collapse:collapse;width:100%"><tr><th>' + P(L('Дата', 'Күні')) + '</th><th>' + P(L('Время', 'Уақыты')) + '</th><th>' + P(L('Длительность', 'Ұзақтығы')) + '</th><th>' + P(L('Триггеры', 'Себептер')) + '</th><th>' + P(L('Заметка', 'Жазба')) + '</th></tr>' +
      d.map((x) => '<tr><td>' + dmy(x.at) + '</td><td>' + hhmm(x.at) + '</td><td>' + mmss(x.sec) + '</td><td>' + x.trig.map((t) => P(TRIG.find((r) => r[0] === t)?.[1] || L(t, t))).join(', ') + '</td><td>' + esc(x.note) + '</td></tr>').join('') + '</table>' +
      '<p style="color:#666">' + P(L('Записи ведёт родитель. Это не медицинский документ и не диагноз.', 'Жазбаларды ата-ана жүргізеді. Бұл медициналық құжат немесе диагноз емес.')) + '</p><script>print()<\/script>');
    w.document.close();
  }
  function draw() {
    root.innerHTML = '<div class="parent safety"><header class="phead"><a class="btn small outline" href="#parent">← ' + P(L('Родитель', 'Ата-ана')) + '</a><span class="logo">🛡 ' + P(L('Безопасность: приступ', 'Қауіпсіздік: ұстама')) + '</span>' + langSwitch() + '</header>' +
      (Z.view === 'sos' ? vSos() : Z.view === 'end' ? vEnd() : vHome()) + '</div>';
    bindLang(root);
    const $ = (s) => root.querySelector(s);
    $('#szGo') && ($('#szGo').onclick = start);
    $('#szSms') && ($('#szSms').onclick = share);
    $('#szVoice') && ($('#szVoice').onclick = () => { Z.voice = !Z.voice; if (!Z.voice) stopSpeech(); $('#szVoice').textContent = (Z.voice ? '🔊 ' : '🔇 ') + P(L('Голос', 'Дауыс')); });
    $('#szEnd') && ($('#szEnd').onclick = finish);
    $('#szReport') && ($('#szReport').onclick = report);
    $('#szAdd') && ($('#szAdd').onclick = () => { const m = prompt(P(L('Сколько минут длился приступ?', 'Ұстама неше минутқа созылды?')), '2'); if (m == null) return; Z.start = Date.now(); Z.ended = { id: Date.now().toString(36), at: Date.now(), sec: Math.max(0, Math.round(parseFloat(m) * 60) || 0), trig: [], note: '' }; Z.view = 'end'; draw(); });
    root.querySelectorAll('[data-tr]').forEach((b) => { b.onclick = () => { const t = b.dataset.tr, a = Z.ended.trig; const i = a.indexOf(t); if (i < 0) a.push(t); else a.splice(i, 1); b.classList.toggle('on', i < 0); }; });
    $('#szKeep') && ($('#szKeep').onclick = () => { Z.ended.note = $('#szNote').value.trim().slice(0, 300); set('seizures', [Z.ended, ...diary()].slice(0, 500)); Z.view = 'home'; Z.start = 0; draw(); });
    $('#szSave') && ($('#szSave').onclick = () => {
      const contacts = [0, 1, 2].map((i) => ({ n: root.querySelector('[data-cn="' + i + '"]').value.trim().slice(0, 40), p: digits(root.querySelector('[data-cp="' + i + '"]').value).slice(0, 16) })).filter((c) => c.p);
      set('sos', { contacts, plan: $('#szPlan').value.trim().slice(0, 300) }); $('#szMsg').textContent = '✅ ' + P(L('Сохранено', 'Сақталды'));
    });
  }
  addEventListener('pagehide', stopTimer);
  if (location.hash.includes('start')) start(); else draw();
}
