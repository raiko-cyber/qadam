// Блок «Профиль ребёнка» у родителя: радар по итогам игры с Лумиком + мнение родителя из теста.
// Данные ребёнка вставляются только через textContent / createElementNS — никакого innerHTML.
import { get, set, update } from './store.js';
import { lang, pick } from './i18n.js';
import { meetScores, MEET_GAMES, GAME_INFO, BACKPACK, COLORS, MUSIC, MOODS } from './meet.js';

const L = (ru, kk) => ({ ru, kk });
export const AXES = [
  ['pic', L('Понимает картинки', 'Суретті түсінеді')],
  ['voice', L('Понимает речь на слух', 'Сөзді естіп түсінеді')],
  ['text', L('Понимает написанное', 'Жазылғанды түсінеді')],
  ['steps', L('Удерживает шаги', 'Қадамдарды есте сақтайды')],
  ['change', L('Спокойно к переменам', 'Өзгерісті тыныш қабылдайды')],
  ['overload', L('Справляется с пёстрым экраном', 'Түрлі-түсті экранмен жұмыс істейді')],
  ['emotions', L('Понимает чувства', 'Сезімдерді түсінеді')],
  ['help', L('Просит о помощи', 'Көмек сұрайды')],
];
const TX = {
  title: L('🎒 Профиль ребёнка по игре с Лумиком', '🎒 Лумикпен ойын бойынша бала профилі'),
  empty: L('Ребёнок ещё не играл. Откройте экран ребёнка и нажмите «Путешествие с Лумиком». Игра займёт 10–15 минут, можно в разные дни.', 'Бала әлі ойнаған жоқ. Бала экранын ашып, «Лумикпен саяхат» батырмасын басыңыз. Ойын 10–15 минут, әр күні бөліп ойнауға болады.'),
  open: L('Открыть игру на этом устройстве', 'Ойынды осы құрылғыда ашу'),
  game: L('В игре', 'Ойында'), parent: L('По словам родителя (тест)', 'Ата-ана айтуынша (тест)'),
  nodata: L('пока нет данных', 'әзірге дерек жоқ'),
  likes: L('Что нравится', 'Не ұнайды'), helps: L('Что помогает', 'Не көмектеседі'),
  bag: L('В рюкзак взял', 'Рюкзакқа салды'), color: L('Любимый цвет', 'Сүйікті түсі'), music: L('Музыка', 'Әуен'),
  mood: L('В конце игры', 'Ойын соңында'), left: L('Остановился на игре', 'Мына ойында тоқтады'),
  apply: L('Применить к настройкам заданий', 'Тапсырма баптауларына қолдану'), applied: L('✓ Настройки обновлены по игре', '✓ Баптаулар ойын бойынша жаңартылды'),
  disclaimer: L('Это наблюдения в игре, а не диагноз.', 'Бұл — ойындағы бақылау, диагноз емес.'),
  progress: L('Пройдено мини-игр', 'Өтілген шағын ойындар'),
};
const word = (v) => v == null ? null : v >= 0.75 ? L('легко', 'оңай') : v >= 0.5 ? L('получается', 'шығады') : v >= 0.3 ? L('с подсказкой', 'көмекпен') : L('пока трудно', 'әзірге қиын');

/** Мнение родителя из теста: 0..3 → 0..1 (только оси, о которых спрашивает тест). */
function parentScores() {
  const p = get('profile'), a = p && !p.skipped ? p.answers : null;
  if (!a) return {};
  const n = (v) => typeof v === 'number' ? v / 3 : null;
  return { pic: n(a.q2), voice: n(a.q1), emotions: n(a.q3), overload: a.q4 == null ? null : 1 - a.q4 / 3, change: a.q5 == null ? null : 1 - a.q5 / 3 };
}

