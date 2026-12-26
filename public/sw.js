// Страница всегда берётся из сети, поэтому новая версия видна сразу. Без сети работает сохранённая копия: игра с ботами.
const V = '%V%', C = 'lunka-' + V;
const CORE = ['/', '/style.css?' + V, '/app.js?' + V, '/manifest.webmanifest', '/icon-192.png', '/logo@2x.webp', '/ico.webp?' + V, '/ico-l.webp?' + V, ...['red-w', 'yel-w', 'blue-w', 'cream-w', 'wood-w', 'red', 'yel', 'blue', 'green', 'cream', 'navy', 'wood', 'navy-s', 'blue-s', 'yel-s', 'teal-s', 'frame'].map(k => '/ui/' + k + '.webp?' + V), ...['frost', 'snow', 'fog0', 'fog1', 'sand', 'bubble', 'hit', 'ink0', 'ink1', 'tomato', 'ice'].map(k => '/fx/' + k + '.webp'), '/bg/home-p.webp', '/bg/home-l.webp', ...['laugh', 'cool', 'cry', 'angry', 'clown', 'clap', 'shock', 'peace', 'lol', 'hearts', 'fire', 'think', 'wow', 'dua', 'hurry', 'deal', 'like', 'rage', 'boom', 'sleep'].map(k => '/emo/' + k + '.webp?2'), ...['latin', 'cyrillic'].flatMap(s => ['/fonts/dela-' + s + '.woff2', ...[500, 700, 900].map(w => `/fonts/rubik-${s}-${w}.woff2`)])];
// По одному файлу с паузами: копия для игры без сети не отнимает связь и процессор у самой игры
self.addEventListener('install', e => { e.waitUntil(caches.open(C).then(c => CORE.reduce((p, u) => p.then(() => c.add(new Request(u, u.includes('?' + V) ? {} : { cache: 'reload' }))).then(() => new Promise(r => setTimeout(r, 40))), Promise.resolve())).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('lunka-') && x !== C).map(x => caches.delete(x)))).then(() => self.clients.claim())); });
const saved = k => caches.open(C).then(c => c.match(k));
const net = (r, ms) => new Promise((ok, no) => { const t = ms && setTimeout(() => no(new Error('slow')), ms); fetch(r).then(x => { clearTimeout(t); ok(x); }, x => { clearTimeout(t); no(x); }); });
async function page(r) { // «палочки есть, а интернета нет»: через 5 секунд показываем сохранённую
  const hit = await saved('/'); try { const x = await net(r, hit ? 5000 : 0); if (x.status < 500 || !hit) return x; } catch (x) { if (!hit) throw x; } return hit;
}
async function file(r, u) {
  if (u.search === '?' + V) { const hit = await saved(u.pathname + u.search); if (hit) return hit; } // имя с версией не меняется, сеть не нужна
  try { const x = await net(r); if (x.ok && x.status === 200 && (!u.search || u.search === '?' + V)) { const y = x.clone(); caches.open(C).then(c => c.put(u.pathname + u.search, y)).catch(() => { }); } return x; }
  catch (x) { const hit = await saved(u.pathname + u.search); if (hit) return hit; throw x; }
}
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url); if (r.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/') || u.pathname === '/sw.js' || r.headers.has('range')) return;
  e.respondWith(r.mode === 'navigate' ? page(r) : file(r, u));
});
