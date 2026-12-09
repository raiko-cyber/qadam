// «Әліппе / Алфавит»: ребёнок нажимает букву — видит слово с картинкой и слышит его.
// Игра «Найди букву»: Лумик просит найти букву, любой выбор встречается мягко, без ошибок и очков.
import { t, lang, pick, langSwitch, bindLang } from './i18n.js';
import { speak, stopSpeech } from './speech.js';
import { mascotSVG } from './mascot.js';
import { sayLetter, sayLetterWord, sayWhere } from './abc-say.js';

const L = (ru, kk) => ({ ru, kk });
// [буква, слово, картинка, где буква в слове: undefined — в начале, 'mid' — в середине/конце, 'sign' — знак без звука]
export const KK = [['А', 'алма', '🍎'], ['Ә', 'әтеш', '🐓'], ['Б', 'балық', '🐟'], ['В', 'велосипед', '🚲'], ['Г', 'гүл', '🌸'], ['Ғ', 'ғарыш', '🚀'],
  ['Д', 'дельфин', '🐬'], ['Е', 'есік', '🚪'], ['Ё', 'ёлка', '🎄'], ['Ж', 'жұлдыз', '⭐'], ['З', 'зебра', '🦓'], ['И', 'ит', '🐕'], ['Й', 'йогурт', '🥛'],
  ['К', 'кітап', '📖'], ['Қ', 'қоян', '🐰'], ['Л', 'лимон', '🍋'], ['М', 'мысық', '🐱'], ['Н', 'нан', '🍞'], ['Ң', 'таң', '🌅', 'mid'], ['О', 'орындық', '🪑'],
  ['Ө', 'өрік', '🍑'], ['П', 'пияз', '🧅'], ['Р', 'раушан', '🌹'], ['С', 'сәбіз', '🥕'], ['Т', 'түлкі', '🦊'], ['У', 'уақыт', '⏰'], ['Ұ', 'ұшақ', '✈️'],
  ['Ү', 'үкі', '🦉'], ['Ф', 'футбол', '⚽'], ['Х', 'хат', '✉️'], ['Һ', 'айдаһар', '🐉', 'mid'], ['Ц', 'цирк', '🎪'], ['Ч', 'чемодан', '🧳'], ['Ш', 'шар', '🎈'],
  ['Щ', 'щётка', '🪥'], ['Ъ', 'белгі', '', 'sign'], ['Ы', 'ыдыс', '🍽️'], ['І', 'ірімшік', '🧀'], ['Ь', 'белгі', '', 'sign'], ['Э', 'экран', '📺'], ['Ю', 'юбка', '👗'], ['Я', 'яхта', '⛵']];
export const RU = [['А', 'арбуз', '🍉'], ['Б', 'банан', '🍌'], ['В', 'волк', '🐺'], ['Г', 'гриб', '🍄'], ['Д', 'дом', '🏠'], ['Е', 'ель', '🌲'], ['Ё', 'ёжик', '🦔'],
  ['Ж', 'жираф', '🦒'], ['З', 'заяц', '🐰'], ['И', 'индюк', '🦃'], ['Й', 'йогурт', '🥛'], ['К', 'кот', '🐱'], ['Л', 'лиса', '🦊'], ['М', 'мяч', '⚽'], ['Н', 'нос', '👃'],
  ['О', 'облако', '☁️'], ['П', 'пингвин', '🐧'], ['Р', 'рыба', '🐟'], ['С', 'солнце', '☀️'], ['Т', 'торт', '🎂'], ['У', 'утка', '🦆'], ['Ф', 'флаг', '🚩'], ['Х', 'хлеб', '🍞'],
  ['Ц', 'цветок', '🌸'], ['Ч', 'часы', '⌚'], ['Ш', 'шар', '🎈'], ['Щ', 'щенок', '🐶'], ['Ъ', 'твёрдый знак', '', 'sign'], ['Ы', 'сыр', '🧀', 'mid'], ['Ь', 'мягкий знак', '', 'sign'],
  ['Э', 'эскимо', '🍦'], ['Ю', 'юла', '🪀'], ['Я', 'яблоко', '🍎']];
const TX = {
  title: L('Алфавит', 'Әліппе'), kk: L('Қазақша', 'Қазақша'), ru: L('Русский', 'Орысша'),
  listen: L('Слушать', 'Тыңдау'), find: L('Найди букву', 'Әріпті тап'),
  hello: L('Нажми на любую букву — я скажу её.', 'Кез келген әріпті бас — мен оны айтамын.'),
  where: L('Где буква', 'Әріп қайда:'), thanks: L('Спасибо! Это буква', 'Рақмет! Бұл —'), yes: L('Да! Это буква', 'Иә! Бұл —'),
  sign: L('Этот знак не звучит сам, он помогает другим буквам.', 'Бұл белгі өзі дыбысталмайды, басқа әріптерге көмектеседі.'),
  back: L('К заданиям', 'Тапсырмаларға'), mid: L('в середине слова', 'сөздің ішінде'),
};

