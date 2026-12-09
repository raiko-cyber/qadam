// Собирает все казахские фразы, которые Қадам может произнести, для озвучки заранее (голос ISSAI).
// node tools/kk-texts.mjs > tools/kk-texts.json
import fs from 'node:fs';
import { sayLetter, sayLetterWord, sayWhere } from '../js/abc-say.js';
const src = (f) => fs.readFileSync(new URL('../js/' + f, import.meta.url), 'utf8');
const T = new Set(); const add = (s) => { s = String(s || '').trim(); if (s && /[а-яәғқңөұүһі]/i.test(s)) T.add(s); };
const unq = (s) => s.slice(1, -1).replace(/\\'/g, "'");
const files = ['child.js', 'tasks.js', 'meet.js', 'abc.js', 'cards.js', 'safety.js'];
for (const f of files) {
  const s = src(f);
  for (const m of s.matchAll(/kk:\s*('(?:[^'\\]|\\.)*')/g)) add(unq(m[1]));                       // { ru: '…', kk: '…' }
  for (const m of s.matchAll(/L\(\s*'(?:[^'\\]|\\.)*'\s*,\s*('(?:[^'\\]|\\.)*')\s*\)/g)) add(unq(m[1]));   // L('ru', 'kk')
}
// задания: инструкция из 1 и 2 шагов (стоя и сидя), похвала
const tasks = src('tasks.js');
const say = [...tasks.matchAll(/say:\s*\{[^}]*kk:\s*'([^']*)'/g)].map((m) => m[1]);
const pre = [...tasks.matchAll(/PRE(?:_SIT)?\s*=\s*\{[^}]*kk:\s*'([^']*)'/g)].map((m) => m[1]);
say.forEach((x) => pre.forEach((p) => add(p + ' ' + x)));
// игра «Шаги»: те же предложения, что строит meet.js
const SKY = { sun: 'күнді', moon: 'айды', star: 'жұлдызды', cloud: 'бұлтты' };
const cap = (w) => w.charAt(0).toUpperCase() + w.slice(1);
for (const seq of [['star'], ['moon', 'star'], ['cloud', 'sun', 'moon']])
  add(seq.length === 1 ? cap(SKY[seq[0]]) + ' бас.' : 'Алдымен ' + seq.map((x) => SKY[x]).join(', содан кейін ') + ' бас.');
// «Принеси предмет» голосом
for (const w of ['алма', 'доп', 'мысық', 'машина', 'кітап', 'стақан']) add(cap(w) + 'ты әкел.');
// әліппе: «Ә. Әтеш.», «Ә.», «Әріп қайда: Ә?»
const abc = src('abc.js');
const kkRows = abc.slice(abc.indexOf('export const KK'), abc.indexOf('export const RU'));
for (const m of kkRows.matchAll(/\['([^']+)', '([^']*)', '[^']*'(?:, '(\w+)')?\]/g)) {
  const [, ch, word, kind] = m;
  if (kind === 'sign') continue;
  add(sayLetterWord('kk', ch, word)); add(sayWhere('kk', ch));
  add(sayLetter('kk', ch));
}
process.stdout.write(JSON.stringify([...T], null, 1));
