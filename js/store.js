// Общее хранилище: localStorage + BroadcastChannel (две вкладки на одном устройстве).
const PREFIX = 'qadam.';
const listeners = new Set();
const bc = 'BroadcastChannel' in self ? new BroadcastChannel('qadam') : null;

export function get(key, fallback = null) {
  try {
    const v = localStorage.getItem(PREFIX + key);
    return v == null ? fallback : JSON.parse(v);
  } catch { return fallback; }
}
export function set(key, value, { remote = false, ts = Date.now() } = {}) {
  if (value === undefined || value === null) localStorage.removeItem(PREFIX + key);
  else localStorage.setItem(PREFIX + key, JSON.stringify(value));
  stamp(key, ts);
  bc?.postMessage({ key });
  emit(key);
  if (!remote) push(key, value ?? null, ts, true);
}

// ---------- синхронизация с другим устройством (телефон родителя) по коду комнаты ----------
// Передаются только статусы, уведомления и отчёт. Видео с камеры никогда не покидает устройство.
export const SYNC_KEYS = ['task', 'live', 'notes', 'log', 'profile', 'consent', 'settings', 'stars', 'camcheck', 'ack', 'lang', 'meet'];
const DEVICE = (() => { let d = localStorage.getItem(PREFIX + '_device'); if (!d) { d = Math.random().toString(36).slice(2, 10); localStorage.setItem(PREFIX + '_device', d); } return d; })();
const stamps = () => { try { return JSON.parse(localStorage.getItem(PREFIX + '_ts')) || {}; } catch { return {}; } };
function stamp(key, ts) { const s = stamps(); s[key] = ts; localStorage.setItem(PREFIX + '_ts', JSON.stringify(s)); }
export const room = () => localStorage.getItem(PREFIX + '_room') || '';
let es = null, syncState = 'off';
export const syncStatus = () => syncState;
function push(key, value, ts, fresh = false) {
  const r = room();
  if (!r || !SYNC_KEYS.includes(key)) return;
  // fresh = новое изменение. Сервер ставит своё время и возвращает его — дальше сравниваем по часам сервера.
  fetch('api/sync/' + r, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key, value, ts, from: DEVICE, fresh }), keepalive: true })
    .then((res) => res.ok ? res.json() : null)
    .then((d) => { if (d?.accepted && (stamps()[key] || 0) === ts) stamp(key, d.ts); })
    .catch(() => {});
}
function setSync(s) { if (s !== syncState) { syncState = s; emit('_sync'); } }
export function connectRoom() {
  es?.close(); es = null;
  const r = room();
  if (!r || !('EventSource' in self)) { setSync('off'); return; }
  setSync('connecting');
  es = new EventSource('api/sync/' + r + '/events');
  es.onopen = () => {
    setSync('on');
    // отправляем своё состояние: сервер оставит более новое по времени
    const s = stamps();
    for (const k of SYNC_KEYS) { const ts = s[k] || (get(k) != null ? 1 : 0); if (ts) push(k, get(k), ts); }
  };
  es.onerror = () => setSync('connecting');
  es.onmessage = (e) => {
    let m; try { m = JSON.parse(e.data); } catch { return; }
    if (!SYNC_KEYS.includes(m.key) || m.from === DEVICE) return;
    if ((stamps()[m.key] || 0) >= m.ts) return;          // у нас уже новее
    set(m.key, m.value, { remote: true, ts: m.ts });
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
