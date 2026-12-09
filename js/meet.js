// Игра-знакомство «Путешествие с Лумиком» (экран ребёнка).
// Это не анкета: Лумик собирается в путешествие и просит помочь. Каждый выбор тихо записывается в наблюдения.
// Правила: нет ошибок и очков, нет таймеров для ребёнка, всегда видна кнопка «Отдохнуть», прогресс сохраняется.
import { get, set, update } from './store.js';
import { t, lang, pick, langSwitch, bindLang } from './i18n.js';
import { speak, stopSpeech, melody } from './speech.js';
import { mascotSVG } from './mascot.js';
import { settings } from './settings.js';

const L = (ru, kk) => ({ ru, kk });
const IDLE_MS = 15000;                 // нет действия 15 с — Лумик мягко повторяет и показывает пример
const shuffle = (a) => a.map((x) => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map((x) => x[1]);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

export const MEET_GAMES = ['backpack', 'house', 'music', 'fetch', 'steps', 'rain', 'find', 'bunny', 'stuck', 'mood'];
export const GAME_INFO = {
  backpack: { icon: '🎒', name: L('Рюкзак', 'Рюкзак') },
  house: { icon: '🏠', name: L('Домик', 'Үйшік') },
  music: { icon: '🎵', name: L('Музыка в пути', 'Жолдағы әуен') },
  fetch: { icon: '🧺', name: L('Принеси предмет', 'Затты әкел') },
  steps: { icon: '👣', name: L('Шаги', 'Қадамдар') },
  rain: { icon: '🌧️', name: L('Дождь, меняем дорогу', 'Жаңбыр, жолды ауыстырамыз') },
  find: { icon: '🔎', name: L('Найди предмет', 'Затты тап') },
  bunny: { icon: '🐰', name: L('Как себя чувствует зайчик?', 'Қоян өзін қалай сезінеді?') },
  stuck: { icon: '🌿', name: L('Лумик застрял', 'Лумик тұрып қалды') },
  mood: { icon: '💭', name: L('Как ты сейчас?', 'Қазір көңіл-күйің қалай?') },
};
// Варианты выбора — общие с панелью родителя (там показываются подписи, а не то, что пришло с устройства).
export const BACKPACK = { car: { icon: '🚗', ...L('Машинка', 'Машина') }, cat: { icon: '🐱', ...L('Котик', 'Мысық') }, ball: { icon: '⚽', ...L('Мяч', 'Доп') }, book: { icon: '📖', ...L('Книжка', 'Кітап') } };
export const COLORS = {
  lavender: { hex: '#C9B8FF', ...L('Сиреневый', 'Күлгін') }, mint: { hex: '#9ED9C3', ...L('Мятный', 'Жалбыз түсті') },
  peach: { hex: '#F7C6A8', ...L('Персиковый', 'Шабдалы түсті') }, sky: { hex: '#A9D4F5', ...L('Голубой', 'Көгілдір') },
  sun: { hex: '#F5D06B', ...L('Жёлтый', 'Сары') }, rose: { hex: '#F4B6CC', ...L('Розовый', 'Қызғылт') },
};
export const MUSIC = { quiet: { icon: '🎵', ...L('Тихая музыка', 'Тыныш әуен') }, fun: { icon: '🎶', ...L('Весёлая музыка', 'Көңілді әуен') }, none: { icon: '🔇', ...L('Без музыки', 'Әуенсіз') } };
export const MOODS = { good: { icon: '😊', ...L('Хорошо', 'Жақсы') }, ok: { icon: '😐', ...L('Так себе', 'Орташа') }, tired: { icon: '😟', ...L('Устал', 'Шаршадым') } };
const ITEMS = { apple: { icon: '🍎', ...L('яблоко', 'алма'), up: L('ЯБЛОКО', 'АЛМА') }, ball: { icon: '⚽', ...L('мяч', 'доп'), up: L('МЯЧ', 'ДОП') },
  cat: { icon: '🐱', ...L('котик', 'мысық'), up: L('КОТИК', 'МЫСЫҚ') }, car: { icon: '🚗', ...L('машинка', 'машина'), up: L('МАШИНКА', 'МАШИНА') },
  bug: { icon: '🐞', ...L('божья коровка', 'қызыл қоңыз') },
  book: { icon: '📖', ...L('книжка', 'кітап'), up: L('КНИЖКА', 'КІТАП') }, cup: { icon: '🥤', ...L('стаканчик', 'стақан'), up: L('СТАКАНЧИК', 'СТАҚАН') } };
const SKY = { sun: { icon: '☀️', ru: 'солнце', kk: 'күнді' }, moon: { icon: '🌙', ru: 'луну', kk: 'айды' }, star: { icon: '⭐', ru: 'звезду', kk: 'жұлдызды' }, cloud: { icon: '☁️', ru: 'облако', kk: 'бұлтты' } };

/** Оценки 0..1 по осям диаграммы. null — мини-игра не пройдена. Это наблюдения в игре, а не диагноз. */
export function meetScores(m) {
  const g = m?.games || {};
  const fmt = (r) => !r || r.skipped ? null : r.helped ? 0.25 : clamp(1.05 - r.ms / 20000 - (r.tries - 1) * 0.15, 0.3, 1);
  const f = g.find;
  return {
    pic: fmt(g.fetch?.picture), voice: fmt(g.fetch?.audio), text: fmt(g.fetch?.text),
    steps: g.steps ? clamp(g.steps.held / 3, 0.1, 1) : null,
    change: g.rain ? ({ forest: 1, wait: 0.6, rest: 0.5, none: 0.25 }[g.rain.reaction] ?? null) : null,
    overload: f ? (f.busy?.helped ? 0.2 : clamp(1.25 - (f.busy.ms / Math.max(f.calm.ms, 800)) * 0.12 - (f.busy.tries - 1) * 0.1, 0.2, 1)) : null,
    emotions: g.bunny ? clamp(g.bunny.matches / 3, 0.1, 1) : null,
    help: g.stuck ? (g.stuck.called ? (g.stuck.hinted ? 0.6 : 1) : 0.2) : null,
  };
}

export function mountMeet(root) {
  const S = { timers: new Set(), idleT: 0, paused: 0, pauseAt: 0, nudge: null, prompt: null, alive: true };
  const meet = () => get('meet') || { games: {} };
  const nextIdx = () => { const g = meet().games || {}; const i = MEET_GAMES.findIndex((id) => !g[id]); return i < 0 ? MEET_GAMES.length : i; };
  const later = (fn, ms) => { const id = setTimeout(() => { S.timers.delete(id); if (S.alive) fn(); }, ms); S.timers.add(id); return id; };
  const now = () => performance.now();
  const elapsed = () => now() - S.start - S.paused;
  const $ = (s) => root.querySelector(s);

  root.innerHTML = '<div class="meet"><header class="chead"><span class="logo">Қадам</span>' + langSwitch() +
    '<button class="btn restbtn" id="mRest">🫧 <span></span></button></header>' +
    '<nav class="mpath" aria-label="path"></nav>' +
    '<section class="mstage"><div class="mlumik">' + mascotSVG('lumik') + '</div><div class="mbubble" role="status"></div><div class="mplay"></div></section>' +
    '<div class="restov" hidden><div class="bubbles-bg"><i></i><i></i><i></i><i></i><i></i><i></i></div><h2></h2><div class="breathe"></div>' +
    '<p class="breathe-t"></p><button class="btn primary huge" id="mBack"></button><button class="btn outline" id="mStopRest"></button></div></div>';
  bindLang(root);
  $('#mRest span').textContent = t('rest');
  $('#mRest').onclick = openRest;
  $('#mBack').onclick = closeRest;
  $('#mStopRest').onclick = () => { closeRest(); stopForToday(); };

  // ---------- общие помощники ----------
  function bubble(content) { const b = $('.mbubble'); b.innerHTML = ''; if (typeof content === 'string') b.textContent = content; else if (content) b.append(content); }
  /** Лумик говорит: текст в облачке + голос (тихо). mode: 'all' | 'picture' (без слов) | 'voice' (без текста) | 'text' (без голоса). */
  function say(map, { mode = 'all', picture = null } = {}) {
    S.prompt = { map, mode, picture };
    const b = document.createElement('div'); b.className = 'mb-in';
    if (picture) { const p = document.createElement('span'); p.className = 'mb-pic'; p.textContent = picture; b.append(p); }
    if (mode === 'all' || mode === 'text') { const s = document.createElement('span'); s.className = mode === 'text' ? 'mb-word' : 'mb-text'; s.textContent = pick(map); b.append(s); }
    if (mode === 'voice') { const btn = document.createElement('button'); btn.className = 'mb-listen'; btn.textContent = '🔊'; btn.setAttribute('aria-label', t('listen')); btn.onclick = () => { S.repeats++; voice(map); }; b.append(btn); }
    bubble(b);
    if (mode === 'all' || mode === 'voice') voice(map);
  }
  const voice = (map) => speak(map, lang(), { quiet: true });
  function cheer(cls = 'hop') { const m = $('.lumik'); m.classList.remove('hop', 'wiggle'); void m.offsetWidth; m.classList.add(cls); }
  function idleWatch() {
    clearTimeout(S.idleT);
    if (S.resting) return;
    S.idleT = later(() => {                        // мягко повторяем и подсвечиваем пример — без слов «быстрее» и без счётчиков
      S.repeats++;
      // голосом повторяем не больше 2 раз и только если игра на экране; дальше только мягкая подсветка
      if (S.prompt && S.repeats <= 2 && !document.hidden && S.alive) say(S.prompt.map, S.prompt);
      root.querySelectorAll('[data-hint]').forEach((el) => el.classList.add('nudge'));
      S.nudge?.(S.repeats);
      idleWatch();
    }, IDLE_MS);
  }
  $('.mplay').addEventListener('pointerdown', () => { idleWatch(); root.querySelectorAll('.nudge').forEach((el) => el.classList.remove('nudge')); });

  /** Большие кнопки выбора. Любой выбор хороший. */
  function choose(items, { cls = '' } = {}) {
    return new Promise((resolve) => {
      let done = false;
      const box = $('.mplay'); box.innerHTML = ''; box.className = 'mplay ' + cls;
      items.forEach((it, i) => {
        const b = document.createElement('button'); b.className = 'mopt'; b.dataset.opt = it.id;
        if (i === 0 && !it.noHint) b.dataset.hint = '1';
        if (it.color) b.style.setProperty('--sw', it.color);
        const ic = document.createElement('span'); ic.className = 'mo-ic'; ic.textContent = it.icon; b.append(ic);
        if (it.label) { const l = document.createElement('span'); l.className = 'mo-l'; l.textContent = pick(it.label); b.append(l); }
        b.onclick = () => { if (done) return; done = true; b.classList.add('picked'); resolve({ id: it.id, ms: Math.round(elapsed()) }); };
        box.append(b);
      });
      idleWatch();
    });
  }
  /** Сетка предметов «найди X»: неверное нажатие — не ошибка, Лумик мягко просит ещё раз. */
  function findIn(pool, target, repeatPrompt, { cls = '', hintAfter = 2 } = {}) {
    return new Promise((resolve) => {
      let tries = 0, helped = false, done = false;
      const box = $('.mplay'); box.innerHTML = ''; box.className = 'mplay grid ' + cls; box.dataset.target = target;
      const t0 = now(), p0 = S.paused;
      const help = () => { if (helped) return; helped = true; box.querySelectorAll('[data-item="' + target + '"]').forEach((el) => el.classList.add('nudge', 'show')); };
      S.nudge = (n) => { if (n >= hintAfter) help(); };
      pool.forEach((id) => {
        const b = document.createElement('button'); b.className = 'mitem'; b.dataset.item = id; b.textContent = ITEMS[id]?.icon || id;
        b.setAttribute('aria-label', ITEMS[id] ? pick(ITEMS[id]) : id);
        b.onclick = () => {
          if (done) return;
          tries++;
          if (id === target) { done = true; b.classList.add('picked'); S.nudge = null; cheer(); resolve({ ms: Math.round(now() - t0 - (S.paused - p0)), tries, helped }); return; }
          repeatPrompt();
          if (tries >= 3) help();
        };
        box.append(b);
      });
      idleWatch();
    });
  }
  const wait = (ms) => new Promise((r) => later(r, ms));

  // ---------- мини-игры ----------
  const GAMES = {
    async backpack() {
      say(L('Я собираюсь в путешествие! Что положим в рюкзак?', 'Мен саяхатқа шығамын! Рюкзакқа не саламыз?'));
      const r = await choose(Object.entries(BACKPACK).map(([id, x]) => ({ id, icon: x.icon, label: x })));
      return { choice: r.id, ms: r.ms };
    },
    async house() {
      say(L('Какого цвета будет мой домик?', 'Менің үйшігім қандай түсті болады?'));
      const r = await choose(Object.entries(COLORS).map(([id, x]) => ({ id, icon: '🏠', label: x, color: x.hex })), { cls: 'colors' });
      say(L('Красиво! Мой домик будет такого цвета.', 'Әдемі! Менің үйшігім осындай түсті болады.'), { picture: '🏠' });
      await wait(1500);
      return { choice: r.id, ms: r.ms };
    },
    async music() {
      say(L('Какую музыку возьмём в дорогу?', 'Жолға қандай әуен аламыз?'));
      const r = await choose(Object.entries(MUSIC).map(([id, x]) => ({ id, icon: x.icon, label: x })));
      if (r.id !== 'none') melody(r.id === 'quiet');
      return { choice: r.id, ms: r.ms };
    },
    async fetch() {
      say(L('Помоги мне собрать вещи. Я буду просить по-разному.', 'Заттарды жинауға көмектес. Мен әртүрлі сұраймын.'));
      await wait(2500);
      const out = {};
      const rounds = [['picture', 'apple'], ['audio', 'ball'], ['text', 'cat']];
      for (const [mode, target] of rounds) {
        if (mode === 'audio' && settings().sound === 'off') { out.audio = { skipped: 'sound_off' }; continue; }
        const ask = () => mode === 'picture' ? say(L('', ''), { mode: 'picture', picture: ITEMS[target].icon })
          : mode === 'audio' ? say(L('Принеси ' + ITEMS[target].ru + '.', ITEMS[target].kk.charAt(0).toUpperCase() + ITEMS[target].kk.slice(1) + 'ты әкел.'), { mode: 'voice' })
          : say(ITEMS[target].up, { mode: 'text' });
        ask();
        const pool = shuffle([target, ...shuffle(Object.keys(ITEMS).filter((x) => x !== target && x !== 'bug')).slice(0, 3)]);
        out[{ picture: 'picture', audio: 'audio', text: 'text' }[mode]] = await findIn(pool, target, ask);
        await wait(900);
      }
      return out;
    },
    async steps() {
      const levels = [['star'], ['moon', 'star'], ['cloud', 'sun', 'moon']];
      let held = 0; const log = [];
      for (const seq of levels) {
        let ok = false;
        for (let attempt = 1; attempt <= 2 && !ok; attempt++) {
          const ru = 'Нажми на ' + seq.map((x) => SKY[x].ru).join(', потом на ') + '.';
          const kk = seq.length === 1 ? SKY[seq[0]].kk.charAt(0).toUpperCase() + SKY[seq[0]].kk.slice(1) + ' бас.' : 'Алдымен ' + seq.map((x) => SKY[x].kk).join(', содан кейін ') + ' бас.';
          say(L(ru, kk), { picture: seq.map((x) => SKY[x].icon).join(' → ') });
          const pic = $('.mb-pic');
          later(() => { if (pic) pic.classList.add('covered'); }, 4500);     // подсказка прячется — проверяем, сколько шагов удерживает
          ok = await new Promise((resolve) => {
            const box = $('.mplay'); box.innerHTML = ''; box.className = 'mplay grid sky'; box.dataset.target = seq.join(',');
            const taps = [];
            const again = document.createElement('button'); again.className = 'btn outline small mshow'; again.textContent = '👀 ' + pick(L('Показать ещё раз', 'Қайта көрсету'));
            again.onclick = () => { S.repeats++; $('.mb-pic')?.classList.remove('covered'); later(() => $('.mb-pic')?.classList.add('covered'), 3500); };
            Object.entries(SKY).forEach(([id, x]) => {
              const b = document.createElement('button'); b.className = 'mitem'; b.dataset.item = id; b.textContent = x.icon;
              b.onclick = () => {
                if (taps.length >= seq.length) return;
                taps.push(id); b.classList.add('tapped'); later(() => b.classList.remove('tapped'), 600);
                if (taps.length === seq.length) resolve(taps.join() === seq.join());
              };
              box.append(b);
            });
            box.append(again);
            idleWatch();
          });
          log.push({ n: seq.length, attempt, ok });
          if (ok) { cheer(); say(L('Да! Получилось!', 'Иә! Шықты!')); }
          else if (attempt === 1) say(L('Хорошо! Давай ещё раз послушаем.', 'Жақсы! Тағы бір рет тыңдайық.'));
          await wait(1800);
        }
        if (!ok) break;
        held = seq.length;
      }
      return { held, log };
    },
    async rain() {
      const board = (a, b) => { const d = document.createElement('div'); d.className = 'mboard'; d.innerHTML = '<span><small>' + t('first') + '</small><b>' + a + '</b></span><i>→</i><span><small>' + t('then') + '</small><b>🏠</b></span>'; return d; };
      say(L('Мы идём по мостику к домику.', 'Біз көпірмен үйшікке барамыз.'), { picture: '🌉' });
      const box = $('.mplay'); box.innerHTML = ''; box.className = 'mplay'; box.append(board('🌉'));
      await wait(3500);
      root.querySelector('.mstage').classList.add('raining');
      say(L('Ой, пошёл дождь. Мостик мокрый. Пойдём другой дорогой — через лес?', 'Ой, жаңбыр жауды. Көпір су болды. Басқа жолмен — орман арқылы барайық па?'), { picture: '🌧️' });
      const restsBefore = S.rests;
      S.nudge = (n) => { if (n >= 3) S.resolveRain?.({ id: 'none', ms: Math.round(elapsed()) }); };
      const r = await new Promise((resolve) => {
        S.resolveRain = resolve;
        choose([{ id: 'forest', icon: '🌲', label: L('Пойдём через лес', 'Орман арқылы барайық') }, { id: 'wait', icon: '⏳', label: L('Подождём', 'Күте тұрайық'), noHint: true }]).then(resolve);
        $('.mplay').prepend(board('🌲'));
      });
      S.nudge = null; S.resolveRain = null;
      root.querySelector('.mstage').classList.remove('raining');
      const reaction = r.id === 'none' ? (S.rests > restsBefore ? 'rest' : 'none') : r.id;
      say(reaction === 'forest' ? L('Отличная идея! В лесу тоже красиво.', 'Керемет ой! Орманда да әдемі.') : L('Хорошо. Дождь закончился — идём дальше.', 'Жақсы. Жаңбыр тоқтады — әрі қарай барамыз.'));
      cheer();
      await wait(1500);
      return { reaction, rested: S.rests > restsBefore, ms: r.ms };
    },
    async find() {
      const ask = () => say(L('Найди божью коровку.', 'Қызыл қоңызды тап.'), { picture: '🐞' });
      ask();
      const calm = await findIn(shuffle(['bug', 'apple', 'ball', 'book']), 'bug', ask);
      await wait(1200);
      ask();
      const busyPool = shuffle(['bug', ...shuffle(['apple', 'ball', 'book', 'cat', 'car', 'cup', 'apple', 'ball', 'book', 'cat', 'car', 'cup', 'apple', 'ball', 'cat'])]);
      const busy = await findIn(busyPool, 'bug', ask, { cls: 'busy', hintAfter: 3 });
      return { calm, busy };
    },
    async bunny() {
      const stories = [
        ['🎁', L('Зайчику подарили подарок. Как он себя чувствует?', 'Қоянға сыйлық берді. Ол өзін қалай сезінеді?'), 'happy'],
        ['🎈', L('У зайчика улетел шарик. Как он себя чувствует?', 'Қоянның шары ұшып кетті. Ол өзін қалай сезінеді?'), 'sad'],
        ['🧱', L('Кто-то сломал башню зайчика. Как он себя чувствует?', 'Біреу қоянның мұнарасын құлатты. Ол өзін қалай сезінеді?'), 'angry'],
      ];
      const faces = [{ id: 'happy', icon: '😊', label: L('Радуется', 'Қуанады') }, { id: 'sad', icon: '😢', label: L('Грустит', 'Мұңаяды') }, { id: 'angry', icon: '😠', label: L('Сердится', 'Ашуланады') }];
      let matches = 0; const picks = [];
      for (const [pic, text, want] of stories) {
        say(text, { picture: '🐰' + pic });
        const r = await choose(faces.map((f) => ({ ...f, noHint: true })));
        picks.push(r.id); if (r.id === want) matches++;
        cheer(); say(L('Спасибо! Ты помог мне понять зайчика.', 'Рақмет! Қоянды түсінуге көмектестің.'));
        await wait(1600);
      }
      return { matches, picks };
    },
    async stuck() {
      const m = $('.mlumik'); m.classList.add('stuck');
      say(L('Ой! Я застрял в кустах!', 'Ой! Бұтаға тұрып қалдым!'), { picture: '🌿' });
      let pulls = 0, hinted = false;
      const t0 = elapsed();
      const r = await new Promise((resolve) => {
        const box = $('.mplay'); box.innerHTML = ''; box.className = 'mplay';
        const pull = document.createElement('button'); pull.className = 'mopt'; pull.dataset.opt = 'pull'; pull.innerHTML = '<span class="mo-ic">🤝</span><span class="mo-l"></span>'; pull.querySelector('.mo-l').textContent = pick(L('Тянуть', 'Тарту'));
        const call = document.createElement('button'); call.className = 'mopt'; call.dataset.opt = 'call'; call.dataset.hint = '1'; call.innerHTML = '<span class="mo-ic">🙋</span><span class="mo-l"></span>'; call.querySelector('.mo-l').textContent = pick(L('Позвать взрослого', 'Ересекті шақыру'));
        const hint = () => { if (hinted) return; hinted = true; call.classList.add('nudge'); say(L('Тяжело… Может, позовём взрослого?', 'Ауыр… Мүмкін, ересекті шақырармыз?')); };
        pull.onclick = () => { pulls++; cheer('wiggle'); if (pulls >= 3) hint(); else say(L('Тяжело…', 'Ауыр…')); };
        call.onclick = () => resolve(true);
        S.nudge = (n) => { if (n === 1) hint(); if (n >= 3) resolve(false); };
        box.append(pull, call); idleWatch();
      });
      S.nudge = null; m.classList.remove('stuck'); cheer();
      say(r ? L('Взрослый пришёл и помог! Спасибо!', 'Ересек келіп көмектесті! Рақмет!') : L('Ничего, я сам выбрался!', 'Ештеңе етпейді, өзім шықтым!'));
      await wait(1800);
      return { called: r, pullsBefore: pulls, hinted, ms: Math.round(elapsed() - t0) };
    },
    async mood() {
      say(L('Спасибо за путешествие! Как ты сейчас?', 'Саяхат үшін рақмет! Қазір көңіл-күйің қалай?'));
      const r = await choose(Object.entries(MOODS).map(([id, x]) => ({ id, icon: x.icon, label: x, noHint: true })));
      say(r.id === 'tired' ? L('Отдохнём. Ты молодец!', 'Демалайық. Сен жарайсың!') : L('Ура! Ты молодец!', 'Ура! Сен жарайсың!'));
      return { choice: r.id };
    },
  };

  // ---------- путь «Сначала → Потом» ----------
  function drawPath() {
    const nav = $('.mpath'); nav.innerHTML = '';
    const g = meet().games || {}, cur = S.current ? MEET_GAMES.indexOf(S.current) : nextIdx();
    const row = document.createElement('div'); row.className = 'stones';
    MEET_GAMES.forEach((id, i) => {
      const s = document.createElement('span'); s.className = 'stone' + (g[id] ? ' done' : '') + (i === cur ? ' now' : '');
      s.textContent = g[id] ? '✓' : GAME_INFO[id].icon; s.title = pick(GAME_INFO[id].name);
      row.append(s);
    });
    const left = MEET_GAMES.filter((id) => !g[id]).length;
    const ft = document.createElement('div'); ft.className = 'mft';
    const a = MEET_GAMES[cur], b = MEET_GAMES[cur + 1];
    ft.textContent = a ? t('first') + ': ' + GAME_INFO[a].icon + ' ' + pick(GAME_INFO[a].name) + (b ? '  →  ' + t('then') + ': ' + GAME_INFO[b].icon + ' ' + pick(GAME_INFO[b].name) : '') + '  ·  ' + pick(L('осталось', 'қалды')) + ' ' + left : '';
    nav.append(row, ft);
  }

  // ---------- ход игры ----------
  async function play(id) {
    S.current = id; S.start = now(); S.paused = 0; S.repeats = 0; S.rests = 0; S.nudge = null;
    update('meet', (m) => ({ ...(m || { games: {} }), left: { game: id, at: Date.now() } }));
    drawPath();
    const obs = await GAMES[id]();
    clearTimeout(S.idleT);
    update('meet', (m) => { m = m || { games: {} }; return { ...m, left: null, games: { ...(m.games || {}), [id]: { ...obs, repeats: S.repeats, rests: S.rests, at: Date.now() } } }; });
    S.current = null; drawPath(); cheer();
    if (id === 'mood' || nextIdx() >= MEET_GAMES.length) return finish();
    between();
  }
  function between() {
    say(L('Спасибо! Пойдём дальше?', 'Рақмет! Әрі қарай барамыз ба?'));
    const box = $('.mplay'); box.innerHTML = ''; box.className = 'mplay';
    const next = document.createElement('button'); next.className = 'btn primary huge'; next.id = 'mNext'; next.textContent = '▶ ' + pick(L('Дальше', 'Әрі қарай'));
    const stop = document.createElement('button'); stop.className = 'btn outline'; stop.id = 'mStop'; stop.textContent = '🌙 ' + pick(L('На сегодня хватит', 'Бүгінге жетеді'));
    next.onclick = () => play(MEET_GAMES[nextIdx()]);
    stop.onclick = stopForToday;
    box.append(next, stop);
  }
  function stopForToday() {
    clearTimeout(S.idleT); stopSpeech();
    say(L('Хорошо! Продолжим в другой день. Я буду ждать!', 'Жарайды! Басқа күні жалғастырамыз. Мен күтемін!'));
    S.prompt = null; clearTimeout(S.idleT);              // игра закончена — больше ничего не повторяем
    const box = $('.mplay'); box.innerHTML = ''; box.className = 'mplay';
    const back = document.createElement('a'); back.className = 'btn primary'; back.id = 'mHome'; back.href = '#child'; back.textContent = '🏠 ' + pick(L('К заданиям', 'Тапсырмаларға'));
    box.append(back);
  }
  function finish() {
    clearTimeout(S.idleT); stopSpeech();
    drawPath();
    say(L('Мы прошли весь путь! Спасибо, друг!', 'Біз бүкіл жолды өттік! Рақмет, досым!'), { picture: '🏠✨' });
    S.prompt = null; clearTimeout(S.idleT);
    const box = $('.mplay'); box.innerHTML = ''; box.className = 'mplay';
    const back = document.createElement('a'); back.className = 'btn primary huge'; back.id = 'mHome'; back.href = '#child'; back.textContent = '🏠 ' + pick(L('К заданиям', 'Тапсырмаларға'));
    box.append(back);
  }
  function intro() {
    drawPath();
    if (!get('consent') && !get('lesson')) { bubble(t('noConsent')); return; }
    const started = nextIdx() > 0;
    say(started ? L('Привет! Это снова я, Лумик. Продолжим путешествие?', 'Сәлем! Бұл тағы мен, Лумик. Саяхатты жалғастырамыз ба?')
      : L('Привет! Я Лумик. Я собираюсь в путешествие. Поможешь мне?', 'Сәлем! Мен Лумикпін. Саяхатқа шыққалы жатырмын. Көмектесесің бе?'));
    if (nextIdx() >= MEET_GAMES.length) return finish();
    const box = $('.mplay'); box.innerHTML = ''; box.className = 'mplay';
    const go = document.createElement('button'); go.className = 'btn primary huge'; go.id = 'mGo'; go.textContent = '👍 ' + pick(L('Помогу!', 'Көмектесемін!'));
    go.onclick = () => play(MEET_GAMES[nextIdx()]);
    box.append(go);
  }

  // ---------- отдых ----------
  function openRest() {
    S.resting = true; S.rests++; S.pauseAt = now(); clearTimeout(S.idleT); stopSpeech();
    const ov = $('.restov'); ov.hidden = false;
    ov.querySelector('h2').textContent = t('restTitle');
    ov.querySelector('.breathe-t').textContent = t('breathe');
    $('#mBack').textContent = '↩ ' + t('restBack');
    $('#mStopRest').textContent = '🌙 ' + pick(L('На сегодня хватит', 'Бүгінге жетеді'));
  }
  function closeRest() {
    if (!S.resting) return;
    S.resting = false; S.paused += now() - S.pauseAt; $('.restov').hidden = true;
    if (S.current) { idleWatch(); if (S.prompt) say(S.prompt.map, S.prompt); }
  }

  addEventListener('pagehide', () => { S.alive = false; stopSpeech(); });
  intro();
}
