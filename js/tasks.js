import { settings } from './settings.js';
// Библиотека заданий по темам, иллюстрации, расчёт профиля и лестница форматов.
export const THEMES = {
  move: { icon: '🤸', ru: 'Движения', kk: 'Қимыл' },
  hygiene: { icon: '🪥', ru: 'Гигиена', kk: 'Гигиена' },
  emotions: { icon: '😊', ru: 'Эмоции', kk: 'Эмоциялар' },
};

// frame — что должно быть видно в кадре; face — нужна модель лица.
export const TASKS = {
  raise: {
    theme: 'move', icon: '✋', frame: { arms: true, headroom: true },
    name: { ru: 'Поднять руку', kk: 'Қолды көтеру' },
    say: { ru: 'Подними руку вверх.', kk: 'Қолыңды жоғары көтер.' },
    praise: { ru: 'Молодец! Рука вверху!', kk: 'Жарайсың! Қолың жоғарыда!' },
  },
  clap: {
    theme: 'move', icon: '👏', frame: { arms: true },
    name: { ru: 'Хлопнуть в ладоши', kk: 'Қол шапалақтау' },
    say: { ru: 'Хлопни в ладоши.', kk: 'Қолыңды шапалақта.' },
    praise: { ru: 'Молодец! Хороший хлопок!', kk: 'Жарайсың! Керемет шапалақ!' },
  },
  wave: {
    theme: 'move', icon: '👋', frame: { arms: true, headroom: true },
    name: { ru: 'Помахать рукой', kk: 'Қол бұлғау' },
    say: { ru: 'Помаши рукой.', kk: 'Қолыңды бұлға.' },
    praise: { ru: 'Молодец! Привет!', kk: 'Жарайсың! Сәлем!' },
  },
  brush: {
    theme: 'hygiene', icon: '🪥', frame: { arms: true }, duration: true,
    name: { ru: 'Показать, как чистить зубы', kk: 'Тіс тазалауды көрсету' },
    say: { ru: 'Покажи, как чистишь зубы.', kk: 'Тісіңді қалай тазалайтыныңды көрсет.' },
    praise: { ru: 'Молодец! Зубы чистые!', kk: 'Жарайсың! Тістерің таза!' },
  },
  wash: {
    theme: 'hygiene', icon: '🧼', frame: { arms: true }, duration: true,
    name: { ru: 'Показать, как мыть руки', kk: 'Қол жууды көрсету' },
    say: { ru: 'Потри ладошки.', kk: 'Алақаныңды ысқыла.' },
    praise: { ru: 'Молодец! Руки чистые!', kk: 'Жарайсың! Қолың таза!' },
  },
  smile: {
    theme: 'emotions', icon: '😊', frame: { face: true }, face: true,
    name: { ru: 'Улыбнуться', kk: 'Күлімдеу' },
    say: { ru: 'Улыбнись.', kk: 'Күлімде.' },
    praise: { ru: 'Какая красивая улыбка!', kk: 'Қандай әдемі күлкі!' },
  },
};
const PRE = { ru: 'Встань перед камерой.', kk: 'Камераның алдына тұр.' };
const PRE_SIT = { ru: 'Сядь ровно перед камерой.', kk: 'Камераның алдына түзу отыр.' };

/** Особые интересы ребёнка — награда после задания и «Потом» в доске «Сначала — Потом». */
export const INTERESTS = {
  train: { icon: '🚂', ru: 'Поезда', kk: 'Пойыздар' },
  dino: { icon: '🦕', ru: 'Динозавры', kk: 'Динозаврлар' },
  space: { icon: '🚀', ru: 'Космос', kk: 'Ғарыш' },
  animals: { icon: '🐱', ru: 'Животные', kk: 'Жануарлар' },
  cars: { icon: '🚗', ru: 'Машины', kk: 'Көліктер' },
  numbers: { icon: '🔢', ru: 'Цифры', kk: 'Сандар' },
  music: { icon: '🎵', ru: 'Музыка', kk: 'Музыка' },
  water: { icon: '💧', ru: 'Вода и пузыри', kk: 'Су мен көпіршік' },
  star: { icon: '⭐', ru: 'Звёздочки', kk: 'Жұлдызшалар' },
};
export const interestOf = (p) => INTERESTS[p?.interest] || INTERESTS.star;

/** Короткая фраза-инструкция: одно действие, без отрицаний. 2 шага — только если позволяет профиль. */
export function instruction(taskId, lang, steps = 1) {
  const say = TASKS[taskId].say[lang];
  const pre = settings().posture === 'sit' ? PRE_SIT : PRE;
  return steps === 2 && TASKS[taskId].theme === 'move' ? pre[lang] + ' ' + say : say;
}
export const instructionMap = (taskId, steps) => ({ ru: instruction(taskId, 'ru', steps), kk: instruction(taskId, 'kk', steps) });

