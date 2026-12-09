// Общее хранилище: localStorage + BroadcastChannel (две вкладки на одном устройстве).
import { MERGE_KEYS, mergeById } from './merge.js';
const PREFIX = 'qadam.';
const listeners = new Set();
const bc = 'BroadcastChannel' in self ? new BroadcastChannel('qadam') : null;

export function get(key, fallback = null) {
  try {
    const v = localStorage.getItem(PREFIX + key);
    return v == null ? fallback : JSON.parse(v);
  } catch { return fallback; }
}
// Когда значение появилось по часам ЭТОГО устройства — чтобы не сравнивать часы планшета и телефона.
const seenMap = () => { try { return JSON.parse(localStorage.getItem(PREFIX + '_seen')) || {}; } catch { return {}; } };
export const seenAt = (key) => seenMap()[key] || 0;
export function set(key, value, { remote = false, ts = Date.now(), at = Date.now() } = {}) {
  { const s = seenMap(); s[key] = at; localStorage.setItem(PREFIX + '_seen', JSON.stringify(s)); }
  if (value === undefined || value === null) localStorage.removeItem(PREFIX + key);
  else localStorage.setItem(PREFIX + key, JSON.stringify(value));
  stamp(key, ts);
  bc?.postMessage({ key });
  emit(key);
  if (!remote) push(key, value ?? null, ts, true);
}

// ---------- синхронизация с другим устройством (телефон родителя) по коду комнаты ----------
// Передаются только статусы, уведомления и отчёт. Видео с камеры никогда не покидает устройство.
// Язык не синхронизируется: у родителя и у ребёнка он может быть разным.
export const SYNC_KEYS = ['task', 'live', 'notes', 'log', 'profile', 'consent', 'settings', 'stars', 'camcheck', 'ack', 'meet', 'pin'];
const DEVICE = (() => { let d = localStorage.getItem(PREFIX + '_device'); if (!d) { d = Math.random().toString(36).slice(2, 10); localStorage.setItem(PREFIX + '_device', d); } return d; })();
const stamps = () => { try { return JSON.parse(localStorage.getItem(PREFIX + '_ts')) || {}; } catch { return {}; } };
function stamp(key, ts) { const s = stamps(); s[key] = ts; localStorage.setItem(PREFIX + '_ts', JSON.stringify(s)); }
export const room = () => localStorage.getItem(PREFIX + '_room') || '';
let es = null, syncState = 'off', joining = false, joinTimer = null, seen = new Set();
export const syncStatus = () => syncState;
/** Сколько изменений ждут отправки (офлайн-очередь). */
export const pendingCount = () => dirty().size;
// Ключи, которые не удалось отправить (не было сети): при переподключении отправим их, а не возьмём с сервера.
const dirty = () => { try { return new Set(JSON.parse(localStorage.getItem(PREFIX + '_dirty')) || []); } catch { return new Set(); } };
function markDirty(key, on) { const d = dirty(); if (on) d.add(key); else d.delete(key); localStorage.setItem(PREFIX + '_dirty', JSON.stringify([...d])); }
// Демо тоже синхронизируется (показ «планшет + телефон»), но при подключении к комнате сначала берутся данные комнаты,
// поэтому демо не затирает настоящий профиль семьи.
function push(key, value, ts, fresh = false) {
  const r = room();
  if (!r || !SYNC_KEYS.includes(key)) return;
  markDirty(key, true);
  // fresh = новое изменение. Сервер ставит своё время и возвращает его — дальше сравниваем по часам сервера.
  fetch('api/sync/' + r, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key, value, ts, from: DEVICE, fresh }), keepalive: true })
    .then((res) => { if (!res.ok) { if (res.status < 500) markDirty(key, false); return null; } return res.json(); })
    .then((d) => {
      if (!d) return;
      markDirty(key, false);
      if (!d.accepted || (stamps()[key] || 0) !== ts) return;
      if (d.value !== undefined) set(key, d.value, { remote: true, ts: d.ts });   // сервер объединил списки — берём общий
      else stamp(key, d.ts);
    })
    .catch(() => markDirty(key, true));
}
/** Офлайн-очередь: отправить всё, что не ушло (вызывается при возврате связи и раз в 15 с). */
export function flushDirty() {
  if (!room() || !navigator.onLine) return;
  if (!es || es.readyState === 2) connectRoom();          // поток событий закрылся — переподключаемся (он сам отправит очередь)
  else for (const k of dirty()) push(k, get(k), Date.now(), true);
}
setInterval(() => { if (dirty().size && !joining) flushDirty(); }, 15000);
function setSync(s) { if (s !== syncState) { syncState = s; emit('_sync'); } }
export function connectRoom() {
  es?.close(); es = null;
  const r = room();
  if (!r || !('EventSource' in self)) { setSync('off'); return; }
  setSync('connecting');
  es = new EventSource('api/sync/' + r + '/events');
  // При подключении сначала берём то, что уже есть в комнате (например, настоящий профиль с телефона родителя),
  // и только потом отправляем своё: то, чего в комнате нет, неотправленные изменения и объединённые списки.
  es.onopen = () => {
    setSync('on');
    joining = true; seen = new Set();
    clearTimeout(joinTimer);
    joinTimer = setTimeout(() => {
      joining = false;
      const s = stamps(), d = dirty();
      for (const k of SYNC_KEYS) {
        const has = get(k) != null;
        if (d.has(k)) push(k, get(k), Date.now(), true);
        else if (has && (MERGE_KEYS.includes(k) || !seen.has(k))) push(k, get(k), s[k] || 1);
      }
    }, 1200);
  };
  es.onerror = () => setSync('connecting');
  es.onmessage = (e) => {
    let m; try { m = JSON.parse(e.data); } catch { return; }
    const at = Date.now() - Math.max(0, (Number(m.now) || m.ts) - m.ts);    // давность по часам сервера
    if (!SYNC_KEYS.includes(m.key) || m.from === DEVICE) return;
    if (joining) {
      seen.add(m.key);
      if (!dirty().has(m.key)) {
        const mine = get(m.key);
        set(m.key, MERGE_KEYS.includes(m.key) ? mergeById(m.key, mine, m.value) : m.value, { remote: true, ts: m.ts, at });
        return;
      }
    }
    if ((stamps()[m.key] || 0) >= m.ts) return;          // у нас уже новее
    set(m.key, m.value, { remote: true, ts: m.ts, at });
  };
}
const ALPH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function newRoom() {
  const a = crypto.getRandomValues(new Uint8Array(6));
  const code = [...a].map((x) => ALPH[x % ALPH.length]).join('');
  joinRoom(code);
  return code;
}
export function joinRoom(code) {
  code = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code && !/^[A-Z2-9]{6}$/.test(code)) return false;
  if (code) localStorage.setItem(PREFIX + '_room', code); else localStorage.removeItem(PREFIX + '_room');
  connectRoom();
  bc?.postMessage({ key: '_room' });
  emit('_sync');
  return true;
}
export function update(key, fn, fallback = null) {
  const v = fn(get(key, fallback));
  set(key, v);
  return v;
}
export function onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function emit(key) { listeners.forEach((f) => { try { f(key); } catch (e) { console.error(e); } }); }

