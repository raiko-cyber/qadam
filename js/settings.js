// Настройки оформления: звук, анимация, тема. Спокойная основа + возможность настроить под ребёнка.
import { get, set } from './store.js';

export function settings() {
  const s = get('settings') || {}, p = get('profile');
  return {
    sound: s.sound || (p?.quiet ? 'low' : 'normal'),   // off | low | normal
    motion: s.motion || 'calm',                         // calm | off
    look: s.look || 'calm',                             // calm | bright
    skeleton: s.skeleton || 'on',                       // on | off — линии тела поверх видео
    posture: s.posture || 'stand',                      // stand | sit — ребёнок занимается стоя или сидя за столом
    text: s.text || 'normal',                           // normal | large | xl — размер текста
  };
}
export function setSetting(key, value) { set('settings', { ...(get('settings') || {}), [key]: value }); }
export function applySettings() {
  const s = settings(), b = document.body;
  b.dataset.sound = s.sound; b.dataset.motion = s.motion; b.dataset.look = s.look; b.dataset.skeleton = s.skeleton;
  document.documentElement.dataset.text = s.text;
}