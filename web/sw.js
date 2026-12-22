// Offline copy of the game (Brian, 2026-12-20; src/ui/offline.js registers it on the hosted site).
// The game is one file, so the page itself is the whole game. Each start asks the site first (a new version shows up at
// once, as before); if nothing answers within 5 s, the copy kept on the device starts instead. Multiplayer, the relay
// key (/api/...) and anything on other sites are never touched here.
const CACHE = 'fl-off-v1';
const FILES = ['/', '/manifest.webmanifest', '/icon-192.png', '/icon-512.png', '/og.jpg'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('fl-off-') && k !== CACHE) await caches.delete(k);
    if (self.registration.navigationPreload) await self.registration.navigationPreload.enable();
    await self.clients.claim();
  })());
});

function soon(p, ms) { return Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('slow')), ms))]); }

self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  const home = u.pathname === '/' || u.pathname === '/index.html', own = FILES.includes(u.pathname);
  const page = home || (!own && e.request.mode === 'navigate'); // any other address opened in a tab falls back to the game
  if (!page && !own) return;
  const key = page ? '/' : u.pathname;
  // DR-E1: the time limit below has to cover the browser's own early request (preloadResponse) too, so don't await it here
  const live = Promise.resolve(e.preloadResponse).then((r) => r || fetch(e.request));
  // DR-E11: an answer that comes after the limit is kept as well, so the next start has the new version. (First in line:
  // the copy is taken before the page reads the answer.) DR-E12: only the game itself is ever kept as the game.
  if (home || own) e.waitUntil(live.then((r) => { if (!r.ok) return; const c = r.clone(); return caches.open(CACHE).then((x) => x.put(key, c)); }).catch(() => {}));
  e.respondWith((async () => {
    const good = (r) => r && (r.ok || !page);
    const r = await soon(live, page ? 5000 : 8000).catch(() => null); // no connection or too slow: the kept copy
    if (good(r)) return r;
    const kept = await caches.match(key); if (kept) return kept;
    const late = await live.catch(() => null); // nothing kept (storage was cleared): waiting is all that's left
    return good(late) ? late : new Response('Frontline Squad is offline and no copy was kept on this device yet.', { status: 503, headers: { 'content-type': 'text/plain; charset=utf-8' } });
  })());
});
