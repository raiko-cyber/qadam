// Сервер «Қадам»: раздаёт приложение и передаёт статусы между планшетом и телефоном родителя.
// node serve.mjs → http://localhost:4800 (камера работает на localhost или https)
// Видео с камеры через сервер НЕ идёт. Передаются только статусы задания, уведомления и отчёт
// (обезличенные), хранятся в памяти сервера и удаляются через 24 часа без активности.
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createReadStream } from 'node:fs';
import { MERGE_KEYS, mergeById } from './js/merge.js';
const ROOT = fileURLToPath(new URL('.', import.meta.url));
const PORT = Number(process.env.PORT) || 4800;
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.wasm': 'application/wasm',
  '.task': 'application/octet-stream', '.mp4': 'video/mp4', '.mp3': 'audio/mpeg', '.webmanifest': 'application/manifest+json', '.md': 'text/plain; charset=utf-8' };

// ---------- комнаты синхронизации ----------
const SYNC_KEYS = new Set(['task', 'live', 'notes', 'log', 'profile', 'consent', 'settings', 'stars', 'camcheck', 'ack', 'meet', 'pin']);
// Ограничения, чтобы сервер нельзя было забить мусором
const MAX_ROOMS = 3000, MAX_CLIENTS = 8, MAX_CLASSES = 1000, MAX_RESULTS = 3000;
const hits = new Map();   // ip → {n, t}
function limited(req, perMin = 240) {
  const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
  const now = Date.now(), h = hits.get(ip);
  if (!h || now - h.t > 60000) { hits.set(ip, { n: 1, t: now }); return false; }
  return ++h.n > perMin;
}
setInterval(() => { const now = Date.now(); for (const [k, h] of hits) if (now - h.t > 60000) hits.delete(k); }, 60000).unref();
const ROOM_RE = /^[A-Z2-9]{6}$/;
const rooms = new Map();   // code → { data: Map(key → {value, ts, from}), clients: Set(res), seen }
const room = (code) => {
  let r = rooms.get(code);
  if (!r) { if (rooms.size >= MAX_ROOMS) return null; r = { data: new Map(), clients: new Set(), seen: Date.now() }; rooms.set(code, r); }
  r.seen = Date.now();
  return r;
};
setInterval(() => {                       // удаляем комнаты без активности 24 часа
  for (const [code, r] of rooms) if (!r.clients.size && Date.now() - r.seen > 24 * 3600e3) rooms.delete(code);
}, 3600e3).unref();
const send = (res, msg) => res.write('data: ' + JSON.stringify({ ...msg, now: Date.now() }) + '\n\n');   // now — чтобы считать «давность» без часов устройств

// Проверка значений: пропускаем только известные статусы и идентификаторы, чтобы чужие данные не сломали панели.
const ID = /^[a-zA-Z_]{1,20}$/, WORD = /^[a-zA-Z_:]{0,30}$/;
const PHASES = new Set(['idle', 'ready', 'loading', 'camerr', 'check', 'task', 'help', 'done', 'finish']);
const FMTS = new Set(['picture', 'audio', 'mixed', 'slow']);
const optId = (v) => v == null || (typeof v === 'string' && ID.test(v));
const optFmt = (v) => v == null || FMTS.has(v);
const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
function validValue(key, v) {
  if (v == null) return true;                                     // null = удалить
  switch (key) {
    case 'live': return isObj(v) && PHASES.has(v.phase) && optId(v.taskId) && optFmt(v.format) && (v.issue == null || (typeof v.issue === 'string' && ID.test(v.issue)));
    case 'task': return isObj(v) && ID.test(String(v.taskId)) && ID.test(String(v.status));
    case 'notes': return Array.isArray(v) && v.length <= 60 && v.every((n) => isObj(n) && ['help', 'camera', 'done', 'teacher', 'week'].includes(n.type) && WORD.test(String(n.reason ?? '')) && optId(n.taskId)
      && (n.taskIds == null || (Array.isArray(n.taskIds) && n.taskIds.length <= 20 && n.taskIds.every((x) => typeof x === 'string' && ID.test(x))))
      && ['self', 'help', 'notDone'].every((f) => n[f] == null || (Number.isInteger(n[f]) && n[f] >= 0 && n[f] < 10000)));
    case 'log': return Array.isArray(v) && v.length <= 250 && v.every((r) => isObj(r) && optId(r.taskId) && ID.test(String(r.result)) && optFmt(r.format)
      && (r.rests == null || (Number.isInteger(r.rests) && r.rests >= 0 && r.rests < 1000))
      && (r.formatsTried == null || (Array.isArray(r.formatsTried) && r.formatsTried.every((f) => FMTS.has(f)))));
    case 'stars': return Number.isInteger(v) && v >= 0 && v < 100000;
    case 'profile': return isObj(v) && optFmt(v.format) && (v.steps == null || [1, 2, 3].includes(v.steps)) && optId(v.interest) && JSON.stringify(v).length < 20000;
    default: return isObj(v) && JSON.stringify(v).length < 20000;
  }
}

