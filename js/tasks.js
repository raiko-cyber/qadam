import { settings } from './settings.js';
import { mascotSVG } from './mascot.js';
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

/** Анимированная иллюстрация: Лумик сам показывает движение (запасной вариант, если нет видео-образца). */
export function figureSVG(taskId) {
  const o = { viewBox: '0 -50 200 250' };
  if (taskId === 'smile') o.smile = true;
  if (taskId === 'brush') o.pawR = '<g class="tbrush"><rect x="118" y="142" width="44" height="7" rx="3.5" fill="#7FB3D5"/><rect x="108" y="137" width="13" height="13" rx="3" fill="#fff" stroke="#7FB3D5" stroke-width="2"/></g>';
  if (taskId === 'wash') o.after = '<g class="bubbles"><circle cx="86" cy="186" r="7"/><circle cx="112" cy="180" r="5"/><circle cx="100" cy="172" r="8"/><circle cx="122" cy="192" r="4"/></g>';
  if (taskId === 'clap') o.after = '<g class="burst"><line x1="100" y1="98" x2="100" y2="84"/><line x1="84" y1="104" x2="74" y2="94"/><line x1="116" y1="104" x2="126" y2="94"/></g>';
  return mascotSVG('fig fig-' + taskId, o);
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