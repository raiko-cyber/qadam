// Слияние списков (отчёт и уведомления) по id: две копии не затирают друг друга.
// Используется и в браузере, и на сервере.
export const MERGE_KEYS = ['log', 'notes'];
function pick(key, a, b) {                 // a — пришедшая запись, b — уже сохранённая
  if (key === 'notes') return { ...b, ...a, read: !!(a.read || b.read), gone: !!(a.gone || b.gone) };   // «очищено» на одном устройстве — очищено везде
  const ta = Number(a.endedAt) || 0, tb = Number(b.endedAt) || 0;
  if (tb > ta) return b;
  if (ta > tb) return a;
  if (a.result === 'active' && b.result !== 'active') return b;
  return a;
}
export function mergeById(key, incoming, current) {
  if (!Array.isArray(incoming) || !Array.isArray(current)) return incoming;
  const map = new Map();
  for (const x of current) if (x && x.id != null) map.set(String(x.id), x);
  for (const x of incoming) if (x && x.id != null) { const k = String(x.id); map.set(k, map.has(k) ? pick(key, x, map.get(k)) : x); }
  const all = [...map.values()];
  if (key === 'notes') return all.sort((p, q) => (Number(q.ts) || 0) - (Number(p.ts) || 0)).slice(0, 50);
  return all.sort((p, q) => (Number(p.startedAt || p.assignedAt) || 0) - (Number(q.startedAt || q.assignedAt) || 0)).slice(-200);
}