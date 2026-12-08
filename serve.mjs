// Сервер «Қадам»: раздаёт приложение и передаёт статусы между планшетом и телефоном родителя.
// node serve.mjs → http://localhost:4800 (камера работает на localhost или https)
// Видео с камеры через сервер НЕ идёт. Передаются только статусы задания, уведомления и отчёт
// (обезличенные), хранятся в памяти сервера и удаляются через 24 часа без активности.
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('.', import.meta.url));
const PORT = Number(process.env.PORT) || 4800;
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.wasm': 'application/wasm',
  '.task': 'application/octet-stream', '.mp4': 'video/mp4', '.mp3': 'audio/mpeg', '.webmanifest': 'application/manifest+json', '.md': 'text/plain; charset=utf-8' };

// ---------- комнаты синхронизации ----------
const SYNC_KEYS = new Set(['task', 'live', 'notes', 'log', 'profile', 'consent', 'settings', 'stars', 'camcheck', 'ack', 'lang']);
const ROOM_RE = /^[A-Z2-9]{6}$/;
const rooms = new Map();   // code → { data: Map(key → {value, ts, from}), clients: Set(res), seen }
const room = (code) => {
  let r = rooms.get(code);
  if (!r) { r = { data: new Map(), clients: new Set(), seen: Date.now() }; rooms.set(code, r); }
  r.seen = Date.now();
  return r;
};
setInterval(() => {                       // удаляем комнаты без активности 24 часа
  for (const [code, r] of rooms) if (!r.clients.size && Date.now() - r.seen > 24 * 3600e3) rooms.delete(code);
}, 3600e3).unref();
const send = (res, msg) => res.write('data: ' + JSON.stringify(msg) + '\n\n');

async function body(req, limit = 300000) {
  let size = 0; const chunks = [];
  for await (const c of req) { size += c.length; if (size > limit) throw new Error('too big'); chunks.push(c); }
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
}

async function api(req, res, parts) {
  const [, , code, sub] = parts;                       // /api/sync/CODE[/events]
  if (!ROOM_RE.test(code || '')) { res.writeHead(400).end('bad room'); return; }
  const r = room(code);
  if (req.method === 'GET' && sub === 'events') {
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
    const cur = r.data.get(msg.key);
    if (!cur || msg.ts >= cur.ts) {
      const v = { value: msg.value ?? null, ts: msg.ts, from: String(msg.from || '').slice(0, 20) };
      r.data.set(msg.key, v);
      for (const c of r.clients) send(c, { key: msg.key, ...v });
    }
    res.writeHead(204).end();
    return;
  }
  res.writeHead(405).end();
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const parts = url.pathname.split('/').filter(Boolean);
  if (parts[0] === 'api' && parts[1] === 'sync') return api(req, res, parts).catch(() => { try { res.writeHead(500).end(); } catch {} });
  if (url.pathname === '/healthz') { res.writeHead(200).end('ok'); return; }
  let p = decodeURIComponent(url.pathname);
  if (p.endsWith('/')) p += 'index.html';
  const file = normalize(join(ROOT, p));
  if (!file.startsWith(normalize(ROOT)) || /[\\/]\.(git|github)([\\/]|$)/.test(file)) { res.writeHead(403).end(); return; }
  try {
    if (!(await stat(file)).isFile()) throw 0;
    res.writeHead(200, { 'Content-Type': MIME[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(await readFile(file));
  } catch { res.writeHead(404).end('not found'); }
}).listen(PORT, () => console.log('Қадам: http://localhost:' + PORT + '  (родитель: /#parent, ребёнок: /#child)'));
