import { settings } from './settings.js';
// Озвучка через Web Speech API. Нет казахского голоса → русский голос + казахский текст на экране.
let voices = [];
const load = () => { voices = speechSynthesis?.getVoices?.() || []; };
if ('speechSynthesis' in self) { load(); speechSynthesis.onvoiceschanged = load; }

export function voiceFor(lang) {
  const pref = lang === 'kk' ? ['kk'] : ['ru'];
  return voices.find((v) => pref.some((p) => v.lang?.toLowerCase().startsWith(p))) || null;
}
export const hasKazakhVoice = () => !!voiceFor('kk') || Object.keys(KK).length > 0;

// Казахские фразы озвучены заранее голосом ISSAI (media/kk/*.mp3): на большинстве устройств нет казахского голоса,
// и раньше казахский текст читал русский голос. Теперь он звучит по-казахски на любом устройстве и без интернета.
let KK = {};
fetch(new URL('../media/kk/index.json', import.meta.url)).then((r) => r.ok ? r.json() : {}).then((j) => { KK = j || {}; }).catch(() => {});
let audio = null;
function playKk(text, { quiet = false, slow = false } = {}) {
  const h = KK[String(text || '').trim()];
  if (!h) return null;
  const level = settings().sound;
  stopSpeech();
  audio = new Audio(new URL('../media/kk/' + h + '.mp3', import.meta.url).href);
  audio.volume = (level === 'low' ? 0.5 : 1) * (quiet ? 0.8 : 1);
  audio.playbackRate = slow ? 0.8 : 1;
  const a = audio;
  return new Promise((res) => {
    let fin = false; const done = (ok) => { if (!fin) { fin = true; res(ok); } };
    a.onended = () => done(true); a.onerror = () => done(false);
    a.play().catch((e) => done(e?.name === 'NotAllowedError'));   // без нажатия звук не играет — это не ошибка файла
    setTimeout(() => done(true), 9000);
  });
}

/** map = {ru, kk}. Возвращает Promise, который завершается по окончании речи. */
export async function speak(map, lang, { quiet = false, slow = false } = {}) {
  const level = settings().sound;
  if (level === 'off' || document.hidden) return;        // свёрнутая или фоновая вкладка молчит
  if (lang === 'kk') { const p = playKk(map.kk, { quiet, slow }); if (p && await p) return; }   // записанный казахский голос; если файл не сыграл — синтез
  if (!('speechSynthesis' in self)) return Promise.resolve();
  let l = lang, text = map[lang];
  if (lang === 'kk' && !voiceFor('kk')) { l = 'ru'; text = map.ru; }
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  const v = voiceFor(l);
  if (v) u.voice = v;
  u.lang = l === 'kk' ? 'kk-KZ' : 'ru-RU';
  u.rate = slow ? 0.7 : quiet ? 0.8 : 0.92;
  u.pitch = 1.05;
  u.volume = (level === 'low' ? 0.5 : 1) * (quiet ? 0.8 : 1);
  return new Promise((res) => {
    u.onend = u.onerror = () => res();
    speechSynthesis.speak(u);
    setTimeout(res, 8000);
  });
}
export const stopSpeech = () => { try { speechSynthesis.cancel(); } catch {} try { audio?.pause(); } catch {} };
// ушли с вкладки (например, в «Воздушные струны») — сразу замолкаем
document.addEventListener('visibilitychange', () => { if (document.hidden) stopSpeech(); });
addEventListener('pagehide', () => stopSpeech());

let ctx;
/** Мягкий короткий звук успеха. В тихом режиме — не звучит. */
export function chime(quiet) {
  if (quiet || settings().sound === 'off') return;
  try {
    ctx = ctx || new AudioContext();
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0, now + i * 0.12);
      g.gain.linearRampToValueAtTime(0.08, now + i * 0.12 + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.12 + 0.5);
      o.connect(g).connect(ctx.destination);
      o.start(now + i * 0.12); o.stop(now + i * 0.12 + 0.55);
    });
  } catch {}
}
/** Короткая мягкая мелодия-награда (для тех, кто любит музыку). В тихом режиме — тише. */
export function melody(quiet) {
  if (settings().sound === 'off') return;
  try {
    ctx = ctx || new AudioContext();
    const now = ctx.currentTime, vol = (quiet || settings().sound === 'low') ? 0.03 : 0.07;
    [523.25, 587.33, 659.25, 783.99, 659.25, 783.99, 1046.5].forEach((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain(), at = now + i * 0.22;
      o.type = 'triangle'; o.frequency.value = f;
      g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol, at + 0.04); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.5);
      o.connect(g).connect(ctx.destination); o.start(at); o.stop(at + 0.55);
    });
  } catch {}
}
/** Сигнал для родителя (два мягких тона). */
export function alertTone() {
  try {
    ctx = ctx || new AudioContext();
    const now = ctx.currentTime;
    [660, 880].forEach((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, now + i * 0.25);
      g.gain.linearRampToValueAtTime(0.15, now + i * 0.25 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.25 + 0.3);
      o.connect(g).connect(ctx.destination);
      o.start(now + i * 0.25); o.stop(now + i * 0.25 + 0.32);
    });
  } catch {}
}
