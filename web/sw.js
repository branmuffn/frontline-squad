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
  const page = e.request.mode === 'navigate' || u.pathname === '/' || u.pathname === '/index.html';
  if (!page && !FILES.includes(u.pathname)) return;
  const key = page ? '/' : u.pathname;
  e.respondWith((async () => {
    try {
      const r = await soon((page && e.preloadResponse && (await e.preloadResponse)) || fetch(e.request), page ? 5000 : 8000);
      if (r && r.ok) { const c = r.clone(); caches.open(CACHE).then((x) => x.put(key, c)); return r; }
      if (r && !page) return r;
    } catch (_) { /* no connection or too slow: the kept copy */ }
    return (await caches.match(key)) || new Response('Frontline Squad is offline and no copy was kept on this device yet.', { status: 503, headers: { 'content-type': 'text/plain; charset=utf-8' } });
  })());
});