export function mountAbc(root) {
  const S = { alpha: lang() === 'kk' ? 'kk' : 'ru', mode: 'listen' };
  const letters = () => (S.alpha === 'kk' ? KK : RU);
  const $ = (s) => root.querySelector(s);
  const voiceSay = (text) => speak({ ru: text, kk: text }, S.alpha, { slow: S.alpha === 'ru' });

  root.innerHTML = '<div class="meet abc"><header class="chead"><span class="logo">Қадам</span>' + langSwitch() + '<a class="btn restbtn" id="aBack" href="#child"></a></header>' +
    '<nav class="abcbar"><div class="seg" id="aAlpha"></div><div class="seg" id="aMode"></div></nav>' +
    '<section class="mstage"><div class="mlumik">' + mascotSVG('lumik') + '</div><div class="mbubble" role="status"></div><div class="mplay abcgrid"></div></section></div>';
  bindLang(root);
  $('#aBack').textContent = '🏠 ' + pick(TX.back);

  function seg(box, items, cur, on) {
    box.textContent = '';
    items.forEach(([id, label]) => { const b = document.createElement('button'); b.className = 'opt' + (id === cur ? ' on' : ''); b.dataset.v = id; b.textContent = label; b.onclick = () => on(id); box.append(b); });
  }
  function bubble(big, text, pic) {
    const b = $('.mbubble'); b.textContent = '';
    const d = document.createElement('div'); d.className = 'mb-in';
    if (big) { const s = document.createElement('span'); s.className = 'abc-big'; s.textContent = big; d.append(s); }
    if (pic) { const s = document.createElement('span'); s.className = 'mb-pic'; s.textContent = pic; d.append(s); }
    if (text) { const s = document.createElement('span'); s.className = 'mb-text'; s.textContent = text; d.append(s); }
    b.append(d);
  }
  function hop() { const m = $('.lumik'); m.classList.remove('hop'); void m.offsetWidth; m.classList.add('hop'); }
  function show(row) {
    const [ch, word, pic, kind] = row;
    if (kind === 'sign') { bubble(ch, pick(TX.sign)); voiceSay(S.alpha === 'kk' ? pick({ ru: TX.sign.kk, kk: TX.sign.kk }) : TX.sign.ru); return; }
    const w = word.charAt(0).toUpperCase() + word.slice(1);
    bubble(ch, w + (kind === 'mid' ? ' (' + pick(TX.mid) + ')' : ''), pic);
    voiceSay(sayLetterWord(S.alpha, ch, word));
    hop();
  }
  function grid(onTap, subset) {
    const box = $('.mplay'); box.textContent = ''; box.className = 'mplay abcgrid' + (subset ? ' quiz' : '');
    (subset || letters()).forEach((row) => {
      const b = document.createElement('button'); b.className = 'abcl'; b.dataset.letter = row[0]; b.textContent = row[0];
      b.onclick = () => onTap(row, b); box.append(b);
    });
  }
  function listen() { bubble('', pick(TX.hello)); grid((row) => show(row)); }
  function quiz() {
    const pool = letters().filter((r) => r[3] !== 'sign');
    const target = pool[Math.floor(Math.random() * pool.length)];
    const others = pool.filter((r) => r !== target).sort(() => Math.random() - 0.5).slice(0, 3);
    const opts = [target, ...others].sort(() => Math.random() - 0.5);
    const ask = () => { bubble(target[0], pick(TX.where) + ' ' + target[0] + '?'); voiceSay(sayWhere(S.alpha, target[0])); };
    ask();
    grid((row, b) => {
      if (row === target) { b.classList.add('picked'); hop(); bubble(row[0], pick(TX.yes) + ' ' + row[0] + '! ' + row[1].charAt(0).toUpperCase() + row[1].slice(1) + '.', row[2]); voiceSay(sayLetterWord(S.alpha, row[0], row[1])); setTimeout(() => { if (S.mode === 'find') quiz(); }, 2600); }
      else { bubble(row[0], pick(TX.thanks) + ' ' + row[0] + '. ' + pick(TX.where) + ' ' + target[0] + '?'); voiceSay(sayLetter(S.alpha, row[0])).then(() => { if (S.mode === 'find' && $('.mplay').dataset.target === target[0]) voiceSay(sayWhere(S.alpha, target[0])); }); }      // не ошибка — просто называем букву
    }, opts);
    $('.mplay').dataset.target = target[0];
  }
  function draw() {
    stopSpeech();
    seg($('#aAlpha'), [['kk', 'Қазақша'], ['ru', 'Русский']], S.alpha, (v) => { S.alpha = v; draw(); });
    seg($('#aMode'), [['listen', '🔊 ' + pick(TX.listen)], ['find', '🔎 ' + pick(TX.find)]], S.mode, (v) => { S.mode = v; draw(); });
    (S.mode === 'listen' ? listen : quiz)();
  }
  addEventListener('pagehide', stopSpeech);
  draw();
}