if (bc) bc.onmessage = (e) => { if (e.data?.key === '_room') connectRoom(); emit(e.data?.key); };
else addEventListener('storage', (e) => { if (e.key?.startsWith(PREFIX)) emit(e.key.slice(PREFIX.length)); });

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

export function resetAll() {
  // «Удалить всё» стирает и копию на сервере синхронизации, а не только на этом устройстве
  if (room()) SYNC_KEYS.filter((k) => k !== 'lang').forEach((k) => push(k, null, Date.now(), true));
  Object.keys(localStorage).filter((k) => k.startsWith(PREFIX) && ![PREFIX + 'lang', PREFIX + '_device', PREFIX + '_room'].includes(k))
    .forEach((k) => localStorage.removeItem(k));
  bc?.postMessage({ key: '*' });
  emit('*');
}

/** Записи «в процессе», чьё задание уже не текущее (вкладку закрыли посреди задания), помечаем «прервано». */
export function sweepStale() {
  const tk = get('task');
  const live = tk && ['assigned', 'active', 'help'].includes(tk.status) ? tk.id : null;
  const log = get('log', []) || [];
  let changed = false;
  const next = log.map((r) => {
    if ((r.result === 'active') && r.id !== live) { changed = true; return { ...r, result: r.helpReason ? 'help' : 'stopped' }; }
    return r;
  });
  if (changed) set('log', next);
}