// Связь устройства ребёнка с классом учителя: результаты заданий уходят в журнал учителя.
// Передаётся только псевдоним ребёнка, задание и результат. Видео — никогда.
import { get, set, onChange } from './store.js';

const FINAL = ['done', 'done_help', 'help', 'stopped'];
export const classInfo = () => get('class');           // { code, nick }
export function setClass(code, nick) {
  code = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  nick = String(nick || '').trim().slice(0, 30);
  if (!code) { set('class', null); set('classTasks', null); set('classSent', null); return true; }
  if (!/^[A-Z2-9]{6}$/.test(code) || !nick) return false;
  set('class', { code, nick });
  set('classTasks', null);
  set('classSent', null);
  flush(); pullTasks();
  return true;
}
let busy = false;
export async function flush() {
  const c = classInfo(); if (!c || busy) return;
  busy = true;
  try {
    const sent = new Set(get('classSent', []) || []);
    const todo = (get('log', []) || []).filter((r) => FINAL.includes(r.result) && !sent.has(r.id + r.result) && r.classCode === c.code);      // только то, что сделано в этом классе (не дома и не в демо)
    for (const r of todo) {
      const ok = await fetch('api/class/' + c.code + '/result', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...r, nick: r.nick || c.nick }) }).then((x) => x.ok).catch(() => false);
      if (!ok) break;
      sent.add(r.id + r.result);
    }
    set('classSent', [...sent].slice(-500));
  } finally { busy = false; }
}
/** Задания, которые учитель назначил классу. */
export async function pullTasks() {
  const c = classInfo(); if (!c) return;
  try {
    const d = await fetch('api/class/' + c.code, { cache: 'no-store' }).then((r) => r.json());
    const tasks = d.meta?.tasks || [];
    if (JSON.stringify(tasks) !== JSON.stringify(get('classTasks'))) set('classTasks', tasks);
  } catch {}
}
export function startClassLink() {
  onChange((k) => { if (k === 'log') flush(); });
  flush(); pullTasks();
  setInterval(() => { flush(); pullTasks(); }, 30000);
}