async function body(req, limit = 120000) {
  let size = 0; const chunks = [];
  for await (const c of req) { size += c.length; if (size > limit) throw new Error('too big'); chunks.push(c); }
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
}

async function api(req, res, parts) {
  const [, , code, sub] = parts;                       // /api/sync/CODE[/events]
  if (!ROOM_RE.test(code || '')) { res.writeHead(400).end('bad room'); return; }
  if (req.method === 'POST' && limited(req)) { res.writeHead(429).end(); return; }
  const r = room(code);
  if (!r) { res.writeHead(503).end('busy'); return; }
  if (req.method === 'GET' && sub === 'events') {
    if (r.clients.size >= MAX_CLIENTS) { res.writeHead(429).end(); return; }
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    res.write('retry: 3000\n\n');
    for (const [key, v] of r.data) send(res, { key, ...v });          // снимок текущего состояния
    r.clients.add(res);
    const ping = setInterval(() => res.write(': ping\n\n'), 20000);
    req.on('close', () => { clearInterval(ping); r.clients.delete(res); });
    return;
  }
  if (req.method === 'POST' && !sub) {
    let msg;
    try { msg = await body(req); } catch { res.writeHead(413).end(); return; }
    if (!SYNC_KEYS.has(msg.key) || typeof msg.ts !== 'number') { res.writeHead(400).end('bad key'); return; }
    if (msg.key === 'pin' && msg.value != null && !/^[0-9a-f]{64}$/.test(msg.value)) { res.writeHead(400).end('bad pin'); return; }   // только хеш пин-кода
    if (!validValue(msg.key, msg.value)) { console.warn('rejected', msg.key, JSON.stringify(msg.value).slice(0, 300)); res.writeHead(400).end('bad value'); return; }
    // Время записи ставит сервер: часы телефона могут отставать или спешить.
    // Новое изменение (fresh) принимается всегда; при переподключении сравниваем время, но не позже «сейчас».
    const now = Date.now(), cur = r.data.get(msg.key);
    const ts = msg.fresh ? Math.max(now, (cur?.ts || 0) + 1) : Math.min(msg.ts, now);
    let accepted = false, merged;
    // Отчёт и уведомления объединяем по id: старая копия с другого устройства не стирает новые записи.
    if (MERGE_KEYS.includes(msg.key) && Array.isArray(msg.value) && Array.isArray(cur?.value)) {
      merged = mergeById(msg.key, msg.value, cur.value);
      const v = { value: merged, ts: Math.max(now, cur.ts + 1), from: 'server' };
      r.data.set(msg.key, v); accepted = true;
      for (const c of r.clients) send(c, { key: msg.key, ...v });
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ accepted, ts: v.ts, value: merged }));
      return;
    }
    if (!cur || msg.fresh || ts >= cur.ts) {
      const v = { value: msg.value ?? null, ts, from: String(msg.from || '').slice(0, 20) };
      r.data.set(msg.key, v); accepted = true;
      for (const c of r.clients) send(c, { key: msg.key, ...v });
    }
    res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ accepted, ts: accepted ? ts : cur.ts }));
    return;
  }
  res.writeHead(405).end();
}