/** Что помогает — простые советы из наблюдений. */
function advice(m, s) {
  const g = m.games || {}, out = [];
  const fm = [['pic', L('Показывайте картинку', 'Суретті көрсетіңіз')], ['voice', L('Говорите словами', 'Сөзбен айтыңыз')], ['text', L('Пишите короткое слово', 'Қысқа сөз жазыңыз')]]
    .filter(([k]) => s[k] != null).sort((a, b) => s[b[0]] - s[a[0]]);
  if (fm.length) out.push(fm[0][1]);
  if (g.steps) out.push(g.steps.held >= 2 ? L('Можно давать просьбу из ' + g.steps.held + ' шагов', g.steps.held + ' қадамнан тұратын өтініш беруге болады') : L('Одна просьба за раз', 'Бір уақытта бір өтініш'));
  if (g.music && g.music.choice !== 'fun') out.push(L('Тихий звук или без музыки', 'Тыныш дыбыс немесе әуенсіз'));
  if (g.rain && g.rain.reaction !== 'forest') out.push(L('Предупреждать о переменах заранее, показывать «Сначала → Потом»', 'Өзгерісті алдын ала ескерту, «Алдымен → Кейін» көрсету'));
  if (s.overload != null && s.overload < 0.5) out.push(L('Спокойный экран, мало деталей', 'Тыныш экран, аз бөлшек'));
  if (s.help != null && s.help < 0.6) out.push(L('Учить просить помощь: кнопка «Помощь» всегда рядом', 'Көмек сұрауға үйрету: «Көмек» батырмасы әрдайым қасында'));
  if (g.rain?.rested || Object.values(g).some((x) => x?.rests)) out.push(L('Отдых помогает: ребёнок сам выбирал «Отдохнуть»', 'Демалыс көмектеседі: бала өзі «Демалуды» таңдады'));
  return out;
}

const SVGNS = 'http://www.w3.org/2000/svg';
const el = (tag, attrs = {}, text) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); if (text != null) e.textContent = text; return e; };
const sv = (tag, attrs = {}, text) => { const e = document.createElementNS(SVGNS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); if (text != null) e.textContent = text; return e; };

