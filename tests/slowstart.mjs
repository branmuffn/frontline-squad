// Starting on a slow connection (2026-12-24). Run `sh scripts/site.sh` first, then node tests/slowstart.mjs [chromium|firefox].
// The site answers after 2.5 s here. A second visit starts from the copy on the device without that wait; a newer version
// found meanwhile starts by itself while nothing was touched, and asks first otherwise.
import { createRequire } from 'node:module'; import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const pw = createRequire(import.meta.url)('playwright'), which = process.argv[2] || 'chromium', ROOT = path.resolve('site'), bad = [];
const check = (n, ok, info = '') => { console.log((ok ? 'ok   ' : 'FAIL ') + which + ': ' + n, ok ? '' : JSON.stringify(info)); if (!ok) bad.push(n); };
const types = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
let wait = 0, ver = 'one'; const page = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const srv = http.createServer((q, r) => { const f = new URL(q.url, 'http://x').pathname, home = f === '/', fp = path.join(ROOT, home ? 'index.html' : f), v = ver;
  setTimeout(() => { if (!fs.existsSync(fp)) { r.writeHead(404); r.end(); return; }
    const tag = home ? `"${v}"` : '"file"'; if (q.headers['if-none-match'] === tag) { r.writeHead(304, { etag: tag, 'cache-control': 'public, max-age=0, must-revalidate' }); r.end(); return; }
    r.writeHead(200, { 'content-type': types[path.extname(fp)] || 'application/octet-stream', etag: tag, 'cache-control': 'public, max-age=0, must-revalidate' }); r.end(q.method === 'HEAD' ? '' : home ? page.replace('<title>', `<meta name="v" content="${v}"><title>`) : fs.readFileSync(fp)); }, f === '/sw.js' ? 0 : wait); });
await new Promise((go) => srv.listen(0, '127.0.0.1', go));
const U = `http://127.0.0.1:${srv.address().port}/?sw=1`, b = await pw[which].launch(), ctx = await b.newContext({ viewport: { width: 844, height: 390 } });
const p = await ctx.newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.setDefaultTimeout(20000);
// every start notes its version and how long the page itself took to come (this Mac may be slow: the game's own start isn't measured)
await ctx.addInitScript(() => addEventListener('DOMContentLoaded', () => { const m = document.querySelector('meta[name=v]'), l = JSON.parse(sessionStorage.getItem('starts') || '[]'); l.push([m && m.content, Math.round(performance.getEntriesByType('navigation')[0].responseEnd)]); sessionStorage.setItem('starts', JSON.stringify(l)); }));
const starts = () => p.evaluate(() => JSON.parse(sessionStorage.getItem('starts') || '[]')).catch(() => []), menu = () => p.waitForSelector('#menu:not(.hidden)');
const fresh = () => p.evaluate(() => sessionStorage.clear()), visit = async () => { await p.goto(U, { waitUntil: 'commit' }); await menu(); };
const upTo = async (n, ms) => { for (const t = Date.now(); Date.now() - t < ms && (await starts()).length < n;) await p.waitForTimeout(100); return starts(); };
const toast = () => p.locator('#toast:not(.hidden)').isVisible().catch(() => false);
try {
  await visit(); await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForFunction(async () => !!(await caches.match('/')), null, { polling: 100 }); await visit(); await fresh();
  wait = 2500; await visit(); let s = await starts(); check('the page comes from the device, not after the slow answer', s.length === 1 && s[0][1] < 2000, s); console.log('     the page came after', s[0] && s[0][1], 'ms from a site that answers after 2500 ms');
  await p.waitForTimeout(3000); s = await starts(); check('nothing newer: no question, no restart', s.length === 1 && !(await toast()), s);
  await fresh(); ver = 'two'; await visit(); s = await upTo(2, 15000); check('a newer version: the kept one starts first, then the newer one by itself (nothing touched)', s.map((x) => x[0]).join() === 'one,two', s);
  await menu(); await p.waitForTimeout(3000); check('and that is it: no second restart', (await starts()).length === 2, await starts());
  await fresh(); ver = 'three'; wait = 9000; await p.goto(U, { waitUntil: 'commit' }); await menu(); await p.locator('#openSettings').click(); await p.waitForTimeout(8000);
  s = await starts(); check('something touched: no restart and no question on another page', s.map((x) => x[0]).join() === 'two' && !(await toast()), s);
  await p.locator('#settingsDone').click(); await p.waitForSelector('#toast:not(.hidden)'); check('back in the main menu it asks', /newer version/.test(await p.locator('#toast').innerText()));
  await p.locator('#toast button').first().click(); s = await upTo(2, 15000); check('Start it: the newer version', s.map((x) => x[0]).join() === 'two,three', s);
} catch (e) { check('ran to the end', false, String(e).slice(0, 300)); }
check('no page errors', !errs.length, errs.slice(0, 3));
await b.close(); srv.closeAllConnections(); srv.close(); console.log(bad.length ? 'FAILED: ' + bad.join('; ') : 'ALL OK slowstart ' + which); process.exit(bad.length ? 1 : 0);
