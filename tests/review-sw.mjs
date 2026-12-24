// Deep review 2026-12 (DR-E1, E11, E12): the offline copy (web/sw.js) in plain node, with fake caches, a fake site and a
// 20x faster clock: `node tests/review-sw.mjs [path to a sw.js]`. No browser needed.
import fs from 'node:fs'; import vm from 'node:vm';
const file = process.argv[2] || new URL('../web/sw.js', import.meta.url), src = fs.readFileSync(file, 'utf8'), K = 20;
const real = (ms) => new Promise((r) => setTimeout(r, ms)), bad = [];
const check = (id, ok, info = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + id + (ok ? '' : '  ' + JSON.stringify(info))); if (!ok) bad.push(id); };
process.on('unhandledRejection', (e) => check('no unhandled errors', false, e && e.message));
const path = (k) => new URL(typeof k === 'string' ? k : k.url, 'https://game/').pathname;

// One device: the kept copies and the site. site: { html, delay (ms), hang, off, status, full }
function device(site) {
  const stores = new Map(), asked = [], told = []; // told: pages that heard about a newer version
  const cacheOf = (n) => { if (!stores.has(n)) stores.set(n, new Map()); const s = stores.get(n);
    return { put: async (k, r) => { const t = await r.text(); if (site.full) throw new Error('QuotaExceededError'); s.set(path(k), t); },
      addAll: async (l) => { const got = []; for (const f of l) { const r = await net('https://game' + f); if (!r.ok) throw new TypeError('bad answer'); got.push([path(f), await r.text()]); } for (const [k, t] of got) s.set(k, t); } }; };
  const net = async (q) => { const u = path(q), { html, delay, hang, off, status } = site; asked.push(u);
    if (off) throw new TypeError('no connection'); if (hang) return new Promise(() => {}); if (delay) await real(delay / K);
    if (status) return new Response('site error', { status });
    if (u === '/' || u === '/index.html') return new Response(html, { headers: { etag: 'tag-' + html } }); if (/\.(png|jpg|webmanifest)$/.test(u)) return new Response('FILE ' + u); return new Response('404', { status: 404 }); };
  const caches = { open: async (n) => cacheOf(n), keys: async () => [...stores.keys()], delete: async (n) => stores.delete(n),
    match: async (k) => { for (const s of stores.values()) if (s.has(path(k))) return new Response(s.get(path(k)), { headers: { etag: 'tag-' + s.get(path(k)) } }); } };
  // starts a worker script; preload: 'on' | 'none' (browser without navigation preload)
  async function worker(code, preload = 'on') {
    const H = {}; let on = false, claimed = 0, skipped = 0;
    const self = { addEventListener: (t, f) => { H[t] = f; }, skipWaiting: async () => { skipped++; }, clients: { claim: async () => { claimed++; }, get: async (id) => ({ postMessage: (m) => told.push(id + ' ' + m) }) },
      registration: preload === 'none' ? {} : { navigationPreload: { enable: async () => { on = true; } } } };
    vm.runInContext(code, vm.createContext({ self, location: { origin: 'https://game' }, URL, Response, Promise, Error, fetch: net, setTimeout: (f, ms) => setTimeout(f, ms / K), caches }));
    for (const t of ['install', 'activate']) { let w; H[t]({ waitUntil: (p) => { w = p; } }); await w; }
    // one request; { got, sec, wait } = what the page gets, after how many seconds; got null = nothing within a minute
    async function go(u, { mode = 'navigate', method = 'GET', reject = false } = {}) {
      const url = /^https:/.test(u) ? u : 'https://game' + u, request = { url, method, mode }, t0 = Date.now(), later = []; let ans, sync = true;
      const preloadResponse = preload === 'none' ? undefined : on && mode === 'navigate' && method === 'GET' ? (reject ? Promise.reject(new TypeError('preload failed')) : net(url)) : Promise.resolve(undefined);
      if (preloadResponse) preloadResponse.catch(() => {});
      H.fetch({ request, preloadResponse, resultingClientId: 'page', respondWith: (p) => { if (!sync) throw new Error('respondWith called too late'); ans = p; }, waitUntil: (p) => { if (!sync) throw new Error('waitUntil called too late'); later.push(p); } }); sync = false;
      if (!ans) return { got: 'left alone', sec: 0 };
      const got = await Promise.race([Promise.resolve(ans).then((x) => x.text()), real(60000 / K).then(() => null)]), sec = Math.round((Date.now() - t0) * K / 1000);
      return { got, sec, done: Promise.race([Promise.all(later), real(2000)]) };
    }
    return { go, get claimed() { return claimed; }, get skipped() { return skipped; } };
  }
  const kept = (k = '/') => { for (const s of stores.values()) if (s.has(k)) return s.get(k); };
  return { worker, kept, asked, told, stores, caches };
}
for (const preload of ['on', 'none']) {
  const P = preload === 'on' ? '' : ' (browser without preload)';
  { const s = { html: 'v1' }, d = device(s), w = await d.worker(src, preload);
    check('first visit keeps the game and the icons' + P, d.kept() === 'v1' && d.kept('/icon-192.png') === 'FILE /icon-192.png', [...d.stores]);
    s.html = 'v2'; const a = await w.go('/'); await a.done; check('good network: the new version starts at once and is kept' + P, a.got === 'v2' && a.sec < 3 && d.kept() === 'v2', [a, d.kept()]);
    s.off = true; const b = await w.go('/'); check('offline: the kept copy starts at once' + P, b.got === 'v2' && b.sec < 3, b);
    s.off = false; s.hang = true; const c = await w.go('/'); check('connected but nothing answers: the kept copy starts within a second (was 5 s)' + P, c.got === 'v2' && c.sec <= 1, c);
    check('no word about a newer version when there is none' + P, !d.told.length, d.told); }
  { const s = { html: 'v1' }, d = device(s), w = await d.worker(src, preload); s.html = 'v2'; s.delay = 9000;
    const a = await w.go('/'); await a.done; const b = await w.go('/'); await b.done;
    check('DR-E11 slow site (9 s): the old copy starts, and the next start has the new version' + P, a.got === 'v1' && a.sec <= 1 && b.got === 'v2', [a, b, d.kept()]);
    await real(20); check('the page that started from the old copy hears of the new one, once' + P, d.told.join() === 'page fl-new', d.told); }
  { const s = { html: 'v1' }, d = device(s), w = await d.worker(src, preload); s.status = 500;
    const a = await w.go('/'); await a.done; check('site error: the kept copy starts and stays kept' + P, a.got === 'v1' && d.kept() === 'v1', [a, d.kept()]); }
  { const s = { html: 'v1' }, d = device(s), w = await d.worker(src, preload);
    for (const u of ['/og.jpg', '/icon-512.png', '/sw.js']) { const a = await w.go(u); await a.done; } s.off = true;
    const a = await w.go('/'); check('DR-E12 a picture opened in a tab never replaces the game' + P, a.got === 'v1', a);
check('the link picture is not kept (95 KB nobody sees in the game)' + P, !d.kept('/og.jpg')); }
  { const s = { html: 'v1' }, d = device(s), w = await d.worker(src, preload); d.stores.clear(); s.delay = 7000;
    const a = await w.go('/'); check('storage was cleared, slow site: waits for the game instead of an error page' + P, a.got === 'v1', a);
    await a.done; d.stores.clear(); s.off = true; const b = await w.go('/'); check('storage was cleared, offline: says so' + P, /offline and no copy/.test(b.got), b); }
  { const s = { html: 'v1' }, d = device(s), w = await d.worker(src, preload); s.html = 'v2'; s.full = true;
    const a = await w.go('/'); await a.done; check('storage full: the new version still starts' + P, a.got === 'v2' && d.kept() === 'v1', a); }
}
{ const s = { html: 'v1' }, d = device(s), w = await d.worker(src); const a = await w.go('/', { reject: true }); check('preload refused by the browser: the kept copy starts', a.got === 'v1' && a.sec < 9, a); }
{ const s = { html: 'v1' }, d = device(s), w = await d.worker(src), n = d.asked.length, out = [];
  for (const [u, o] of [['/api/turn', { mode: 'cors' }], ['/api/turn', {}], ['/api/turn', { method: 'POST', mode: 'cors' }], ['/manifest.webmanifest', { method: 'HEAD', mode: 'cors' }], ['https://0.peerjs.com/peerjs', { mode: 'cors' }], ['/favicon.ico', { mode: 'no-cors' }]]) out.push((await w.go(u, o)).got);
  check('relay login, room broker, HEAD probe and other requests are left alone', out.every((x) => x === 'left alone') && d.asked.length - n <= 1, out); }
{ // players who already have the first worker (2026-12-20): same cache name, the new worker takes over without a gap
  const old = fs.readFileSync(file, 'utf8').match(/CACHE = '([^']+)'/)[1];
  const s = { html: 'v1' }, d = device(s); (await d.caches.open('fl-off-v1')).put('/', new Response('FILE /og.jpg')); await real(5); // the E12 damage
  s.html = 'v2'; const w = await d.worker(src);
  check('move from the current worker: takes over, heals a wrong copy, one cache left', w.skipped === 1 && w.claimed === 1 && d.kept() === 'v2' && [...d.stores.keys()].join() === old, [w.skipped, w.claimed, d.kept(), [...d.stores.keys()]]);
  const d2 = device(s); (await d2.caches.open('fl-off-v1')).put('/', new Response('v1')); await real(5); s.off = true;
  const e = await d2.worker(src).then(() => 'installed', () => 'failed'); check('signal lost while the new worker installs: the kept copy stays', e === 'failed' && d2.kept() === 'v1', [e, d2.kept()]); }
console.log(bad.length ? 'FAILED: ' + bad.join('; ') : 'ALL OK review-sw'); process.exitCode = bad.length ? 1 : 0;
setTimeout(() => process.exit(), 50);