/** Анимированная иллюстрация (SVG) — запасной вариант, если нет видео-образца. */
export function figureSVG(taskId) {
  if (taskId === 'smile') {
    return `<svg class="fig fig-smile" viewBox="0 0 200 200" aria-hidden="true">
      <circle cx="100" cy="100" r="80" class="head"/>
      <circle cx="72" cy="85" r="7" class="eye"/><circle cx="128" cy="85" r="7" class="eye"/>
      <circle cx="58" cy="118" r="10" class="cheek"/><circle cx="142" cy="118" r="10" class="cheek"/>
      <path d="M72 132 L128 132" class="mouth m-flat"/>
      <path d="M64 120 Q100 165 136 120" class="mouth m-smile"/>
    </svg>`;
  }
  let arms;
  switch (taskId) {
    case 'brush':
      arms = `<g class="arm arm-l"><line x1="82" y1="95" x2="82" y2="152" class="limb"/><circle cx="82" cy="157" r="8" class="hand"/></g>
        <g class="brushArm"><polyline points="118,95 144,124 116,72" class="limb" fill="none"/>
        <rect x="84" y="61" width="34" height="6" rx="3" class="tool"/><rect x="84" y="55" width="9" height="7" rx="2" class="bristle"/>
        <circle cx="116" cy="72" r="8" class="hand"/></g>`; break;
    case 'wash':
      arms = `<g class="washL"><polyline points="82,95 64,128 94,140" class="limb" fill="none"/><circle cx="94" cy="140" r="8" class="hand"/></g>
        <g class="washR"><polyline points="118,95 136,128 106,140" class="limb" fill="none"/><circle cx="106" cy="140" r="8" class="hand"/></g>
        <g class="bubbles"><circle cx="86" cy="126" r="5"/><circle cx="112" cy="122" r="4"/><circle cx="100" cy="118" r="6"/><circle cx="118" cy="138" r="3"/></g>`; break;
    default:
      arms = `<g class="arm arm-l"><line x1="82" y1="95" x2="82" y2="152" class="limb"/><circle cx="82" cy="157" r="8" class="hand"/></g>
        <g class="arm arm-r"><line x1="118" y1="95" x2="118" y2="152" class="limb"/><circle cx="118" cy="157" r="8" class="hand"/></g>
        <g class="burst"><line x1="100" y1="112" x2="100" y2="100"/><line x1="86" y1="118" x2="78" y2="110"/><line x1="114" y1="118" x2="122" y2="110"/></g>`;
  }
  return `<svg class="fig fig-${taskId}" viewBox="0 0 200 250" aria-hidden="true">
    <ellipse cx="100" cy="242" rx="55" ry="6" fill="#00000012"/>
    <line x1="100" y1="80" x2="100" y2="165" class="limb"/>
    <line x1="100" y1="165" x2="78" y2="235" class="limb"/>
    <line x1="100" y1="165" x2="122" y2="235" class="limb"/>
    <line x1="82" y1="95" x2="118" y2="95" class="limb"/>
    <circle cx="100" cy="52" r="27" class="head"/>
    <circle cx="91" cy="48" r="3" class="eye"/><circle cx="109" cy="48" r="3" class="eye"/>
    <path d="M90 61 Q100 69 110 61" class="mouth"/>
    ${arms}
  </svg>`;
}

/** Видео-образцы: media/index.json, например {"brush": "brush.mp4"}. Нет видео — показываем анимацию. */
let mediaIndex = {};
export const mediaReady = fetch(new URL('../media/index.json', import.meta.url)).then((r) => r.ok ? r.json() : {}).then((j) => { mediaIndex = j || {}; }).catch(() => {});
export function demoHTML(taskId) {
  const f = mediaIndex[taskId];
  if (f) return `<video class="demo-video" src="media/${f}" autoplay loop muted playsinline></video>`;
  return `<div class="figure">${figureSVG(taskId)}</div>`;
}

/**
 * Профиль поддержки из ответов теста. НЕ диагноз — только настройки.
 * a: {q1..q5: 0..3, q6: 'picture'|'audio'|'mixed'}
 */
export function computeProfile(a) {
  let format = a.q6 || 'mixed';
  if (format === 'audio' && a.q1 <= 1) format = 'mixed';    // на слух понимает редко — добавим картинку
  if (format === 'picture' && a.q2 <= 1) format = 'mixed';  // картинку понимает редко — добавим голос
  return {
    format,
    steps: a.q1 >= 2 && a.q2 >= 2 ? 2 : 1,
    quiet: a.q4 >= 2,
    warnChanges: a.q5 >= 2,
    calmPraise: a.q3 <= 1,                    // эмоции на лицах даются сложнее → спокойная похвала
    moreTime: a.q1 <= 1 || a.q2 <= 1,         // понимание даётся труднее → больше времени на ответ (15 с)
    answers: a,
    ts: Date.now(),
  };
}

/** Лестница: первый формат из профиля, затем остальные. Картинка → голос → вместе → родитель. */
export function ladderFor(format, noSound = false) {
  // Каждая ступень даёт больше поддержки, а не меньше.
  if (noSound) return ['picture'];                          // звук выключен — только картинка, затем взрослый
  if (format === 'mixed') return ['mixed', 'slow'];         // уже максимум форматов → то же, но медленно
  if (format === 'audio') return ['audio', 'picture', 'mixed'];
  return ['picture', 'audio', 'mixed'];                     // как в задании: картинка → голос → вместе → взрослый
}
