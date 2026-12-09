// Карточки для ребёнка: нажал — карточка говорит фразу (ru/kk). Для детей, которым трудно ответить словами.
// «Помоги», «Больно», «Туалет» сразу приходят родителю на телефон.
import { update, uid } from './store.js';
import { lang, pick } from './i18n.js';
import { speak, stopSpeech } from './speech.js';

const L = (ru, kk) => ({ ru, kk });
export const CARD_GROUPS = [
  { id: 'answer', icon: '💬', name: L('Ответы', 'Жауаптар'), cards: [
    { id: 'yes', icon: '✅', name: L('Да', 'Иә'), say: L('Да.', 'Иә.') },
    { id: 'no', icon: '❌', name: L('Нет', 'Жоқ'), say: L('Нет.', 'Жоқ.') },
    { id: 'dunno', icon: '🤷', name: L('Не знаю', 'Білмеймін'), say: L('Не знаю.', 'Білмеймін.') },
    { id: 'again', icon: '🔁', name: L('Ещё раз', 'Тағы бір рет'), say: L('Ещё раз, пожалуйста.', 'Тағы бір рет, өтінемін.') },
    { id: 'help', icon: '🙋', name: L('Помоги', 'Көмектес'), say: L('Помоги мне, пожалуйста.', 'Маған көмектесші.'), alert: true },
    { id: 'stop', icon: '✋', name: L('Стоп', 'Тоқта'), say: L('Стоп. Хватит.', 'Тоқта. Жетеді.') },
    { id: 'done', icon: '👍', name: L('Я сделал', 'Жасадым'), say: L('Я сделал!', 'Мен жасадым!') },
    { id: 'like', icon: '❤️', name: L('Нравится', 'Ұнайды'), say: L('Мне нравится.', 'Маған ұнайды.') },
  ] },
  { id: 'feel', icon: '🙂', name: L('Чувства', 'Сезімдер'), cards: [
    { id: 'good', icon: '😊', name: L('Хорошо', 'Жақсы'), say: L('Мне хорошо.', 'Маған жақсы.') },
    { id: 'sad', icon: '😢', name: L('Грустно', 'Мұңды'), say: L('Мне грустно.', 'Мен мұңайып тұрмын.') },
    { id: 'angry', icon: '😠', name: L('Злюсь', 'Ашуланамын'), say: L('Я злюсь.', 'Мен ашуланып тұрмын.') },
    { id: 'scared', icon: '😨', name: L('Страшно', 'Қорқамын'), say: L('Мне страшно.', 'Маған қорқынышты.') },
    { id: 'tired', icon: '😴', name: L('Устал', 'Шаршадым'), say: L('Я устал.', 'Мен шаршадым.') },
    { id: 'pain', icon: '🤕', name: L('Больно', 'Ауырады'), say: L('Мне больно.', 'Маған ауырады.'), alert: true },
    { id: 'loud', icon: '🙉', name: L('Шумно', 'Шулы'), say: L('Слишком шумно.', 'Тым шулы.') },
    { id: 'bored', icon: '😐', name: L('Скучно', 'Іш пысты'), say: L('Мне скучно.', 'Менің ішім пысты.') },
  ] },
  { id: 'want', icon: '🤲', name: L('Я хочу', 'Мен қалаймын'), cards: [
    { id: 'drink', icon: '🥤', name: L('Пить', 'Су ішу'), say: L('Я хочу пить.', 'Мен су ішкім келеді.') },
    { id: 'eat', icon: '🍎', name: L('Есть', 'Тамақ'), say: L('Я хочу есть.', 'Мен тамақ жегім келеді.') },
    { id: 'toilet', icon: '🚽', name: L('Туалет', 'Дәретхана'), say: L('Я хочу в туалет.', 'Мен дәретханаға барғым келеді.'), alert: true },
    { id: 'rest', icon: '🛋️', name: L('Отдохнуть', 'Демалу'), say: L('Я хочу отдохнуть.', 'Мен демалғым келеді.') },
    { id: 'hug', icon: '🤗', name: L('Обнять', 'Құшақтау'), say: L('Обними меня.', 'Мені құшақташы.') },
    { id: 'play', icon: '🧸', name: L('Играть', 'Ойнау'), say: L('Я хочу играть.', 'Мен ойнағым келеді.') },
    { id: 'quiet', icon: '🤫', name: L('Тишину', 'Тыныштық'), say: L('Я хочу тишины.', 'Маған тыныштық керек.') },
    { id: 'home', icon: '🏠', name: L('Домой', 'Үйге'), say: L('Я хочу домой.', 'Мен үйге барғым келеді.') },
  ] },
];
export const CARD_BY_ID = Object.fromEntries(CARD_GROUPS.flatMap((g) => g.cards.map((c) => [c.id, c])));
const TX = { close: L('Закрыть', 'Жабу'), title: L('Карточки', 'Карточкалар'), hint: L('Нажми на карточку — она скажет за тебя', 'Карточканы бас — ол сен үшін айтады'),
  sent: L('Взрослый получил сигнал', 'Ересекке хабар кетті') };

/** Рисует карточки в root. onClose — если задан, показывается кнопка «Закрыть». */
export function mountCards(root, { onClose, back } = {}) {
  let group = 'answer', lastAlert = {};
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  function draw() {
    root.textContent = '';
    const wrap = el('div', 'cards');
    const head = el('div', 'cards-head');
    head.append(el('h2', null, '💬 ' + pick(TX.title)));
    if (onClose) { const x = el('button', 'btn cards-close', '✕ ' + pick(TX.close)); x.id = 'cardsClose'; x.onclick = () => { stopSpeech(); onClose(); }; head.append(x); }
    if (back) { const a = el('a', 'btn cards-close', back.label); a.href = back.href; a.id = 'cardsBack'; head.append(a); }
    const said = el('div', 'cards-said'); said.setAttribute('aria-live', 'polite');
    said.append(el('span', 'cs-ic', '💬'), el('span', 'cs-t', pick(TX.hint)));
    const tabs = el('div', 'cards-tabs');
    for (const g of CARD_GROUPS) {
      const b = el('button', 'cards-tab' + (g.id === group ? ' on' : ''), g.icon + ' ' + pick(g.name)); b.dataset.group = g.id;
      b.onclick = () => { group = g.id; draw(); };
      tabs.append(b);
    }
    const grid = el('div', 'cards-grid');
    for (const c of CARD_GROUPS.find((g) => g.id === group).cards) {
      const b = el('button', 'pcard' + (c.alert ? ' alert' : '')); b.dataset.card = c.id;
      b.append(el('span', 'pc-ic', c.icon), el('b', null, pick(c.name)));
      b.onclick = () => {
        grid.querySelectorAll('.pcard.on').forEach((x) => x.classList.remove('on')); b.classList.add('on');
        said.textContent = ''; said.append(el('span', 'cs-ic', c.icon), el('span', 'cs-t', pick(c.say)));
        speak(c.say, lang());
        if (c.alert && Date.now() - (lastAlert[c.id] || 0) > 60000) {        // сигнал взрослому, не чаще раза в минуту
          lastAlert[c.id] = Date.now();
          update('notes', (n) => [{ id: uid(), ts: Date.now(), type: 'help', reason: 'card:' + c.id, read: false }, ...(n || [])].slice(0, 50), []);
          said.append(el('small', 'cs-sent', '📲 ' + pick(TX.sent)));
        }
      };
      grid.append(b);
    }
    wrap.append(head, said, tabs, grid);
    root.append(wrap);
  }
  draw();
}
