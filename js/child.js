// Экран ребёнка: «Смотри — Повтори». Слева образец (видео/анимация), справа ребёнок видит себя.
// Камера обязательна, лестница форматов, сигнал «нужна помощь» с подтверждением от взрослого.
import { get, set, update, onChange, uid, sweepStale } from './store.js';
import { t, lang, pick } from './i18n.js';
import { TASKS, THEMES, instructionMap, figureSVG, demoHTML, ladderFor, mediaReady, interestOf } from './tasks.js';
import { speak, stopSpeech, chime, melody } from './speech.js';
import { settings } from './settings.js';
import { startCamera, stopCamera, Tracker, makeDetector } from './vision.js';
import { mascotSVG } from './mascot.js';
import { mountCards } from './cards.js';
import { guard } from './nav.js';

/** Награда-сценка по интересу ребёнка: 2–3 секунды мягкого движения, без вспышек. */
export function rewardScene(interest, icon) {
  const lumik = mascotSVG('lumik rs-lumik');
  switch (interest) {
    case 'star': return `<div class="rscene rs-star"><svg viewBox="0 0 300 200" class="constel"><polyline points="40,150 85,95 140,120 175,55 225,80 260,35" class="cl-line"/>${[[40,150],[85,95],[140,120],[175,55],[225,80],[260,35]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="7" class="cl-dot" style="animation-delay:${i * 0.35}s"/>`).join('')}</svg>${lumik}</div>`;
    case 'space': return `<div class="rscene rs-space"><span class="rocket">🚀</span><i class="trail"></i>${lumik}</div>`;
    case 'train': return `<div class="rscene rs-train"><span class="train">🚂🚃🚃<i class="puff"></i><i class="puff p2"></i></span>${lumik}</div>`;
    case 'cars': return `<div class="rscene rs-train"><span class="train">🚗</span>${lumik}</div>`;
    case 'water': return `<div class="rscene rs-water">${'<i class="bub"></i>'.repeat(7)}${lumik}</div>`;
    case 'music': return `<div class="rscene rs-music"><span class="note">♪</span><span class="note n2">♫</span><span class="note n3">♪</span><span class="note n4">♬</span>${lumik}</div>`;
    default: return `<div class="rscene rs-parade"><span class="parade">${icon}</span><span class="parade p2">${icon}</span><span class="parade p3">${icon}</span>${lumik}</div>`;
  }
}

const ATTEMPT_MS = 10000;          // 10 с без нужного движения = неудачная попытка (15 с — «больше времени»)
const ATTEMPTS_PER_LEVEL = 2;
const NOFRAME_NOTIFY_MS = 45000;   // ребёнка нет в кадре 45 с — сообщаем родителю
const SESSION_MAX_MS = 180000;     // камера не работает дольше 3 минут подряд без результата
const SESSION_LIMIT = 3;           // сам выбрал тему — не больше 3 заданий за 15 минут
const SESSION_WINDOW = 15 * 60000;
const DEFAULT_PROFILE = { format: 'mixed', steps: 1, quiet: true, warnChanges: true, calmPraise: true };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const STAGE_PHASES = ['check', 'task', 'help', 'done'];
const RESUMABLE = ['assigned', 'active', 'help'];

export function mountChild(root) {
  const S = { phase: 'idle', stream: null, tracker: null, okFrames: 0, issue: null };

  const profile = () => get('profile') || DEFAULT_PROFILE;
  const task = () => get('task');
  const attemptMs = () => (profile().moreTime ? 15000 : ATTEMPT_MS);
  const fmtNow = () => (S.phase === 'help' ? 'mixed' : S.ladder?.[S.level]);
  const writeLive = (extra = {}) => set('live', {
    phase: S.phase, taskId: S.taskId || null, format: fmtNow() || null, level: S.level ?? 0, levels: S.ladder?.length || 0,
    attempt: S.attempt ?? 0, issue: S.issue, resting: !!S.resting, hidden: document.hidden, recId: S.recId || null, ts: Date.now(), ...extra,
  });
  const rec = () => (get('log', []) || []).find((x) => x.id === S.recId) || {};
  const log = (patch) => update('log', (l) => {
    l = l || []; const i = l.findIndex((x) => x.id === S.recId);
    if (i >= 0) l[i] = { ...l[i], ...patch }; else l.push({ id: S.recId, ...patch });
    return l.slice(-200);
  }, []);
  const notify = (type, reason) => update('notes', (n) => [{ id: uid(), ts: Date.now(), type, reason, taskId: S.taskId, recId: S.recId, read: false }, ...(n || [])].slice(0, 50), []);
  const notifyOnce = (type, reason) => {        // не засыпаем родителя одинаковыми сообщениями
    const n = (get('notes', []) || []).find((x) => x.type === type && x.reason === reason && x.recId === S.recId && Date.now() - x.ts < 120000);
    if (!n) notify(type, reason);
  };

  function setPhase(p) { S.phase = p; writeLive(); render(); }

  function syncWithTask() {
    const tk = TASKS[task()?.taskId] ? task() : null;     // неизвестное задание (чужие данные) игнорируем
    if (tk && RESUMABLE.includes(tk.status) && S.phase === 'idle') { S.taskId = tk.taskId; S.recId = tk.id; setPhase('ready'); }
    else if (!tk && !['idle', 'finish'].includes(S.phase)) { cleanup(); setPhase('idle'); }
    else if (tk && tk.id !== S.recId && S.phase !== 'idle') { cleanup(); S.phase = 'idle'; syncWithTask(); }
    else render();
  }

  // ребёнок сам выбрал тему (только с согласия родителя и с лимитом короткой сессии)
  // на уроке у учителя лимит и звёзды считаются для каждого ученика отдельно
  const pupil = () => get('class')?.nick || null;
  // в демо лимита нет: на показе можно пройти сколько угодно заданий
  const limitReached = () => !get('consent')?.demo && recentSelf() >= SESSION_LIMIT;
  const recentSelf = () => (get('log', []) || []).filter((r) => r.source === 'child' && (!pupil() || r.nick === pupil()) && Date.now() - (r.startedAt || 0) < SESSION_WINDOW).length;
  // сколько заданий ребёнок (или этот ученик на уроке) сделал сегодня — после 3 открывается игра-награда
  const doneTodayCount = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return (get('log', []) || []).filter((r) => ['done', 'done_help'].includes(r.result) && (r.endedAt || 0) >= d.getTime() && (!pupil() || r.nick === pupil())).length; };
  const airBtn = () => doneTodayCount() >= 3 ? `<a class="btn primary huge air-go" href="games/air-strings.html">🎻 ${t('airGo')}</a>` : '';
  const starsNow = () => pupil() ? Math.max((get('pupilStars') || {})[pupil()] || 0, (get('log', []) || []).filter((r) => r.nick === pupil() && ['done', 'done_help'].includes(r.result)).length) : get('stars', 0);
  function chooseTask(id, src = 'child') {
    if (src === 'child' && limitReached()) { render(); return; }   // задания учителя не съедают лимит
    set('task', { id: uid(), taskId: id, assignedAt: Date.now(), status: 'assigned', source: src });
    if (S.phase === 'ready') startTask();
  }

  // ---------- камера ----------
  async function startTask() {
    if (S.starting) return;
    S.starting = true;
    setPhase('loading');
    const tk = TASKS[S.taskId];
    try {
      S.video = root.querySelector('#cv');
      S.stream = await startCamera(S.video);
      S.tracker = new Tracker(S.video, root.querySelector('#cc'), onFrame, { face: !!tk.face, req: { ...tk.frame, sit: settings().posture === 'sit' } });
      await S.tracker.start().catch(() => { throw Object.assign(new Error('model'), { code: 'model' }); });
      S.okFrames = 0; S.checkTime = 0; S.outTime = 0; S.sessionTime = 0; S.lastNow = 0; S.noframeSaid = false;
      S.resumeHelp = task()?.status === 'help';
      update('task', (x) => x && { ...x, status: S.resumeHelp ? 'help' : 'active' });
      // перезагрузка вкладки посреди задания: историю не стираем
      if (!rec().startedAt) log({ nick: get('class')?.nick, classCode: get('class')?.code, taskId: S.taskId, assignedAt: task()?.assignedAt, source: task()?.source || 'parent', startedAt: Date.now(), result: 'active', formatsTried: [], notUnderstood: 0, understood: 0 });
      S.checkTime = 0;
      setPhase('check');
    } catch (e) {
      cleanup();
      S.camErr = e.code || 'unsupported';
      notifyOnce('camera', 'camera:' + S.camErr);
      setPhase('camerr');
    } finally { S.starting = false; }
  }
  function cleanup() {
    S.tracker?.stop(); S.tracker = null;
    stopCamera(S.stream, S.video); S.stream = null;
    stopSpeech(); clearTimeout(S.toastT); clearTimeout(S.finishT); clearTimeout(S.switchT);
    S.switching = false; S.speaking = false;
  }

  // ---------- кадр ----------
  function onFrame({ lm, blend, quality, now }) {
    const dt = S.lastNow ? Math.min(now - S.lastNow, 200) : 0; S.lastNow = now;
    const issue = quality.ok ? null : quality.issue;
    if (issue !== S.issue) { S.issue = issue; writeLive(); showIssue(); }
    if (S.resting || document.hidden) return;              // отдых или вкладка свёрнута — ничего не считаем

    if (['check', 'task', 'help'].includes(S.phase)) {
      // ограничение сессии: камера не работает бесконечно
      S.sessionTime += dt;
      S.outTime = quality.ok ? 0 : S.outTime + dt;
      if (S.outTime > NOFRAME_NOTIFY_MS && !S.noframeSaid) { S.noframeSaid = true; notifyOnce('camera', 'camera:noframe'); }
      if (S.sessionTime > SESSION_MAX_MS) return endLater();
    }
    if (S.phase === 'check') {
      S.okFrames = quality.ok ? S.okFrames + 1 : 0;
      // кого-то видно, но кадр неидеальный (близко, руки не видны) — через 6 с всё равно начинаем, чтобы не застрять
      S.checkTime = (S.checkTime || 0) + ((lm && lm.length) || blend ? dt : 0);
      if (S.okFrames > 12 || S.checkTime > 6000) beginLadder();
      return;
    }
    if (S.phase !== 'task' && S.phase !== 'help') return;
    if (!quality.ok) return;                                // не в кадре / темно — не засчитываем, ждём
    const r = S.detector(lm, { blend, now });
    const bar = root.querySelector('.meter i'); if (bar) bar.style.width = Math.round(r.progress * 100) + '%';
    root.querySelector('.pane.me')?.classList.toggle('doing', !!r.active || r.progress > 0.05);   // ребёнок видит: «вижу, что делаешь»
    if (r.done) return success();
    if (TASKS[S.taskId].duration && r.progress >= 0.5 && !S.halfSaid) { S.halfSaid = true; toast(t('almost')); }
    if (S.phase !== 'task' || S.speaking || S.switching) return;
    // «почти делает» продлевает попытку, но не бесконечно: потолок на ступень
    S.levelTime += dt;
    S.elapsed = r.active ? 0 : S.elapsed + dt;
    if (S.elapsed >= attemptMs()) failedAttempt();
    else if (S.levelTime >= attemptMs() * ATTEMPTS_PER_LEVEL + 10000) nextLevel();
  }

  // ---------- лестница форматов ----------
  function beginLadder() {
    S.ladder = ladderFor(profile().format, settings().sound === 'off');
    S.level = 0; S.attempt = 0; S.elapsed = 0; S.halfSaid = false;
    if (S.resumeHelp) { S.phase = 'help'; S.helpReason = rec().helpReason || 'ladder'; present(); return; }
    // камера на планшете заработала и ребёнок в кадре — у родителя проверка камеры считается пройденной
    if (!get('camcheck')?.ok) set('camcheck', { ok: true, ts: Date.now(), by: 'child' });
    setPhase('task');
    present();
  }
  function present() {
    const fmt = fmtNow();
    S.detector = makeDetector(S.taskId); S.elapsed = 0; S.levelTime = 0; S.understoodLevel = false;
    log({ formatsTried: [...new Set([...(rec().formatsTried || []), fmt])] });
    writeLive();
    render();
    applySlow();
    if (fmt !== 'picture') say();
  }
  function applySlow() {
    const v = root.querySelector('.demo-video');
    if (v) v.playbackRate = fmtNow() === 'slow' ? 0.6 : 1;
  }
  async function say() {
    const fmt = fmtNow();
    if (fmt === 'picture' || !fmt) return;
    S.speaking = true;
    await speak(instructionMap(S.taskId, profile().steps), lang(), { quiet: profile().quiet, slow: fmt === 'slow' });
    S.speaking = false;
  }
  function failedAttempt() {
    S.attempt++;
    if (S.attempt < ATTEMPTS_PER_LEVEL) { S.elapsed = 0; S.detector = makeDetector(S.taskId); writeLive(); toast(t('again')); say(); }
    else nextLevel();
  }
  function nextLevel() {
    if (S.switching || S.phase !== 'task') return;       // защита от двойного нажатия
    S.level++; S.attempt = 0;
    if (S.level >= S.ladder.length) return needHelp('ladder');
    if (profile().warnChanges) {
      S.switching = true; toast(t('otherWay'));
      speak({ ru: 'Сейчас покажу по-другому.', kk: 'Қазір басқаша көрсетемін.' }, lang(), { quiet: true })
        .then(() => { S.switchT = setTimeout(() => { S.switching = false; if (S.phase === 'task') present(); }, 600); });
      writeLive();
    } else present();
  }
  function needHelp(reason) {
    if (S.phase === 'help' || !['task', 'check'].includes(S.phase)) return;
    S.helpReason = reason;
    notify('help', reason);
    update('task', (x) => x && { ...x, status: 'help' });
    log({ result: 'help', helpReason: reason, helpAt: Date.now() });
    S.phase = 'help';
    S.sessionTime = 0;
    present();
    // обещаем только то, что правда: взрослого позвали; «идёт» — после ответа взрослого
    speak({ ru: 'Мы позвали взрослого.', kk: 'Ересекті шақырдық.' }, lang(), { quiet: true });
  }
  const acked = () => { const a = get('ack'); return a && a.recId === S.recId; };
  function onAck() {
    if (S.phase !== 'help' || !acked()) return;
    render();
    speak({ ru: 'Взрослый идёт. Сделаем вместе!', kk: 'Ересек келе жатыр. Бірге жасайық!' }, lang(), { quiet: true });
  }
  function success() {
    const fmt = fmtNow();
    const withHelp = S.phase === 'help';
    S.phase = 'done';
    stopSpeech();
    log({ result: withHelp ? 'done_help' : 'done', format: fmt, level: S.level, endedAt: Date.now() });
    update('stars', (s) => (s || 0) + 1, 0);
    if (pupil()) update('pupilStars', (m) => ({ ...(m || {}), [pupil()]: ((m || {})[pupil()] || 0) + 1 }), {});   // звёзды ученика не пропадают, когда отчёт обрезается
    update('task', (x) => x && { ...x, status: 'done', doneAt: Date.now() });
    notify('done', withHelp ? 'withHelp' : 'self');
    writeLive({ format: fmt });
    render();
    if (profile().interest === 'music') melody(profile().quiet); else chime(profile().quiet);
    speak(TASKS[S.taskId].praise, lang(), { quiet: profile().quiet });
    const recId = S.recId;
    S.finishT = setTimeout(() => {           // короткая сессия — чёткое завершение, камера выключается
      if (S.recId !== recId || S.phase !== 'done') return;   // за это время могли дать новое задание
      cleanup();
      S.endKind = 'done'; S.phase = 'finish'; writeLive(); render();
      speak({ ru: 'Всё, закончили!', kk: 'Болды, аяқтадық!' }, lang(), { quiet: profile().quiet });
    }, 3500);
  }
  /** Сессия затянулась: мягко заканчиваем без слова «ошибка», камеру выключаем. */
  function endLater() {
    const wasHelp = S.phase === 'help';
    cleanup();
    if (S.recId) log({ result: wasHelp || rec().helpReason ? 'help' : 'stopped', endedAt: Date.now(), endedBy: 'timeout' });
    update('task', (x) => x && x.id === S.recId ? { ...x, status: 'ended' } : x);
    S.endKind = 'later'; S.phase = 'finish'; writeLive(); render();
    speak({ ru: 'Закончим в другой раз.', kk: 'Басқа уақытта жалғастырамыз.' }, lang(), { quiet: true });
  }

  // ---------- карточки и выход ----------
  function openCards() {
    const ov = root.querySelector('.cardsov'); ov.hidden = false;
    mountCards(ov, { onClose: () => { ov.hidden = true; ov.textContent = ''; } });
  }
  /** «Мои шаги»: дорожка со светлячками за выполненные задания — без цифр и оценок. */
  function openSteps() {
    const done = (get('log', []) || []).filter((r) => r.result === 'done' || r.result === 'done_help').slice(-24);
    const ov = document.createElement('div'); ov.className = 'stepsov'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true');
    const box = document.createElement('div'); box.className = 'steps-box';
    const h = document.createElement('h2'); h.textContent = '✨ ' + t('stepsTitle'); box.append(h);
    const W = 900, H = 260, n = Math.max(done.length, 1);
    const pt = (i) => { const x = 50 + (W - 160) * (n === 1 ? 0.5 : i / (n - 1)); return [x, H / 2 + Math.sin(i * 0.9) * 70]; };
    let path = 'M20 ' + H / 2; for (let i = 0; i < n; i++) { const [x, y] = pt(i); path += ' L' + x.toFixed(0) + ' ' + y.toFixed(0); } path += ' L' + (W - 60) + ' ' + H / 2;
    const flies = done.map((r, i) => { const [x, y] = pt(i); return '<g class="sfly" style="animation-delay:' + (-i * 0.37).toFixed(2) + 's"><circle cx="' + x.toFixed(0) + '" cy="' + y.toFixed(0) + '" r="22" class="sglow"/><circle cx="' + x.toFixed(0) + '" cy="' + y.toFixed(0) + '" r="9" class="score"/></g>'; }).join('');
    const svg = document.createElement('div'); svg.className = 'steps-path';
    svg.innerHTML = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + t('stepsSub') + '"><path d="' + path + '" class="sroad"/>' + flies + '</svg>';   // только числа и наши классы
    const lum = document.createElement('div'); lum.className = 'steps-lumik'; lum.innerHTML = mascotSVG('lumik idle-lumik happy');
    box.append(svg, lum);
    const p = document.createElement('p'); p.className = 'steps-note'; p.textContent = done.length ? t('stepsSub') : t('stepsEmpty'); box.append(p);
    const x = document.createElement('button'); x.className = 'btn primary huge'; x.id = 'stepsClose'; x.textContent = t('close'); x.onclick = () => ov.remove();
    box.append(x); ov.append(box); root.append(ov); x.focus();
    speak({ ru: done.length ? 'Смотри, сколько светлячков ты зажёг!' : 'Сделай задание — и загорится светлячок.', kk: done.length ? 'Қара, қанша жарқырауық жақтың!' : 'Тапсырманы жаса — жарқырауық жанады.' }, lang(), { quiet: true });
  }
  function askExit(target) { S.exitTarget = target; root.querySelector('.exitov').hidden = false; }
  // «Назад»/«Домой»/системная «назад» во время задания не выкидывают сразу — сначала вопрос «Закончить?»
  guard.busy = () => STAGE_PHASES.includes(S.phase) && S.phase !== 'done' && !S.leaving;
  guard.ask = (target) => askExit(target);
  /** Выход: задание (если шло) мягко заканчивается, камера выключается, Лумик прощается. */
  function exitNow() {
    root.querySelector('.exitov').hidden = true;
    const target = S.exitTarget ?? ''; S.exitTarget = null; S.leaving = true;
    if (STAGE_PHASES.includes(S.phase) || S.phase === 'ready') {
      const wasHelp = S.phase === 'help';
      cleanup();
      if (S.recId && rec().result === 'active') log({ result: wasHelp ? 'help' : 'stopped', endedAt: Date.now(), endedBy: 'exit' });
      update('task', (x) => x && x.id === S.recId ? { ...x, status: 'ended' } : x);
    }
    S.phase = 'idle'; S.taskId = null; S.recId = null; writeLive();
    const bye = document.createElement('div'); bye.className = 'byeov';
    bye.innerHTML = mascotSVG('lumik bye-lumik');
    const h = document.createElement('h1'); h.textContent = t('bye'); bye.append(h);
    root.append(bye);
    speak({ ru: 'До встречи! Ты молодец.', kk: 'Сау бол! Жарайсың.' }, lang(), { quiet: true });
    setTimeout(() => { if (target === 'back') history.back(); else location.hash = target; }, 2600);
  }

  // ---------- спокойный уголок ----------
  function openRest() {
    S.resting = true; stopSpeech();
    if (S.recId && STAGE_PHASES.includes(S.phase)) log({ rests: (rec().rests || 0) + 1 });
    writeLive();
    const ov = root.querySelector('.restov'); ov.hidden = false;
    ov.querySelector('h2').textContent = t('restTitle');
    ov.querySelector('.breathe-t').textContent = t('breathe');
    ov.querySelector('#restBack').textContent = '↩ ' + t('restBack');
  }
  function closeRest() {
    S.resting = false; S.elapsed = 0;
    root.querySelector('.restov').hidden = true;
    writeLive();
  }

  // ---------- UI ----------
  function toast(text) {
    const el = root.querySelector('.ctoast'); if (!el) return;
    el.textContent = text; el.classList.add('show');
    clearTimeout(S.toastT); S.toastT = setTimeout(() => el.classList.remove('show'), 2600);
  }
  function showIssue() {
    const el = root.querySelector('.issue'); if (!el) return;
    const show = S.issue && S.issue !== 'dim';
    el.hidden = !show;
    if (show) el.textContent = t('c_' + S.issue);
  }
  function planHTML() {
    const steps = [['📷', 'planCam'], ['👀', 'planLook'], ['🙋', 'planDo'], [interestOf(profile()).icon, 'planReward']];
    const cur = { check: [0], task: [1, 2], help: [1, 2], done: [3] }[S.phase] || [0];
    const doneUpTo = Math.min(...cur);
    return steps.map(([ic, k], i) => `<span class="step ${cur.includes(i) ? 'now' : i < doneUpTo ? 'past' : ''}">${i < doneUpTo ? '✓' : ic} ${t(k)}</span>`).join('<span class="arr">→</span>');
  }
  function topicsHTML() {
    // задания от учителя — сверху; ✓ если этот ребёнок уже сделал сегодня
    const ct = (get('classTasks') || []).filter((id) => TASKS[id]);
    const day = new Date(); day.setHours(0, 0, 0, 0);
    const nick = get('class')?.nick;
    const doneToday = new Set((get('log', []) || []).filter((r) => ['done', 'done_help'].includes(r.result) && (r.endedAt || 0) >= day.getTime() && (!nick || r.nick === nick)).map((r) => r.taskId));
    const teacher = ct.length ? `<div class="theme fromteacher"><h3>📌 ${t('fromTeacher')}</h3><div class="topics">
      ${ct.map((id) => `<button class="topic ${doneToday.has(id) ? 'did' : ''}" data-topic="${id}" data-src="teacher"><span>${doneToday.has(id) ? '✓' : TASKS[id].icon}</span>${pick(TASKS[id].name)}</button>`).join('')}</div></div>` : '';
    const left = Math.max(0, 3 - doneTodayCount());
    const air = left ? `<span class="topic meet-go air-go locked"><span>🎻</span>${t('airLocked', { n: left })}</span>` : `<a class="topic meet-go air-go" id="airGo" href="games/air-strings.html"><span>🎻</span>${t('airGo')}</a>`;
    const meetCard = `<div class="theme meetentry"><a class="topic meet-go" id="meetGo" href="#meet"><span>🎒</span><span class="tg-t">${t('meetGo')}<small>${t('childTest')}</small></span></a><a class="topic meet-go abc-go" id="abcGo" href="#abc"><span>🔤</span>${t('abcGo')}</a><a class="topic meet-go cards-go" id="cardsGo" href="#cards"><span>💬</span><span class="tg-t">${t('cards')}<small>${t('cardsSub')}</small></span></a><button class="topic meet-go steps-go" id="stepsGo" type="button"><span>✨</span><span class="tg-t">${t('stepsTitle')}<small>${t('stepsSub')}</small></span></button>${air}</div>`;
    return teacher + meetCard + Object.entries(THEMES).map(([th, T]) => `<div class="theme" data-theme="${th}"><h3>${T.icon} ${pick(T)}</h3><div class="topics">
      ${Object.entries(TASKS).filter(([, x]) => x.theme === th).map(([id, x]) => `<button class="topic" data-topic="${id}"><span>${x.icon}</span>${pick(x.name)}</button>`).join('')}
      </div></div>`).join('');
  }

  function render() {
    const p = profile(), stars = starsNow(), l = lang();
    const tk = TASKS[S.taskId];
    if (!root.querySelector('.child')) {
      // видео камеры создаём один раз, чтобы перерисовка не обрывала поток
      root.innerHTML = `<div class="child"><header class="chead"><span class="logo">Қадам</span><span class="cstars"></span><button class="btn cardsbtn" id="cardsBtn">💬 <span></span></button><button class="btn restbtn" id="restBtn">🫧 <span></span></button><button class="btn exitbtn" id="exitBtn">🚪 <span></span></button></header>
        <div class="cardsov" hidden></div>
        <div class="exitov" hidden><div class="exit-box">${mascotSVG('lumik exit-lumik')}<h2 class="exit-q"></h2><div class="exit-row"><button class="pcard" id="exitYes"><span class="pc-ic">🚪</span><b></b></button><button class="pcard" id="exitNo"><span class="pc-ic">↩️</span><b></b></button></div></div></div>
        <nav class="plan" hidden></nav>
        <section class="cfull"></section>
        <section class="stage" hidden>
          <div class="pane demo"><div class="plabel">👀 <span class="l-look"></span></div><div class="demo-body"></div></div>
          <div class="pane me"><div class="plabel">🪞 <span class="l-you"></span></div>
            <div class="camwrap"><video id="cv" playsinline muted></video><canvas id="cc"></canvas><div class="issue" hidden></div></div>
            <div class="meter"><i></i></div></div>
        </section>
        <section class="cbottom"></section><div class="ctoast" role="status"></div>
        <div class="restov" hidden><div class="bubbles-bg"><i></i><i></i><i></i><i></i><i></i><i></i></div>
          <h2></h2><div class="breathe">${mascotSVG('lumik rest-lumik')}</div><p class="breathe-t"></p><button class="btn primary huge" id="restBack"></button></div></div>`;
      root.querySelector('#restBtn').onclick = openRest;
      root.querySelector('#cardsBtn').onclick = openCards;
      root.querySelector('#exitBtn').onclick = () => askExit('');
      root.querySelector('#exitNo').onclick = () => { root.querySelector('.exitov').hidden = true; };
      root.querySelector('#exitYes').onclick = exitNow;
      root.querySelector('#restBack').onclick = closeRest;
    }
    let full = '', demo = '', bottom = '';
    switch (S.phase) {
      case 'idle':
        if (!get('consent') && !get('lesson')) { full = `<div class="center">${mascotSVG('lumik idle-lumik')}<h1>${t('noConsent')}</h1><p class="muted">${t('noConsentSub')}</p></div>`; break; }
        if (limitReached()) { full = `<div class="center"><div class="big-emoji">🌙</div><h1>${t('sessionDone')}</h1><div class="stars">${interestOf(p).icon.repeat(Math.min(stars, 10))}</div>${airBtn()}</div>${topicsHTML().split('<div class="theme meetentry">')[0]}`; break; }
        full = `<div class="center hello">${mascotSVG('lumik idle-lumik')}<div>${get('class')?.nick ? `<p class="whoami">🙂 ${esc(get('class').nick)}</p>` : ''}<h1>${t('chooseTopic')}</h1><div class="stars">${interestOf(p).icon.repeat(Math.min(stars, 10))}</div></div></div>${topicsHTML()}`; break;
      case 'ready':
        full = `<div class="center"><h1>${t('newTask')}</h1>
          <div class="firstthen"><div class="ft"><small>${t('first')}</small><span>${tk.icon}</span><b>${pick(tk.name)}</b></div>
            <div class="ftarr">→</div><div class="ft then"><small>${t('then')}</small><span>${interestOf(p).icon}</span><b>${pick(interestOf(p))}</b></div></div>
          <button class="btn primary huge" id="go">📷 ${t('start')}</button></div>`; break;
      case 'loading':
        // Лумик «думает», пока грузится камера и модель
        full = `<div class="center thinking" role="status">${mascotSVG('lumik think-lumik')}<h2>${t('loading')}</h2><div class="think-dots" aria-hidden="true"><i></i><i></i><i></i></div></div>`; break;
      case 'camerr':
        full = `<div class="center"><div class="big-emoji">📷</div><h1>${t('childCamErr')}</h1><p class="muted">${t('e_' + S.camErr)}</p>
          <button class="btn primary" id="go">↻ ${t('start')}</button></div>`; break;
      case 'finish':
        full = S.endKind === 'later'
          ? `<div class="center"><div class="big-emoji">🌙</div><h1>${t('laterTitle')}</h1><div class="fin-row"><button class="btn primary" id="fin">${t('ok')}</button><button class="btn outline" id="finExit">🚪 ${t('exit')}</button></div></div>`
          : `<div class="center">${mascotSVG('lumik idle-lumik happy')}<h1>${t('finished')}</h1><div class="stars">${interestOf(p).icon.repeat(Math.min(stars, 10))}</div>
          <div class="fin-row"><button class="btn primary" id="fin">🎯 ${t('more')}</button><button class="btn outline" id="finExit">🚪 ${t('exit')}</button></div>${airBtn()}</div>`; break;
      case 'check':
        // Лумик сразу показывает движение, пока камера ищет ребёнка
        demo = `<p class="demo-cap">${t('showMe')} ${pick(tk.name)}</p>${demoHTML(S.taskId)}`;   // видео-образец (если есть) сразу, пока камера ищет ребёнка
        bottom = `<p class="instr">${t(tk.face ? 'c_face' : 'c_nobody')}</p>`; break;
      case 'task': case 'help': {
        const fmt = fmtNow();
        demo = fmt === 'audio'
          ? `<button class="listen" id="listen" aria-label="${t('listen')}">🔊</button>`
          : demoHTML(S.taskId);
        bottom = `${S.phase === 'help' ? `<div class="helpnote">🤝 ${t(acked() ? 'helpComing' : 'helpCalled')}</div>` : ''}
          <p class="instr ${fmt === 'audio' ? 'soft' : ''}">${instructionMap(S.taskId, p.steps)[l]}
          ${fmt !== 'picture' && settings().sound !== 'off' ? `<button class="btn ghost small" id="listen2" aria-label="${t('listen')}">🔊</button>` : ''}</p>
          <div class="actions">
            <button class="btn ok" id="b-ok" ${S.understoodLevel ? 'disabled' : ''}>👍 ${t('understood')}</button>
            <button class="btn neutral" id="b-no" ${S.phase === 'help' ? 'disabled' : ''}>🤔 ${t('notUnderstood')}</button>
            <button class="btn help" id="b-help" ${S.phase === 'help' ? 'disabled' : ''}>🙋 ${t('help')}</button>
          </div>`; break;
      }
      case 'done':
        demo = `<div class="center">${rewardScene(p.interest || 'star', interestOf(p).icon)}</div>`;
        bottom = `<p class="instr">${pick(tk.praise)}</p>`; break;
    }
    const onStage = STAGE_PHASES.includes(S.phase);
    root.querySelector('.cstars').textContent = stars ? interestOf(p).icon.repeat(Math.min(stars, 8)) + (stars > 8 ? ' ' + stars : '') : '';
    root.querySelector('#restBtn span').textContent = t('rest');
    root.querySelector('#cardsBtn span').textContent = t('cards');
    root.querySelector('#exitBtn span').textContent = t('exit');
    root.querySelector('.exit-q').textContent = t('exitQ');
    root.querySelector('#exitYes b').textContent = t('exitYes');
    root.querySelector('#exitNo b').textContent = t('exitNo');
    const plan = root.querySelector('.plan'); plan.hidden = !onStage; plan.innerHTML = planHTML();
    root.querySelector('.l-look').textContent = t('look');
    root.querySelector('.l-you').textContent = t('you');
    root.querySelector('.cfull').innerHTML = full;
    root.querySelector('.cfull').hidden = onStage;
    root.querySelector('.stage').hidden = !onStage;
    root.querySelector('.demo-body').innerHTML = demo;
    root.querySelector('.cbottom').innerHTML = bottom;
    if (!['task', 'help'].includes(S.phase)) root.querySelector('.meter i').style.width = '0';
    const c = root.querySelector('.child');
    // мягкий переход между фазами: появление с лёгким подъёмом
    if (c.dataset.phase !== S.phase) { const sec = root.querySelector(onStage ? '.stage' : '.cfull'); sec.classList.remove('enter'); void sec.offsetWidth; sec.classList.add('enter'); }
    c.dataset.phase = S.phase;
    c.dataset.theme = tk?.theme || '';
    c.dataset.fmt = fmtNow() || '';
    c.classList.toggle('quiet', !!p.quiet);
    document.documentElement.lang = l === 'kk' ? 'kk' : 'ru';
    showIssue();
    applySlow();
    const $ = (id) => root.querySelector('#' + id);
    $('go') && ($('go').onclick = startTask);
    $('finExit') && ($('finExit').onclick = () => { S.exitTarget = ''; exitNow(); });
    $('stepsGo') && ($('stepsGo').onclick = openSteps);
    $('fin') && ($('fin').onclick = () => { S.phase = 'idle'; S.taskId = null; S.recId = null; S.endKind = null; writeLive(); render(); });
    $('listen') && ($('listen').onclick = say);
    $('listen2') && ($('listen2').onclick = say);
    // «Понял»: один раз на ступень даёт свежую попытку и подбадривает
    $('b-ok') && ($('b-ok').onclick = () => {
      S.elapsed = 0; S.levelTime = 0; S.understoodLevel = true;
      log({ understood: (rec().understood || 0) + 1 }); toast('💪 ' + t('tryShow')); render();
    });
    $('b-no') && ($('b-no').onclick = () => { log({ notUnderstood: (rec().notUnderstood || 0) + 1 }); nextLevel(); });
    $('b-help') && ($('b-help').onclick = () => needHelp('button'));
    root.querySelectorAll('[data-topic]').forEach((b) => b.onclick = () => chooseTask(b.dataset.topic, b.dataset.src || 'child'));
  }

  onChange((k) => {
    if (['task', 'lang', 'profile', 'consent', 'lesson', 'classTasks', 'class', '*'].includes(k)) syncWithTask();
    // мягкое сообщение от Лумика, без звука тревоги
    if (k === 'classTasks' && (get('classTasks') || []).length && S.phase === 'idle') setTimeout(() => toast('🌟 ' + t('n_teacherKid')), 300);
    if (k === 'ack') onAck();
    if (k === 'settings') render();
  });
  addEventListener('pagehide', () => { set('live', null); cleanup(); });
  // Страховка: фоновая вкладка может пропустить сообщение — сверяемся с хранилищем раз в 1,5 с.
  let lastSig = '', lastAck = '';
  const poll = () => {
    const tk = task(); const sig = tk ? tk.id + tk.status : '';
    if (sig !== lastSig) { lastSig = sig; syncWithTask(); }
    const a = JSON.stringify(get('ack')); if (a !== lastAck) { lastAck = a; onAck(); }
  };
  setInterval(poll, 1500);
  setInterval(() => writeLive(), 5000);          // «я на связи» для родителя
  document.addEventListener('visibilitychange', () => { writeLive(); poll(); });
  sweepStale();
  S.phase = 'idle'; render(); syncWithTask(); writeLive();
  mediaReady.then(() => render());
}