function radar(s, ps) {
  const W = 640, H = 440, cx = W / 2, cy = H / 2, R = 135, n = AXES.length;
  const pt = (i, v) => { const a = -Math.PI / 2 + (i * 2 * Math.PI) / n; return [cx + Math.cos(a) * R * v, cy + Math.sin(a) * R * v]; };
  const svg = sv('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'radar', role: 'img' });
  svg.append(sv('title', {}, pick(TX.title)));
  [0.25, 0.5, 0.75, 1].forEach((r) => svg.append(sv('polygon', { points: AXES.map((_, i) => pt(i, r).join(',')).join(' '), class: 'r-ring' })));
  AXES.forEach(([k, label], i) => {
    const has = s[k] != null;
    const [x, y] = pt(i, 1), [lx, ly] = pt(i, 1.2);
    svg.append(sv('line', { x1: cx, y1: cy, x2: x, y2: y, class: 'r-axis' + (has ? '' : ' r-none') }));
    const anchor = Math.abs(lx - cx) < 10 ? 'middle' : lx > cx ? 'start' : 'end';
    const tx = sv('text', { x: lx, y: ly, 'text-anchor': anchor, class: 'r-label' + (has ? '' : ' r-none') });
    splitLabel(pick(label)).forEach((line, j) => tx.append(sv('tspan', { x: lx, dy: j ? '1.15em' : '0' }, line)));
    if (!has) tx.append(sv('tspan', { x: lx, dy: '1.2em', class: 'r-nd' }, pick(TX.nodata)));
    svg.append(tx);
  });
  const have = AXES.map(([k], i) => [k, i]).filter(([k]) => s[k] != null);
  if (have.length >= 3) svg.append(sv('polygon', { points: have.map(([k, i]) => pt(i, Math.max(s[k], 0.05)).join(',')).join(' '), class: 'r-game' }));
  have.forEach(([k, i]) => { const [x, y] = pt(i, Math.max(s[k], 0.05)); svg.append(sv('circle', { cx: x, cy: y, r: 6, class: 'r-dot' })); });
  AXES.forEach(([k], i) => { if (ps[k] == null) return; const [x, y] = pt(i, Math.max(ps[k], 0.05)); svg.append(sv('rect', { x: x - 5, y: y - 5, width: 10, height: 10, transform: 'rotate(45 ' + x + ' ' + y + ')', class: 'r-parent' })); });
  return svg;
}

/** Длинную подпись делим на две строки по пробелу ближе к середине. */
function splitLabel(s) {
  if (s.length <= 16) return [s];
  const mid = s.length / 2; let best = -1;
  for (let i = 0; i < s.length; i++) if (s[i] === ' ' && (best < 0 || Math.abs(i - mid) < Math.abs(best - mid))) best = i;
  return best < 0 ? [s] : [s.slice(0, best), s.slice(best + 1)];
}

export function fillMeetCard(box, rerender) {
  box.textContent = '';
  const m = get('meet') || { games: {} }, g = m.games || {};
  const done = MEET_GAMES.filter((id) => g[id]).length;
  box.append(el('h2', {}, pick(TX.title)));
  if (!done) {
    box.append(el('p', { class: 'muted' }, pick(TX.empty)));
    const a = el('a', { class: 'btn outline', href: '#meet', target: 'qadam-child' }, '🎒 ' + pick(TX.open)); box.append(a);
    box.append(el('p', { class: 'disclaimer' }, 'ℹ️ ' + pick(TX.disclaimer)));
    return;
  }
  box.append(el('p', { class: 'muted' }, pick(TX.progress) + ': ' + done + ' / ' + MEET_GAMES.length));
  const s = meetScores(m), ps = parentScores();
  const wrap = el('div', { class: 'rwrap' });
  wrap.append(radar(s, ps));
  const legend = el('div', { class: 'rlegend' });
  const li = (cls, text) => { const d = el('div'); d.append(el('i', { class: cls }), document.createTextNode(text)); return d; };
  legend.append(li('lg-game', pick(TX.game)));
  if (Object.values(ps).some((v) => v != null)) legend.append(li('lg-parent', pick(TX.parent)));
  const dl = el('dl', { class: 'rlist' });
  AXES.forEach(([k, label]) => { dl.append(el('dt', {}, pick(label))); dl.append(el('dd', { class: s[k] == null ? 'r-nd' : '' }, pick(word(s[k]) || TX.nodata))); });
  legend.append(dl);
  wrap.append(legend);
  box.append(wrap);

  const cards = el('div', { class: 'rcards' });
  const likes = el('div', { class: 'rcard likes' }); likes.append(el('h3', {}, '💛 ' + pick(TX.likes)));
  const row = (label, value, swatch) => { const p = el('p'); p.append(el('b', {}, label + ': ')); if (swatch) p.append(el('i', { class: 'swatch', style: 'background:' + swatch })); p.append(document.createTextNode(value)); return p; };
  if (BACKPACK[g.backpack?.choice]) likes.append(row(pick(TX.bag), BACKPACK[g.backpack.choice].icon + ' ' + pick(BACKPACK[g.backpack.choice])));
  if (COLORS[g.house?.choice]) likes.append(row(pick(TX.color), pick(COLORS[g.house.choice]), COLORS[g.house.choice].hex));
  if (MUSIC[g.music?.choice]) likes.append(row(pick(TX.music), MUSIC[g.music.choice].icon + ' ' + pick(MUSIC[g.music.choice])));
  if (MOODS[g.mood?.choice]) likes.append(row(pick(TX.mood), MOODS[g.mood.choice].icon + ' ' + pick(MOODS[g.mood.choice])));
  if (m.left && GAME_INFO[m.left.game]) likes.append(row(pick(TX.left), GAME_INFO[m.left.game].icon + ' ' + pick(GAME_INFO[m.left.game].name)));
  const helps = el('div', { class: 'rcard helps' }); helps.append(el('h3', {}, '🌱 ' + pick(TX.helps)));
  const ul = el('ul'); advice(m, s).forEach((a) => ul.append(el('li', {}, pick(a)))); helps.append(ul);
  cards.append(likes, helps);
  box.append(cards);

  // Применить к профилю: формат, длина инструкции, тихий режим, предупреждение о переменах
  const canApply = s.pic != null || s.voice != null || g.steps || g.music || g.rain;
  if (canApply) {
    const applied = get('profile')?.source === 'game' && get('profile')?.meetAt === (m.games.mood?.at || done);
    const b = el('button', { class: 'btn primary', id: 'meetApply' }, applied ? pick(TX.applied) : pick(TX.apply));
    if (applied) b.disabled = true;
    b.onclick = () => {
      update('profile', (p) => {
        p = { format: 'mixed', steps: 1, quiet: true, warnChanges: true, calmPraise: true, ...(p || {}) };
        if (s.pic != null && s.voice != null) p.format = s.pic - s.voice > 0.2 ? 'picture' : s.voice - s.pic > 0.2 ? 'audio' : 'mixed';
        if (g.steps) p.steps = g.steps.held >= 2 ? 2 : 1;
        if (g.music) p.quiet = g.music.choice !== 'fun';
        if (g.rain) p.warnChanges = g.rain.reaction !== 'forest';
        if (s.emotions != null) p.calmPraise = s.emotions < 0.5;
        return { ...p, skipped: false, source: 'game', meetAt: m.games.mood?.at || done, ts: Date.now() };
      });
      rerender?.();
    };
    box.append(b);
  }
  box.append(el('p', { class: 'disclaimer' }, 'ℹ️ ' + pick(TX.disclaimer)));
}
