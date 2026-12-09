// Панель родителя: согласие, тест → профиль, проверка камеры, назначение задания, уведомления, отчёт.
import { classInfo, setClass } from './classlink.js';
import { get, set, update, onChange, uid, resetAll, sweepStale, room, newRoom, joinRoom, syncStatus, seenAt } from './store.js';
import { CARD_BY_ID } from './cards.js';
// давность по часам этого телефона (часы планшета могут отставать или спешить)
const age = (key) => Date.now() - seenAt(key);
import { t, lang, pick, langSwitch, bindLang, QUESTIONS, SCALE } from './i18n.js';
import { TASKS, THEMES, INTERESTS, computeProfile, ladderFor, figureSVG } from './tasks.js';
import { alertTone, hasKazakhVoice } from './speech.js';
import { settings, setSetting } from './settings.js';
import { startCamera, stopCamera, Tracker } from './vision.js';
import { fillMeetCard } from './radar.js';
import { parseHash, renderNav } from './nav.js';
import { logout, pinSettings, confirmBox } from './gate.js';
import { ring, bell, notifySettings } from './notify.js';
import { historyFeed } from './history.js';

const CAMCHECK_TTL = 12 * 3600 * 1000;

export function mountParent(root) {
  const openTest = sessionStorage.getItem('qadam.openTest') === '1'; sessionStorage.removeItem('qadam.openTest');
  const TABS = ['profile', 'camera', 'task', 'notes', 'history', 'report', 'settings'];
  const hashTab = parseHash().sub.split('/')[0];
  const S = { retake: openTest && !!get('profile'), tab: TABS.includes(hashTab) && !openTest ? hashTab : get('profile') && !openTest ? 'task' : 'profile', answers: {}, cam: null, seenNotes: new Set((get('notes', []) || []).map((n) => n.id)) };
  const camOk = () => { const c = get('camcheck'); return c?.ok && age('camcheck') < CAMCHECK_TTL; };

  function shell() {
    const unread = (get('notes', []) || []).filter((n) => !n.read && !n.gone && n.type !== 'done').length;
    const tabs = [['profile', '🧩', t('tabProfile')], ['camera', '📷', t('tabCamera')], ['task', '🎯', t('tabTask')],
      ['notes', '🔔', t('tabNotes') + (unread ? ` <b class="badge">${unread}</b>` : '')], ['history', '📅', t('tabHistory')], ['report', '📋', t('tabReport')], ['settings', '⚙️', t('tabSettings')]];
    return `<div class="parent">
      <header class="phead"><a class="logo" href="#">Қадам</a>
        <button class="btn small outline" id="openChild">🧒 ${t('openChild')}</button><a class="btn small outline szlink" href="#safety">🛡 ${lang() === 'kk' ? 'Ұстама' : 'Приступ'}</a>${langSwitch()}<button class="btn small outline logoutbtn" id="logoutBtn">🚪 ${t('g_logout')}</button></header>
      ${liveBar()}
      <nav class="tabs">${tabs.map(([id, ic, label]) => `<button data-tab="${id}" class="${S.tab === id ? 'on' : ''}">${ic} <span>${label}</span></button>`).join('')}</nav>
      <main class="pmain">${section()}</main>
      <div class="toasts"></div></div>`;
  }

  function liveBar() {
    const live = get('live');
    if (!live) return `<div class="live off">🧒 ${t('live')}: ${t('liveNone')}</div>`;
    // экран ребёнка шлёт «я на связи» каждые 5 с; 30 с тишины — честно пишем «нет связи»
    if (age('live') > 30000) return `<div class="live off">🧒 ${t('live')}: ${t('offline')}</div>`;
    const parts = [safe('st_' + live.phase)];
    if (TASKS[live.taskId]) parts.push(pick(TASKS[live.taskId].name));
    if (['task', 'help'].includes(live.phase) && live.format) parts.push(safe('fmt_' + live.format) + (live.phase === 'task' && live.levels ? ` · ${live.level + 1}/${live.levels}` + (live.attempt ? ` · ${t('attempt')} ${live.attempt + 1}` : '') : ''));
    if (live.resting) parts.push('🫧 ' + t('rRest'));
    const hint = live.issue && ['check', 'task', 'help'].includes(live.phase) ? `<div class="hint">💡 ${safe('h_' + live.issue)}</div>` : '';
    const hidden = live.hidden && ['check', 'task', 'help'].includes(live.phase) ? `<div class="hint">⚠️ ${t('hiddenWarn')}</div>` : '';
    const ackBtn = live.phase === 'help' ? (isAcked(live.recId) ? `<div class="hint">✅ ${t('ackDone')}</div>` : `<button class="btn primary ackbtn" data-ack="${esc(live.recId || '')}">${t('ackBtn')}</button>`) : '';
    return `<div class="live ${live.phase === 'help' ? 'alarm' : live.phase === 'done' ? 'good' : ''}">🧒 ${t('live')}: <b>${parts.join(' · ')}</b>${hint}${hidden}${ackBtn}</div>`;
  }

  // ---------- «Иду!»: взрослый подтверждает, что идёт помогать ----------
  const isAcked = (recId) => recId && get('ack')?.recId === recId;
  function ack(recId) {
    recId = recId || get('task')?.id;
    if (!recId) return;
    set('ack', { recId, ts: Date.now() });
    update('notes', (n) => (n || []).map((x) => x.type === 'help' && x.recId === recId ? { ...x, read: true } : x), []);
    document.querySelectorAll('.toast.help').forEach((el) => el.remove());
  }
  function bindAck(scope) { scope.querySelectorAll('[data-ack]').forEach((b) => b.onclick = (e) => { e.stopPropagation(); ack(b.dataset.ack); }); }
  function refreshLive() { const el = root.querySelector('.live'); if (el) { const n = htmlEl(liveBar()); el.replaceWith(n); bindAck(n); } }

  function section() {
    switch (S.tab) {
      case 'profile': return profileSection();
      case 'camera': return cameraSection();
      case 'task': return taskSection();
      case 'notes': return notesSection();
      case 'report': return reportSection();
      case 'settings': return settingsSection();
      case 'history': return `<section class="card" id="histCard"><h2>📅 ${t('tabHistory')}${get('consent')?.nick ? ' · ' + esc(get('consent').nick) : ''}</h2></section>`;
    }
  }

  // ---------- профиль ----------
  function profileSection() {
    const consent = get('consent');
    if (!consent) return `<section class="card"><h2>${t('consentTitle')}</h2>
      <label class="field">${t('consentNick')}<input id="nick" maxlength="20" placeholder="Айко / Зайчик"></label>
      <label class="check"><input type="checkbox" id="agree"> <span>${t('consentCheck')}</span></label>
      <p class="muted small">🔒 ${t('privacyLine')}</p>
      <button class="btn primary" id="consentBtn" disabled>${t('consentBtn')}</button></section>
      ${syncCard()}`;
    const meetCard = '<section class="card meetcard" id="meetCard"></section>';
    const p = get('profile');
    if (!p || S.retake) {
      return `<section class="card"><h2>${t('testTitle')}</h2><p class="muted">${t('testIntro')} ${t('orLater')}</p>
        ${p ? '' : `<button class="btn outline" id="skipTest">⏭ ${t('skipTest')}</button>`}
        ${QUESTIONS.map((q, i) => `<fieldset class="q"><legend><span class="qn">${i + 1}</span> <small>${pick(q.block)}</small><br>${pick(q)}</legend>
          <div class="opts">${(q.choice ? q.options : SCALE).map((o) => `<label class="opt ${S.answers[q.id] === o.v ? 'on' : ''}"><input type="radio" name="${q.id}" value="${o.v}" ${S.answers[q.id] === o.v ? 'checked' : ''}>${pick(o)}</label>`).join('')}</div></fieldset>`).join('')}
        <button class="btn primary" id="submitTest" ${Object.keys(S.answers).length < 6 ? 'disabled' : ''}>${t('testSubmit')}</button>
        <p class="disclaimer">ℹ️ ${t('disclaimer')}</p></section>${meetCard}`;
    }
    const lad = ladderFor(p.format).map((f) => t('fmt_' + f)).join(' → ') + ' → 🔔';
    const why = lang() === 'kk'
      ? { f: '6-сұрақ және 1–2 сұрақтар бойынша', s: '1 және 2-сұрақтар бойынша', q: '4-сұрақ бойынша', w: '5-сұрақ бойынша', p: '3-сұрақ бойынша' }
      : { f: 'по вопросу 6 и вопросам 1–2', s: 'по вопросам 1 и 2', q: 'по вопросу 4', w: 'по вопросу 5', p: 'по вопросу 3' };
    return `<section class="card"><h2>${t('profileTitle')}${consent.nick ? ' · ' + esc(consent.nick) : ''}</h2>
      ${p.skipped ? `<div class="take-test"><div><b>📝 ${t('takeTest')}</b><small>${t('takeTestSub')}</small></div><button class="btn primary" id="takeTest">${t('takeTest')}</button></div>` : ''}
      ${consent.demo ? `<div class="hint demo-note">🎬 ${lang() === 'kk' ? 'Бұл демо-режим: дайын профиль «Айко».' : 'Это демо-режим: готовый профиль «Айко».'} <button class="btn outline" id="realStart">${lang() === 'kk' ? 'Шынымен бастау' : 'Начать по-настоящему'}</button></div>` : ''}
      ${p.skipped ? `<div class="hint">💡 ${t('skipNote')}</div>` : ''}
      <p class="muted">${t('helps')}:</p>
      <dl class="prof">
        <dt>${t('pFormat')}</dt><dd><b>${safe('fmt_' + p.format)}</b><small>${why.f}</small></dd>
        <dt>${t('pSteps')}</dt><dd><b>${safe('steps' + p.steps)}</b><small>${why.s}</small></dd>
        <dt>${t('pQuiet')}</dt><dd><b>${p.quiet ? t('yes') : t('no')}</b><small>${why.q}</small></dd>
        <dt>${t('pWarn')}</dt><dd><b>${p.warnChanges ? t('yes') : t('no')}</b><small>${why.w}</small></dd>
        <dt>${t('pPraise')}</dt><dd><b>${p.calmPraise ? t('praiseCalm') : t('praiseWarm')}</b><small>${why.p}</small></dd>
        <dt>${t('pMoreTime')}</dt><dd><b>${p.moreTime ? t('sec15') : t('sec10')}</b><small>${lang() === 'kk' ? '1 және 2-сұрақтар бойынша' : 'по вопросам 1 и 2'}</small></dd>
        <dt>${t('ladder')}</dt><dd><b>${lad}</b></dd>
      </dl>
      <h3>${t('pInterest')}</h3>
      <div class="opts">${Object.entries(INTERESTS).map(([id, it]) => `<button class="opt ${(p.interest || 'star') === id ? 'on' : ''}" data-interest="${id}">${it.icon} ${pick(it)}</button>`).join('')}</div>
      ${lang() === 'kk' && !hasKazakhVoice() ? `<p class="muted small">🔈 ${t('kkVoiceMissing')}</p>` : ''}
      <p class="disclaimer">ℹ️ ${t('disclaimer')}</p>
      <button class="btn outline" id="retake">↻ ${t('retake')}</button></section>
      ${meetCard}
      ${syncCard()}
      ${classCard()}
      <section class="card tips"><h2>💚 ${t('tipsTitle')}</h2><ul>${t('tips').map((x) => `<li>${x}</li>`).join('')}</ul></section>`;
  }

  function syncCard() {
    const code = room(), st = syncStatus();
    const badge = code ? `<span class="syncdot ${st}">●</span> ${t(st === 'on' ? 'syncOn' : st === 'connecting' ? 'syncConnecting' : 'syncOff')}` : '';
    return `<section class="card" id="syncCard"><h2>📱 ${t('syncTitle')} ${badge ? '<small class="muted">' + badge + '</small>' : ''}</h2>
      ${code ? `<div class="roomcode">${t('syncCode')}: <b>${code}</b></div>
        <p class="muted small">${location.origin}${location.pathname}#parent</p>
        <button class="btn outline small" id="syncLeave">${t('syncLeave')}</button>`
      : `<p class="muted">${t('syncIntro')}</p>
        <div class="syncrow"><button class="btn primary" id="syncCreate">${t('syncCreate')}</button>
        <input id="syncInput" maxlength="6" placeholder="${t('syncCodePh')}" autocapitalize="characters"><button class="btn outline" id="syncJoin">${t('syncJoin')}</button></div>
        <p class="muted small" id="syncErr"></p>`}
      <p class="muted small">🔒 ${t('syncNote')}</p></section>`;
  }

  function classCard() {
    const c = classInfo();
    const e = (s) => String(s ?? '').replace(/[&<>"']/g, (x) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[x]);
    return `<section class="card" id="classCard"><h2>👩‍🏫 ${t('classTitle')}</h2>
      ${c ? `<div class="roomcode">${t('syncCode')}: <b>${c.code}</b> · ${e(c.nick)}</div><button class="btn outline small" id="classLeave">${t('syncLeave')}</button>`
      : `<p class="muted">${t('classIntro')}</p><div class="syncrow"><input id="classCode" maxlength="6" placeholder="${t('syncCodePh')}" autocapitalize="characters">
        <input id="classNick" maxlength="30" placeholder="${t('classNickPh')}" class="nick"><button class="btn outline" id="classJoin">${t('syncJoin')}</button></div><p class="muted small" id="classErr"></p>`}
      <p class="muted small">🔒 ${t('classNote')}</p></section>`;
  }

  // ---------- настройки ----------
  function settingsSection() {
    const s = settings(), consent = get('consent'), p = get('profile');
    const grp = (key, label, opts) => `<div class="srow"><b>${label}</b><div class="opts">${opts.map(([v, l]) => `<button class="opt ${s[key] === v ? 'on' : ''}" data-set="${key}:${v}" aria-pressed="${s[key] === v}">${l}</button>`).join('')}</div></div>`;
    return `<section class="card"><h2>🌐 ${t('sLang')}</h2>${langSwitch()}
        ${grp('text', t('sText'), [['normal', 'A ' + t('sTextN')], ['large', 'A+ ' + t('sTextL')], ['xl', 'A++ ' + t('sTextXL')]])}</section>
      ${designCard()}
      ${consent ? `<section class="card" id="childCard"><h2>🧒 ${t('childProfile')}</h2>
        <label class="field">${t('nickLabel')}<input id="nickEdit" maxlength="20" autocomplete="off"></label>
        <button class="btn primary" id="nickSave">${t('save')}</button> <span class="small" id="nickMsg" aria-live="polite"></span>
        ${p ? `<h3>${t('pInterest')}</h3><div class="opts">${Object.entries(INTERESTS).map(([id, it]) => `<button class="opt ${(p.interest || 'star') === id ? 'on' : ''}" data-interest="${id}">${it.icon} ${pick(it)}</button>`).join('')}</div>` : ''}
        <p><button class="btn outline" id="editTest">📝 ${t('editTest')}</button></p></section>` : ''}
      <div id="adultCards"></div>
      <section class="card dangerzone"><h2>🗑 ${t('wipeTitle')}</h2><p class="muted small">${t('wipeNote')}</p>
        <button class="btn outline danger" id="wipeAll">🗑 ${t('wipeTitle')}</button></section>`;
  }
  function designCard() {
    const s = settings();
    const group = (key, label, opts) => `<div class="srow"><b>${label}</b><div class="opts">${opts.map(([v, l]) =>
      `<button class="opt ${s[key] === v ? 'on' : ''}" data-set="${key}:${v}">${l}</button>`).join('')}</div></div>`;
    return `<section class="card"><h2>🎨 ${t('sDesign')}</h2>
      ${group('sound', t('sSound'), [['off', '🔇 ' + t('sOff')], ['low', '🔉 ' + t('sLow')], ['normal', '🔊 ' + t('sNormal')]])}
      ${group('motion', t('sMotion'), [['calm', '〰️ ' + t('sCalm')], ['off', '⏸ ' + t('sMotionOff')]])}
      ${group('look', t('sLook'), [['calm', '🌿 ' + t('sLookCalm')], ['bright', '🌈 ' + t('sLookBright')]])}
      ${group('skeleton', t('sSkeleton'), [['on', '〰️ ' + t('sSkOn')], ['off', '🚫 ' + t('sSkOff')]])}
      ${group('posture', t('sPosture'), [['stand', '🧍 ' + t('sStand')], ['sit', '🪑 ' + t('sSit')]])}
      <p class="muted small">${t('sNote')}</p></section>`;
  }

  // ---------- камера ----------
  function cameraSection() {
    const c = S.camState;
    const row = (ok, label) => `<li class="${ok == null ? '' : ok ? 'yes' : 'no'}">${ok == null ? '○' : ok ? '✓' : '✗'} ${label}</li>`;
    const ps = settings().posture;
    return `<section class="card"><h2>${t('camTitle')}</h2><p class="muted">${t('camIntro')}</p>
      <div class="srow"><b>${t('sPosture')}</b><div class="opts">${[['stand', '🧍 ' + t('sStand')], ['sit', '🪑 ' + t('sSit')]].map(([v, l]) => `<button class="opt ${ps === v ? 'on' : ''}" data-set="posture:${v}">${l}</button>`).join('')}</div></div>
      <div class="camcheck">
        <div class="camwrap big" ${S.cam ? '' : 'hidden'}><video id="pv" playsinline muted></video><canvas id="pc"></canvas></div>
        <ul class="checks">
          ${row(S.cam || (!S.camErr && camOk()) ? true : S.camErr ? false : null, t('chkAccess'))}
          ${row(c?.checks.light, t('chkLight'))}
          ${row(c?.checks.body, t('chkBody'))}
          ${row(c?.checks.head, t('chkHead'))}
          ${row(c?.checks.dist, t('chkDist'))}
        </ul>
      </div>
      <div class="hint big" id="camHint">${S.camErr ? '⚠️ ' + t('e_' + S.camErr) : c?.issue ? '💡 ' + t('h_' + c.issue) : camOk() ? '✅ ' + t('camOk') : ''}</div>
      ${S.cam ? `<button class="btn outline" id="camStop">${t('camStop')}</button>` : `<button class="btn primary" id="camStart">📷 ${t('camStart')}</button>`}
      <p class="muted small">🔒 ${t('privacyLine')}</p></section>`;
  }
  async function camStart() {
    S.camErr = null; S.camState = null;
    S.cam = { okFrames: 0 }; render();
    const video = root.querySelector('#pv');
    try {
      S.cam.stream = await startCamera(video);
      S.cam.video = video;
      S.cam.tracker = new Tracker(video, root.querySelector('#pc'), ({ quality }) => {
        S.camState = quality;
        S.cam.okFrames = quality.ok ? S.cam.okFrames + 1 : 0;
        if (S.cam.okFrames === 20) {
          set('camcheck', { ok: true, ts: Date.now() });
          setTimeout(() => { camStop(); render(); }, 1500);   // проверка прошла — освобождаем камеру для экрана ребёнка
        }
        updateCamUI();
      }, { req: { arms: true, headroom: true, sit: settings().posture === 'sit' } });
      await S.cam.tracker.start().catch(() => { throw { code: 'model' }; });
    } catch (e) {
      camStop(); S.camErr = e.code || 'unsupported'; render();
    }
  }
  function camStop() {
    if (!S.cam) return;
    S.cam.tracker?.stop(); stopCamera(S.cam.stream, S.cam.video); S.cam = null;
  }
  function updateCamUI() {
    // точечно обновляем чек-лист, не пересоздавая видео
    const wrap = document.createElement('div'); wrap.innerHTML = cameraSection();
    const checks = root.querySelector('.checks'); if (checks) checks.innerHTML = wrap.querySelector('.checks').innerHTML;
    const hint = root.querySelector('#camHint'); if (hint) hint.innerHTML = wrap.querySelector('#camHint').innerHTML;
  }

  // ---------- задание ----------
  function taskSection() {
    const p = get('profile'), tk = get('task');
    const block = !p ? t('needProfile') : !camOk() ? t('needCam') : '';
    const active = tk && TASKS[tk.taskId] && ['assigned', 'active', 'help'].includes(tk.status);
    return `<section class="card"><h2>${t('taskTitle')}</h2>
      ${block ? `<div class="hint big">⚠️ ${block}</div>` : ''}
      ${active ? `<div class="current">${t('current')}: <b>${TASKS[tk.taskId].icon} ${pick(TASKS[tk.taskId].name)}</b> — ${statusLabel(tk.status)}
        <button class="btn small outline" id="cancelTask">${t('cancelTask')}</button></div>` : ''}
      ${Object.entries(THEMES).map(([th, T]) => `<h3 class="themeh" data-theme="${th}">${T.icon} ${pick(T)}</h3><div class="tasklist" data-theme="${th}">
        ${Object.entries(TASKS).filter(([, x]) => x.theme === th).map(([id, tsk]) => `<div class="taskcard">
        <div class="figure small">${figureSVG(id)}</div><h3>${tsk.icon} ${pick(tsk.name)}</h3>
        <p class="muted">«${pick(tsk.say)}»</p>
        <button class="btn primary" data-assign="${id}" ${block || active ? 'disabled' : ''}>${t('assign')}</button></div>`).join('')}</div>
        ${th === 'hygiene' ? `<p class="muted small">🪥 ${t('hygieneNote')}</p>` : ''}`).join('')}
      <p class="muted small">📷 ${lang() === 'kk' ? 'Тапсырма тек камера қимылды танығанда ғана орындалды деп есептеледі.' : 'Задание засчитывается только когда камера распознала движение.'}</p></section>`;
  }
  function statusLabel(s) {
    return { assigned: t('st_ready'), active: t('st_task'), help: t('rHelp'), done: t('rDone'), ended: t('rStopped') }[s] || s;
  }
  function assign(id) {
    set('task', { id: uid(), taskId: id, assignedAt: Date.now(), status: 'assigned' });
  }

  // ---------- уведомления ----------
  function notesSection() {
    // «нужна помощь» (непрочитанные) — всегда сверху, дальше по времени
    const notes = (get('notes', []) || []).filter((n) => !n.gone).sort((a, b) => ((b.type === 'help' && !b.read) - (a.type === 'help' && !a.read)) || b.ts - a.ts);
    return `<section class="card"><h2>${t('notesTitle')}</h2>
      ${notes.length ? `<ul class="notes">${notes.map((n) => `<li class="${esc(n.type)} ${n.read ? 'read' : ''}"><span>${noteIcon(n)}</span>
        <div><b>${esc(noteText(n))}</b><small>${fmtTime(n.ts)}${TASKS[n.taskId] ? ' · ' + pick(TASKS[n.taskId].name) : ''}</small></div>
        ${n.type === 'help' && !n.read && !isAcked(n.recId) && get('task')?.id === n.recId ? `<button class="btn small primary" data-ack="${esc(n.recId)}">${t('ackBtn')}</button>` : ''}${!n.read ? `<button class="btn small ghost readone" data-read="${esc(n.id)}" aria-label="${t('readOne')}">✓</button>` : ''}</li>`).join('')}</ul>
        <div class="opts"><button class="btn outline" id="markRead">${t('markRead')}</button><button class="btn outline danger" id="clearNotes">🗑 ${t('clearAll')}</button></div>` : `<p class="muted">${t('notesEmpty')}</p>`}</section>`;
  }
  const noteIcon = (n) => ({ help: '🆘', camera: '📷', done: '⭐', teacher: '👩‍🏫', week: '📅' }[n.type] || '🔔');
  function noteText(n) {
    if (n.type === 'help' && String(n.reason || '').startsWith('card:')) { const c = CARD_BY_ID[String(n.reason).slice(5)]; return '💬 ' + (lang() === 'kk' ? 'Бала карточканы басты' : 'Ребёнок нажал карточку') + (c ? ': «' + pick(c.say) + '»' : ''); }
    if (n.type === 'help') return t(n.reason === 'button' ? 'n_help_button' : 'n_help_ladder');
    if (n.type === 'camera') return t('n_camera') + ': ' + t('e_' + String(n.reason || '').split(':')[1]);
    if (n.type === 'teacher') return t('n_teacher') + (Array.isArray(n.taskIds) ? ': ' + n.taskIds.filter((id) => TASKS[id]).map((id) => pick(TASKS[id].name)).join(', ') : '');
    if (n.type === 'week') return t('n_week') + ': ' + t('n_weekText').replace('{a}', Number(n.self) || 0).replace('{b}', Number(n.help) || 0).replace('{c}', Number(n.notDone) || 0);
    if (n.type === 'done') return t('n_done') + (n.reason === 'withHelp' ? ' (' + t('rDoneHelp').toLowerCase() + ')' : '');
    return '';
  }

  // ---------- отчёт ----------
  function reportSection() {
    const log = (get('log', []) || []).slice().reverse();
    const self = log.filter((r) => r.result === 'done');
    const withHelp = log.filter((r) => r.result === 'done_help');
    const notDone = log.filter((r) => ['help', 'stopped'].includes(r.result));
    const byFmt = {};
    self.forEach((r) => { byFmt[r.format] = (byFmt[r.format] || 0) + 1; });
    const best = self.length >= 3 ? Object.entries(byFmt).sort((a, b) => b[1] - a[1])[0] : null;
    const label = (r) => ({ done: t('rDone'), done_help: t('rDoneHelp'), help: t('rHelp'), active: t('rActive'), stopped: t('rStopped') }[r.result] || esc(r.result));
    return `<section class="card"><h2>${t('reportTitle')}${get('consent')?.nick ? ' · ' + esc(get('consent').nick) : ''}</h2>
      <div class="kpis four"><div><b>${self.length}</b><span>${t('kSelf')}</span></div><div><b>${withHelp.length}</b><span>${t('kWithHelp')}</span></div>
        <div><b>${notDone.length}</b><span>${t('kNotDone')}</span></div>
        <div><b>${best ? safe('fmt_' + best[0]) : '—'}</b><span>${t('helps')}${best ? '' : '<br>' + t('fewData')}</span></div></div>
      ${log.length ? `<table class="rep"><thead><tr><th>${lang() === 'kk' ? 'Уақыты' : 'Время'}</th><th>${t('tabTask')}</th><th>${lang() === 'kk' ? 'Нәтиже' : 'Результат'}</th><th>${t('worked')}</th><th>${t('tries')}</th></tr></thead><tbody>
        ${log.map((r) => `<tr class="r-${esc(r.result)}"><td>${fmtTime(r.startedAt || r.assignedAt)}</td><td>${TASKS[r.taskId] ? TASKS[r.taskId].icon + ' ' + pick(TASKS[r.taskId].name) : ''}${r.source === 'child' ? ` <small class="muted">(${lang() === 'kk' ? 'өзі таңдады' : 'выбрал сам'})</small>` : ''}</td>
          <td>${label(r)}${Number(r.rests) > 0 ? ` <small class="muted">· 🫧 ${t('rRest')} ×${Number(r.rests) | 0}</small>` : ''}</td><td>${r.format ? safe('fmt_' + r.format) : '—'}</td><td>${(Array.isArray(r.formatsTried) ? r.formatsTried : []).map((f) => safe('fmt_' + f)).join(' → ') || '—'}</td></tr>`).join('')}</tbody></table>`
        : `<p class="muted">${t('reportEmpty')}</p>`}
      <p class="disclaimer">ℹ️ ${t('disclaimer')}</p>
      <button class="btn outline danger" id="clearAll">🗑 ${t('clearDemo')}</button></section>`;
  }

  // ---------- сигнал «нужна помощь» ----------
  function checkNewNotes() {
    const notes = get('notes', []) || [];
    notes.filter((n) => !S.seenNotes.has(n.id) && !n.gone).forEach((n) => {
      S.seenNotes.add(n.id);
      toast(noteIcon(n) + ' ' + noteText(n), n.type, n.recId);
      const urgent = n.type === 'help' || n.type === 'camera';
      ring(urgent, 'Қадам — ' + (n.type === 'help' ? (lang() === 'kk' ? 'көмек керек' : 'нужна помощь') : t('bell')), noteText(n), n.id);
    });
  }
  function toast(text, type, recId) {
    const box = root.querySelector('.toasts'); if (!box) return;
    const el = document.createElement('div'); el.className = 'toast ' + (type || ''); el.textContent = text;
    if (type === 'help') { const b = document.createElement('button'); b.className = 'btn small'; b.dataset.ack = recId || ''; b.textContent = t('ackBtn'); el.appendChild(b); bindAck(el); }
    el.onclick = () => setTab('notes');
    box.appendChild(el); setTimeout(() => el.remove(), type === 'help' ? 20000 : 5000);
  }
  // пока взрослый не нажал «Иду!», напоминаем каждые 20 секунд (не больше 10 минут)
  setInterval(() => {
    const tk = get('task');
    if (!tk || tk.status !== 'help' || isAcked(tk.id)) return;
    const n = (get('notes', []) || []).find((x) => x.type === 'help' && x.recId === tk.id);
    if (!n || Date.now() - n.ts > 600000) return;
    alertTone(); navigator.vibrate?.([200, 100, 200]);
    if (!document.querySelector('.toast.help')) toast('🆘 ' + noteText(n), 'help', tk.id);
  }, 20000);

  // ---------- рендер ----------
  /** Вкладка = вложенный экран #parent/<вкладка>: работает системная «назад» и хлебные крошки. */
  function setTab(tab, push = true) {
    if (tab === S.tab) return;
    if (S.tab === 'camera') camStop();
    S.tab = tab;
    if (push) history.pushState(null, '', '#parent/' + tab);
    renderNav(); render();
  }
  const onHash = () => { const { base, sub } = parseHash(); if (base !== 'parent') return removeEventListener('popstate', onHash); const tab = sub.split('/')[0]; setTab(TABS.includes(tab) ? tab : (get('profile') ? 'task' : 'profile'), false); };
  addEventListener('popstate', onHash);
  // «Итог недели»: раз в 7 дней, если за неделю были задания
  (function weekSummary() {
    if (!get('consent')) return;
    const WEEK = 7 * 864e5, now = Date.now(), notes = get('notes', []) || [];
    if (notes.some((n) => n.type === 'week' && now - n.ts < WEEK)) return;
    const wk = (get('log', []) || []).filter((r) => now - (r.startedAt || 0) < WEEK && r.result !== 'active');
    if (!wk.length) return;
    S.seenNotes.add('week-pending');
    update('notes', (n) => [{ id: uid(), ts: now, type: 'week', read: false, self: wk.filter((r) => r.result === 'done').length,
      help: wk.filter((r) => r.result === 'done_help').length, notDone: wk.filter((r) => ['help', 'stopped'].includes(r.result)).length }, ...(n || [])].slice(0, 50), []);
  })();
  if (parseHash().sub.split('/')[0] !== S.tab) { history.replaceState(null, '', '#parent/' + S.tab); renderNav(); }
  function render() {
    const toasts = root.querySelector('.toasts');
    // во время проверки камеры не пересоздаём видео — обновляем только статус
    if (S.cam && S.tab === 'camera' && root.querySelector('#pv')?.srcObject) {
      refreshLive(); return;
    }
    root.innerHTML = shell();
    if (toasts) root.querySelector('.toasts').replaceWith(toasts);
    bindLang(root);
    bindAck(root);
    const $ = (id) => root.querySelector('#' + id);
    root.querySelectorAll('[data-tab]').forEach((b) => b.onclick = () => setTab(b.dataset.tab));
    $('openChild').onclick = () => window.open(location.pathname + '#child', 'qadam-child');
    $('logoutBtn').onclick = () => logout('parent');
    // профиль
    if ($('agree')) $('agree').onchange = (e) => { $('consentBtn').disabled = !e.target.checked; };
    // выход из демо: стираем демо-данные и показываем настоящее согласие
    if ($('realStart')) $('realStart').onclick = () => { ['log', 'stars', 'notes', 'meet', 'task', 'live'].forEach((k) => set(k, null)); if (get('profile')?.demo) set('profile', null); set('consent', null); };
    if ($('consentBtn')) $('consentBtn').onclick = () => {
      // после демо начинаем с чистого листа: демо-результаты не попадают в настоящий отчёт
      if (get('consent')?.demo) { ['log', 'stars', 'notes', 'meet', 'task', 'live'].forEach((k) => set(k, null)); if (get('profile')?.demo) set('profile', null); }
      set('consent', { nick: $('nick').value.trim().slice(0, 20), ts: Date.now() });
    };
    root.querySelectorAll('.q input').forEach((inp) => inp.onchange = () => {
      const q = QUESTIONS.find((x) => x.id === inp.name);
      S.answers[inp.name] = q.choice ? inp.value : Number(inp.value);
      render();
    });
    if ($('submitTest')) $('submitTest').onclick = () => { S.retake = false; set('profile', { ...computeProfile(S.answers), interest: get('profile')?.interest }); };
    root.querySelectorAll('[data-set]').forEach((b) => b.onclick = () => { const [k, v] = b.dataset.set.split(':'); setSetting(k, v); render(); });
    root.querySelectorAll('[data-interest]').forEach((b) => b.onclick = () => update('profile', (p) => ({ ...p, interest: b.dataset.interest })));
    if ($('meetCard')) fillMeetCard($('meetCard'), render);
    if ($('skipTest')) $('skipTest').onclick = () => set('profile', { format: 'mixed', steps: 1, quiet: true, warnChanges: true, calmPraise: true, moreTime: true, skipped: true, ts: Date.now() });
    if ($('takeTest')) $('takeTest').onclick = () => { S.retake = true; S.answers = {}; render(); };
    if ($('retake')) $('retake').onclick = () => { S.retake = true; S.answers = {}; render(); };
    // камера
    if ($('camStart')) $('camStart').onclick = camStart;
    if ($('camStop')) $('camStop').onclick = () => { camStop(); render(); };
    // задание
    root.querySelectorAll('[data-assign]').forEach((b) => b.onclick = () => assign(b.dataset.assign));
    if ($('cancelTask')) $('cancelTask').onclick = () => {
      const tk = get('task');
      update('log', (l) => (l || []).map((r) => r.id === tk?.id && (r.result === 'active' || r.result === 'help') ? { ...r, result: r.helpReason ? 'help' : 'stopped' } : r), []);
      set('task', null); set('ack', null);
    };
    if ($('classJoin')) $('classJoin').onclick = () => { if (!setClass($('classCode').value, $('classNick').value)) $('classErr').textContent = t('classBad'); else render(); };
    if ($('classLeave')) $('classLeave').onclick = () => { setClass(''); render(); };
    if ($('syncCreate')) $('syncCreate').onclick = () => { newRoom(); render(); };
    if ($('syncJoin')) $('syncJoin').onclick = () => { if (!joinRoom($('syncInput').value)) $('syncErr').textContent = t('syncBad'); else render(); };
    if ($('syncLeave')) $('syncLeave').onclick = () => { joinRoom(''); render(); };
    if ($('markRead')) $('markRead').onclick = () => update('notes', (n) => (n || []).map((x) => ({ ...x, read: true })), []);
    root.querySelectorAll('[data-read]').forEach((b) => b.onclick = () => update('notes', (n) => (n || []).map((x) => x.id === b.dataset.read ? { ...x, read: true } : x), []));
    if ($('clearNotes')) $('clearNotes').onclick = () => confirmBox(t('clearQ'), t('clearAll'), t('exitNo'), () => update('notes', (n) => (n || []).map((x) => ({ ...x, read: true, gone: true })), []));
    if (S.tab === 'notes') root.querySelector('.pmain').append(notifySettings(render));
    if (S.tab === 'history') $('histCard').append(historyFeed(get('log', []) || []));
    const unreadN = (get('notes', []) || []).filter((n) => !n.read && !n.gone).length;
    root.querySelector('.phead').insertBefore(bell(unreadN, () => setTab('notes')), $('logoutBtn'));
    const wipe = () => confirmBox(t('wipeQ'), t('wipeYes'), t('exitNo'), () => { resetAll(); S.answers = {}; setTab('profile'); });
    if ($('clearAll')) $('clearAll').onclick = wipe;
    if ($('wipeAll')) $('wipeAll').onclick = wipe;
    if ($('nickEdit')) {
      $('nickEdit').value = get('consent')?.nick || '';                // значение — через свойство, не разметку
      $('nickSave').onclick = () => { const v = $('nickEdit').value.trim().slice(0, 20); if (!v) return; update('consent', (c) => ({ ...c, nick: v })); };
    }
    if ($('editTest')) $('editTest').onclick = () => { S.retake = true; S.answers = {}; setTab('profile'); };
    if (S.tab === 'settings') $('adultCards').append(pinSettings('parent'), notifySettings(render));
  }

  onChange((k) => {
    if (k === 'notes' || k === '*') checkNewNotes();
    if (k === 'live' || k === 'ack') { refreshLive(); if (k === 'live') return; }
    if (k === '_sync') { if (!S.cam) render(); return; }
    if (S.cam && k !== 'lang') return;   // не мешаем проверке камеры
    if (k === 'profile' && S.tab === 'profile') S.retake = false;
    render();
  });
  // Страховка для фоновой вкладки: раз в 1,5 с сверяемся с хранилищем.
  let sigLive = '', sigData = '';
  setInterval(() => {
    checkNewNotes();
    const l = get('live'); const nowLive = JSON.stringify([l?.phase, l?.issue, l?.level, l?.attempt, l?.resting, l?.hidden, get('ack'), l && age('live') > 30000]);
    if (nowLive !== sigLive) { sigLive = nowLive; refreshLive(); }
    // фоновая вкладка могла пропустить изменения — перерисовываем разделы, если данные поменялись
    const lg = get('log', []) || [];
    const nowData = JSON.stringify([get('task'), lg.length, lg[lg.length - 1]?.result, get('profile')?.ts, get('profile')?.interest, !!get('consent'), get('settings'), (get('notes', []) || []).length]);
    if (nowData !== sigData) { const first = !sigData; sigData = nowData; if (!first && !S.cam && !document.activeElement?.matches('input')) render(); }
  }, 1500);
  sweepStale();
  render();
}

const htmlEl = (h) => { const d = document.createElement('div'); d.innerHTML = h; return d.firstElementChild; };
// Всё, что пришло с другого устройства, вставляем только экранированным: чужой код не выполнится.
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safe = (key) => esc(t(key));
const fmtTime = (ts) => ts ? new Date(ts).toLocaleString(lang() === 'kk' ? 'kk-KZ' : 'ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';