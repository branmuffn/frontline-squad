// Offline copy of the game (Brian, 2026-12-20; src/ui/offline.js registers it on the hosted site).
// The game is one file, so the page itself is the whole game. Each start asks the site first (on a good connection a new
// version shows up at once); if nothing answers within a tenth of a second, the copy kept on the device starts instead (from far
// away or on a weak signal every start waited for "nothing new"; until 2026-12-28 half a second, which he felt each time). The answer still counts when it comes: a newer
// version is kept, and the page is told ('fl-new', src/ui/offline.js). Multiplayer, the relay key (/api/...) and anything
// on other sites are never touched here.
const CACHE = 'fl-off-v1';
const FILES = ['/', '/manifest.webmanifest', '/icon-192.png', '/icon-512.png'];
const QUICK = 100;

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
  const saved = home || own ? live.then((r) => { if (!r.ok) return null; const c = r.clone(); return caches.open(CACHE).then((x) => x.put(key, c)).then(() => r.headers.get('etag')); }).catch(() => null) : null;
  if (saved) e.waitUntil(saved);
  const tell = async (old) => { // the page that started from the kept copy hears that a newer one is here now
    const now = await saved, c = old && now && now !== old && e.resultingClientId ? await self.clients.get(e.resultingClientId) : null;
    if (c) c.postMessage('fl-new');
  };
  let late; if (home) e.waitUntil(new Promise((r) => { late = r; }).then((old) => tell(old)).catch(() => {}));
  e.respondWith((async () => {
    const kept = await caches.match(key).catch(() => null);
    const r = await soon(live, kept ? QUICK : page ? 5000 : 8000).catch(() => null); // no connection or too slow: the kept copy
    const good = (x) => x && (x.ok || !page), useKept = !good(r) && kept;
    if (late) late(useKept ? kept.headers.get('etag') : null);
    if (good(r)) return r;
    if (kept) return kept;
    const last = await live.catch(() => null); // nothing kept (storage was cleared): waiting is all that's left
    return good(last) ? last : new Response('Frontline Squad is offline and no copy was kept on this device yet.', { status: 503, headers: { 'content-type': 'text/plain; charset=utf-8' } });
  })());
});
