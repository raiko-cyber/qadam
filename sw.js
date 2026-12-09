// Офлайн: сеть в приоритете, при отсутствии сети — кэш. Всё, что было загружено один раз (включая модель), работает без интернета.
// Видео-образцы кэшируются заранее целиком: браузер просит их кусками (Range → 206), а кусок в кэш не положить.
const CACHE = 'qadam-v10';
const PRE = ['media/index.json', 'media/brush.mp4', 'media/clap.mp4', 'media/smile.mp4', 'media/wash.mp4', 'media/wave.mp4'];
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then((c) => Promise.all(PRE.map((u) => c.add(u).catch(() => {}))))); });
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
/** Отдать кусок видео из полного ответа в кэше. */
async function ranged(req, full) {
  const buf = await full.arrayBuffer(), m = /bytes=(\d*)-(\d*)/.exec(req.headers.get('range') || '');
  const start = m && m[1] ? +m[1] : 0, end = m && m[2] ? Math.min(+m[2], buf.byteLength - 1) : buf.byteLength - 1;
  return new Response(buf.slice(start, end + 1), { status: 206, headers: { 'Content-Type': full.headers.get('Content-Type') || 'video/mp4',
    'Content-Range': `bytes ${start}-${end}/${buf.byteLength}`, 'Content-Length': String(end - start + 1), 'Accept-Ranges': 'bytes' } });
}
self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;   // синхронизацию не кэшируем
  if (req.headers.has('range')) {
    e.respondWith(caches.match(url.pathname.replace(/^\//, ''), { ignoreSearch: true }).then((hit) => hit || caches.match(req, { ignoreSearch: true }))
      .then((hit) => hit && hit.status === 200 ? ranged(req, hit) : fetch(req)));
    return;
  }
  e.respondWith(fetch(req).then((res) => {
    if (res.status === 200) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {}); }
    return res;
  }).catch(() => caches.match(req, { ignoreSearch: true })));
});