// ---------- класс учителя: журнал результатов ----------
// Хранится в памяти сервера; копия — у учителя в браузере (восстанавливается при открытии панели).
const classes = new Map();   // code → { meta, results: Map(id → result), seen }
const klass = (code) => {
  let c = classes.get(code);
  if (!c) { if (classes.size >= MAX_CLASSES) return null; c = { meta: null, key: '', results: new Map(), seen: Date.now() }; classes.set(code, c); }
  c.seen = Date.now();
  return c;
};
setInterval(() => { for (const [k, c] of classes) if (Date.now() - c.seen > 30 * 24 * 3600e3) classes.delete(k); }, 3600e3).unref();
const RESULTS = new Set(['done', 'done_help', 'help', 'stopped']);
const cleanResult = (r) => ({
  id: String(r.id || '').slice(0, 40), nick: String(r.nick || '').trim().slice(0, 30), taskId: String(r.taskId || '').slice(0, 20),
  result: String(r.result), format: String(r.format || '').slice(0, 10), formatsTried: (Array.isArray(r.formatsTried) ? r.formatsTried : []).slice(0, 5).map((x) => String(x).slice(0, 10)),
  source: String(r.source || '').slice(0, 10), startedAt: Number(r.startedAt) || 0, endedAt: Number(r.endedAt) || Date.now(),
});
async function classApi(req, res, parts) {
  const [, , code, sub] = parts;                       // /api/class/CODE[/result|/meta|/restore]
  if (!ROOM_RE.test(code || '')) { res.writeHead(400).end('bad class'); return; }
  if (req.method === 'POST' && limited(req)) { res.writeHead(429).end(); return; }
  const c = klass(code);
  if (!c) { res.writeHead(503).end('busy'); return; }
  // Ключ учителя: журнал, отметки и список учеников видит и меняет только учитель. Ученикам — только задания.
  const keyOk = (k) => !!c.key && String(k || '') === c.key;
  if (req.method === 'GET' && !sub) {
    const full = keyOk(new URL(req.url, 'http://x').searchParams.get('key'));
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(full ? { meta: c.meta, results: [...c.results.values()] } : { meta: c.meta && { ts: c.meta.ts, tasks: c.meta.tasks }, results: [] }));
    return;
  }
  if (req.method !== 'POST') { res.writeHead(405).end(); return; }
  let b; try { b = await body(req, sub === 'restore' ? 1000000 : 20000); } catch { res.writeHead(413).end(); return; }
  const add = (r) => {
    if (!r || !RESULTS.has(r.result) || !r.id || !r.nick) return;
    const id = String(r.id).slice(0, 40), old = c.results.get(id);
    if (old && old.nick !== String(r.nick).trim().slice(0, 30)) return;          // чужую запись не перезаписываем
    if (!old && c.results.size >= MAX_RESULTS) return;
    c.results.set(id, cleanResult(r));
  };
  if (sub === 'result') add(b);
  else if (sub === 'meta' && b && typeof b === 'object') {
    if (!c.key && b.key) c.key = String(b.key).slice(0, 40);                      // первый, кто создал класс, — учитель
    if (!keyOk(b.key)) { res.writeHead(403).end(); return; }
    if (!c.meta || (Number(b.ts) || 0) >= (c.meta.ts || 0)) c.meta = {
      ts: Math.min(Number(b.ts) || Date.now(), Date.now()), name: String(b.name || '').slice(0, 60),
      students: (Array.isArray(b.students) ? b.students : []).slice(0, 60).map((s) => String(s).trim().slice(0, 30)).filter(Boolean),
      tasks: (Array.isArray(b.tasks) ? b.tasks : []).slice(0, 20).map((s) => String(s).slice(0, 20)),
      marks: Object.fromEntries(Object.entries(b.marks || {}).slice(0, 60).map(([k, v]) => [String(k).slice(0, 30), String(v).slice(0, 200)])),
    };
  } else if (sub === 'restore' && Array.isArray(b.results)) { if (!keyOk(b.key)) { res.writeHead(403).end(); return; } b.results.slice(0, MAX_RESULTS).forEach(add); }
  else { res.writeHead(400).end(); return; }
  res.writeHead(204).end();
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const parts = url.pathname.split('/').filter(Boolean);
  if (parts[0] === 'api' && parts[1] === 'class') return classApi(req, res, parts).catch(() => { try { res.writeHead(500).end(); } catch {} });
  if (parts[0] === 'api' && parts[1] === 'sync') return api(req, res, parts).catch(() => { try { res.writeHead(500).end(); } catch {} });
  if (url.pathname === '/healthz') { res.writeHead(200).end('ok'); return; }
  let p = decodeURIComponent(url.pathname);
  if (p.endsWith('/')) p += 'index.html';
  const file = normalize(join(ROOT, p));
  if (!file.startsWith(normalize(ROOT)) || /[\\/]\.(git|github)([\\/]|$)/.test(file)) { res.writeHead(403).end(); return; }
  try {
    const st = await stat(file);
    if (!st.isFile()) throw 0;
    const type = MIME[extname(file)] || 'application/octet-stream';
    // Range нужен Safari на iPhone/iPad, иначе он не играет видео и звук
    const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    if (m && (m[1] || m[2])) {
      let start = m[1] ? Number(m[1]) : Math.max(0, st.size - Number(m[2])), end = m[1] && m[2] ? Math.min(Number(m[2]), st.size - 1) : st.size - 1;
      if (start > end || start >= st.size) { res.writeHead(416, { 'Content-Range': 'bytes */' + st.size }).end(); return; }
      res.writeHead(206, { 'Content-Type': type, 'Content-Range': `bytes ${start}-${end}/${st.size}`, 'Content-Length': end - start + 1, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache' });
      createReadStream(file, { start, end }).pipe(res);
      return;
    }
    res.writeHead(200, { 'Content-Type': type, 'Content-Length': st.size, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache' });
    res.end(await readFile(file));
  } catch { res.writeHead(404).end('not found'); }
}).listen(PORT, () => console.log('Қадам: http://localhost:' + PORT + '  (родитель: /#parent, ребёнок: /#child)'));