// Offline play (Brian, 2026-12-20): run `sh scripts/site.sh` first, then `node tests/offline.mjs [chromium|firefox]`.
// Serves site/ on 127.0.0.1:8770 with a switch that cuts the connection, like a phone in airplane mode.
import { createRequire } from 'node:module';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const require = createRequire(import.meta.url);
const pw = require('playwright');
const which = process.argv[2] || 'chromium', ROOT = path.resolve('site'), out = null;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.jpg': 'image/jpeg', '.webmanifest': 'application/manifest+json' };
let srv, socks = new Set();
function start() { srv = http.createServer((q, r) => { let f = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (f === '/') f = '/index.html';
  const fp = path.join(ROOT, f); if (!fp.startsWith(ROOT) || !fs.existsSync(fp)) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'content-type': types[path.extname(fp)] || 'application/octet-stream', 'cache-control': 'no-cache' }); fs.createReadStream(fp).pipe(r); });
  srv.on('connection', c => { socks.add(c); c.on('close', () => socks.delete(c)); }); return new Promise(ok => srv.listen(8770, '127.0.0.1', ok)); }
async function net(on) { if (on) await start(); else await new Promise(ok => { srv.close(ok); socks.forEach(c => c.destroy()); }); }
await start();
const B = 'http://127.0.0.1:8770/?sw=1';
const b = await pw[which].launch();
const ctx = await b.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, hasTouch: true, ...(which === 'chromium' ? { isMobile: true } : {}) });
const p = await ctx.newPage(); const errs = [];
p.on('pageerror', e => errs.push(e.message));
const ok = (n, c, i = '') => console.log((c ? 'PASS ' : 'FAIL ') + which + ': ' + n, c ? '' : i);
await p.goto(B); await p.waitForSelector('#menu:not(.hidden)', { timeout: 60000 }).catch(() => {});
await p.evaluate(async () => { await navigator.serviceWorker.ready; });
await p.waitForTimeout(3000);
ok('game copy kept on the device', await p.evaluate(async () => !!(await caches.match('/'))));
ok('no strip while online', (await p.locator('#offStrip').count()) === 0);

await net(false); await ctx.setOffline(true); await p.evaluate(() => dispatchEvent(new Event('offline'))); await p.waitForTimeout(400);
ok('strip shows under the logo when offline', await p.locator('#menu .brand + #offStrip').isVisible());
const clash = await p.evaluate(() => { const s = document.getElementById('offStrip').getBoundingClientRect();
  return [...document.querySelectorAll('#menu button, #menu .flabel, #menu h1')].filter(e => e !== document.getElementById('offStrip') && !document.getElementById('offStrip').contains(e)).some(e => { const r = e.getBoundingClientRect();
    return r.width && r.height && r.left < s.right - 1 && r.right > s.left + 1 && r.top < s.bottom - 1 && r.bottom > s.top + 1; }); });
ok('strip covers nothing', !clash);
ok('Multiplayer greyed out', await p.locator('#openMp.off-dim').count() === 1);

await p.locator('#offStrip').click(); await p.waitForTimeout(200);
const h = await p.locator('#offStrip').evaluate(e => e.getBoundingClientRect().height);
ok('tap folds it to a thin band that still says Offline', h < 26 && /Offline/.test(await p.locator('#offStrip').innerText()), h);

await p.locator('#openMp').evaluate(e => e.click()); await p.waitForTimeout(400);
const mpShut = (await p.locator('#mp:not(.hidden)').count()) === 0, opened = !(await p.locator('#offStrip.off-fold').count());
ok('Multiplayer offline: lobby stays shut', mpShut); ok('Multiplayer offline: strip opens to say why', opened);
await p.reload().catch(() => {}); await p.waitForSelector('#menu:not(.hidden)', { timeout: 60000 }).catch(() => {});
ok('the game starts with no connection (kept copy)', await p.locator('#menu:not(.hidden)').count() === 1);
await p.waitForTimeout(500);
ok('after a restart offline, the strip is there', await p.locator('#offStrip').isVisible().catch(() => false));
await p.locator('#deploy').evaluate(e => e.click()); await p.waitForTimeout(800); await p.locator('#loadoutDone').evaluate(e => e.click()).catch(() => {});
await p.waitForFunction(() => window.__frontline && ['playing', 'countdown', 'intro', 'paused'].includes(window.__frontline.G.state), null, { timeout: 30000 }).catch(() => {});
const st = await p.evaluate(() => window.__frontline && window.__frontline.G.state);
ok('a solo match starts offline', ['playing', 'countdown', 'intro', 'paused'].includes(st), st);

await ctx.setOffline(false); await net(true); await p.evaluate(() => dispatchEvent(new Event('online'))); await p.waitForTimeout(1500);
await p.evaluate(() => window.__frontline.ui.showScreen && window.__frontline.ui.showScreen('menu')).catch(() => {});
ok('back online: Multiplayer back', await p.locator('#openMp.off-dim').count() === 0);
console.log(errs.slice(0, 3).join('\n')); await b.close(); srv.close(); process.exit(0);
