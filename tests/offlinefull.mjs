// The whole game with no connection, and progress made there (Brian, 2026-12-22). Run `sh scripts/site.sh` first, then
//   node tests/offlinefull.mjs chromium|firefox cut|hang progress|pages|maps|signal
// One visit to the menu with internet, then none: cut = every request fails, hang = the device says it is online but nothing
// ever answers. progress: XP, rank and Career from an offline match are still there after closing the browser, reopening it
// online, and an update of the game. pages: every page, gun, killstreak, the editor, fonts and pictures. maps: every mode and map.
// signal: the connection dies while the menu is open and the device says nothing: the Offline strip still comes, and goes.
// The browser profile lives in a folder of its own on disk, so closing it is really closing it.
import { createRequire } from 'node:module';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
const pw = createRequire(import.meta.url)('playwright');
const [which = 'chromium', how = 'cut', part = 'progress'] = process.argv.slice(2), ROOT = path.resolve('site'), fail = [];
const ok = (n, c, info = '') => { console.log(`${c ? 'ok   ' : 'FAIL '}${which} ${how}: ${n}`, c ? '' : JSON.stringify(info)); if (!c) fail.push(n); };
const types = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.jpg': 'image/jpeg', '.webmanifest': 'application/manifest+json' };
let net = 'on', update = ''; const missed = [], T0 = Date.now();
const srv = http.createServer((q, r) => {
  const f = new URL(q.url, 'http://x').pathname; if (net !== 'on') { missed.push(q.method + ' ' + f); if (net === 'cut') q.socket.destroy(); return; } // hang: no answer, ever
  const fp = path.join(ROOT, f === '/' ? 'index.html' : f); if (!fp.startsWith(ROOT) || !fs.existsSync(fp)) { r.writeHead(404); r.end(); return; }
  let body = fs.readFileSync(fp); if (f === '/' && update) body = body.toString().replace('</head>', update + '</head>');
  r.writeHead(200, { 'content-type': types[path.extname(fp)] || 'application/octet-stream', 'cache-control': 'no-cache' }); r.end(body);
});
await new Promise((go) => srv.listen(0, '127.0.0.1', go));
const URL0 = `http://127.0.0.1:${srv.address().port}/?sw=1`, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fl-off-')), errs = []; let ctx, p; const outside = [];
const launch = async () => {
  ctx = await pw[which].launchPersistentContext(dir, { viewport: { width: 480, height: 240 } }); if (net === 'cut') await ctx.setOffline(true);
  p = ctx.pages()[0] || await ctx.newPage(); p.setDefaultTimeout(30000); p.on('pageerror', (e) => errs.push(e.message)); p.on('dialog', (d) => d.accept().catch(() => {}));
  ctx.on('request', (r) => { if (/^(https?|wss?):/.test(r.url()) && !r.url().startsWith(URL0.split('?')[0])) outside.push(r.url()); });
  await p.goto(URL0, { waitUntil: 'commit' }); await p.waitForSelector('#menu:not(.hidden)');
};
const go = async (v) => { net = v; srv.closeAllConnections(); await ctx.setOffline(v === 'cut'); };
const saved = () => p.evaluate(() => { const s = JSON.parse(localStorage.getItem('frontline_solo_ops_v2') || '{}'), c = s.career || {}; return { xp: s.xp || 0, kills: c.kills || 0, matches: c.matches || 0, headshots: c.headshots || 0, best: (s.best || {}).ffa || 0 }; });
const career = async () => { await p.evaluate(() => document.getElementById('openCareer').click()); return p.evaluate(() => document.getElementById('careerStats').innerText.replace(/\s+/g, ' ')); };
const start = async (cfg, brief) => { await p.evaluate((c) => { const F = window.__frontline; F.input.freeLook = true; F.G.profile.settings.killcam = false; F.G.profile.settings.touchGuide = 1; F.deploy(c); }, cfg); if (!brief) await p.waitForFunction(() => window.__frontline.G.state === 'playing' && window.__frontline.G.player.alive); };
const kill = (n) => p.evaluate((n) => { const F = window.__frontline, G = F.G; G.bots.slice(0, n).forEach((b) => { b.protectUntil = 0; F.damage(b, 999, G.player, { weapon: 'm4', headshot: true, dist: 10 }); }); }, n);
try {
  await launch(); await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForFunction(async () => !!(await caches.match('/icon-512.png')));
  await p.evaluate(() => { const K = 'frontline_solo_ops_v2'; localStorage.setItem(K, JSON.stringify({ settings: { qv: 1, quality: 'custom', renderScale: 0.3, pixelMax: 1, shadowQ: 'off', shadows: false, particles: 'reduced', autoRes: false } })); }); // drawn small: no graphics card here
 
  if (part !== 'signal') { await go(how); await ctx.close(); await launch(); ok('starts from the kept copy', true); }
  if (part === 'progress') {
    const a = await saved(); await start({ mode: 'ffa', map: 'yard', skill: 1, count: 3 }); await p.evaluate(() => { const G = window.__frontline.G; G.profile.settings.killcam = true; G.match.scoreLimit = 3; }); await p.waitForTimeout(3000); await kill(3);
    await p.waitForFunction(() => ['finale', 'ended'].includes(window.__frontline.G.state));
    // put away while the last play is still being replayed, as a phone does with an app that is swiped off
    const at = await p.evaluate(() => { const s = window.__frontline.G.state; Object.defineProperty(document, 'hidden', { value: true, configurable: true }); Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); return s; });
    const b = await saved(); ok(`saved as soon as the match is over (left at: ${at})`, b.xp > a.xp && b.kills === a.kills + 3 && b.matches === a.matches + 1 && b.headshots === 3 && b.best === 3, { a, b });
    const same = async (n) => { const s = await saved(), t = await career(), xp = await p.evaluate(() => window.__frontline.G.profile.xp); ok(n, JSON.stringify(s) === JSON.stringify(b) && xp === b.xp && /\b3\b/.test(t), { s, b, xp, t }); };
    await ctx.close(); await launch(); await same('there after closing and starting again, still offline');
    await ctx.close(); net = 'on'; await launch(); await same('there after opening it online');
    await ctx.close(); update = '<meta name="newer-build" content="1">'; await launch();
    ok('the update arrived', await p.evaluate(() => !!document.querySelector('meta[name="newer-build"]'))); await same('there after an update of the game');
    // the browser tab and the installed app can both be open: a save from the older one must not undo a match
    const q = await ctx.newPage(); await q.goto(URL0, { waitUntil: 'commit' }); await q.waitForSelector('#menu:not(.hidden)');
    await start({ mode: 'ffa', map: 'yard', skill: 1, count: 3 }); await kill(2); await p.evaluate(() => { window.__frontline.endMatch('time'); }); await p.waitForFunction(() => ['finale', 'ended'].includes(window.__frontline.G.state));
    await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await p.waitForFunction((x) => JSON.parse(localStorage.getItem('frontline_solo_ops_v2')).xp > x, b.xp); const c = await saved();
    await q.evaluate(() => { document.getElementById('openSettings').click(); const v = document.getElementById('set_volume'); v.value = v.max; v.dispatchEvent(new Event('input', { bubbles: true })); v.dispatchEvent(new Event('change', { bubbles: true })); });
    await q.waitForTimeout(300); const d = await saved(); ok('a second open copy that saves later keeps it too', d.xp === c.xp && d.kills === c.kills && c.kills === b.kills + 2, { b, c, d });
  } else if (part === 'signal') {
    const strip = (on) => p.waitForFunction((on) => !!document.querySelector('#offStrip:not(.off-ok)') === on, on, { timeout: 9000 }).then(() => true, () => false);
    const front = () => p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))), again = () => p.evaluate(() => { document.getElementById('openCareer').click(); document.getElementById('careerDone').click(); });
    const heads = () => missed.filter((m) => m === 'HEAD /manifest.webmanifest').length, late = () => p.waitForTimeout(10500);
    await late(); net = how; srv.closeAllConnections(); missed.length = 0; ok('no strip yet: nobody has looked', await strip(false));
    await start({ mode: 'ffa', map: 'yard', skill: 1, count: 1 }); await front(); await p.waitForTimeout(800); ok('no look during a match', heads() === 0, missed);
    await p.evaluate(() => { document.getElementById('quit').click(); document.getElementById('quit').click(); }); await p.waitForFunction(() => window.__frontline.G.state === 'menu');
    ok('back in the menu: the strip comes', await strip(true)); ok('Multiplayer is greyed out', await p.evaluate(() => document.getElementById('openMp').classList.contains('off-dim')));
    const n = heads(); for (let i = 0; i < 5; i++) { await again(); await front(); } ok('at most one look in 10 s', heads() - n <= 1, heads() - n);
    await late(); net = 'on'; await front(); ok('connection back: the strip goes when the game comes to the front', await strip(false));
    await late(); net = how; srv.closeAllConnections(); await again(); ok('gone again: opening the menu shows it', await strip(true));
  } else if (part === 'pages') {
    missed.length = 0;
    const pages = await p.evaluate(async () => { const out = [], $ = (id) => document.getElementById(id);
      for (const [b, s, x] of [['openLoadout', 'loadout', 'loadoutBack'], ['openOperator', 'loadout', 'loadoutBack'], ['openSettings', 'settings', 'settingsDone'], ['openStreaks', 'streaks', 'streaksDone'], ['openCareer', 'career', 'careerDone'], ['openControls', 'controls', 'controlsDone']]) {
        $(b).click(); await new Promise((r) => setTimeout(r, 250)); if ($(s).classList.contains('hidden')) out.push(b);
        for (const t of $(s).querySelectorAll('[role="tab"], .seg button')) if (t.offsetParent) t.click(); await new Promise((r) => setTimeout(r, 150)); $(x).click(); }
      return out; });
    ok('every page opens', !pages.length, pages);
    await start({ mode: 'ffa', map: 'yard', skill: 1, count: 3 });
    const n = await p.evaluate(async () => { const F = window.__frontline, G = F.G, wait = (ms) => new Promise((r) => setTimeout(r, ms)); let guns = 0;
      for (const g of ['m4', 'ak47', 'mp5', 'm870', 'spas12', 'm249', 'mk14', 'l96', 'barrett', 'usp', 'deagle', 'rpg', 'knife']) { F.giveWeapons([g]); F.input.fire = true; await wait(120); F.input.fire = false; if (G.player.weapons.includes(g)) guns++; }
      let streaks = 0; for (const k of ['uav', 'cuav', 'mortar', 'care', 'sentry', 'chopper', 'air', 'gunship']) { G.player.health = 100; G.player.protectUntil = G.now + 9; G.player.pitch = -0.5; F.streakState.ready.length = 0; F.streakState.ready.push(k); window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF', bubbles: true })); await wait(200); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyF', bubbles: true })); await wait(60); if (!F.streakState.ready.includes(k)) streaks++; }
      return { guns, streaks }; });
    ok('every gun and killstreak used', n.guns === 13 && n.streaks === 8, n);
    await p.reload({ waitUntil: 'commit' }); await p.waitForSelector('#menu:not(.hidden)'); await p.evaluate(() => document.getElementById('openEditor').click()); await p.waitForFunction(() => window.__frontline.G.state === 'editor' || document.getElementById('menu').classList.contains('hidden')); ok('the map editor opens', true);
    const look = await p.evaluate(async () => { await Promise.all([...document.fonts].map((f) => f.load())).catch(() => {}); return { fonts: [...document.fonts].filter((f) => f.status !== 'loaded').length, n: document.fonts.size, pics: [...document.images].filter((i) => i.src && i.complete && !i.naturalWidth).map((i) => i.src.slice(0, 80)) }; });
    ok('fonts and pictures are there', look.n > 0 && !look.fonts && !look.pics.length, look);
  } else {
    missed.length = 0;
    const maps = ['yard', 'outpost', 'atomic', 'atomicnight', 'harbour', 'gorge', 'radar', 'custom'], modes = await p.evaluate(() => [...document.querySelectorAll('#modeSel button')].map((b) => b.dataset.v)), bad = [];
    for (let i = 0; i < Math.max(maps.length, modes.length); i++) { const c = { mode: modes[i % modes.length], map: maps[i % maps.length], skill: 3, vehicles: true, pickups: true }; await start(c, true).catch((e) => bad.push([c, String(e).slice(0, 80)])); await p.waitForTimeout(500); const at = await p.evaluate(() => window.__frontline.G.state + ' ' + window.__frontline.G.match.mode); if (!/^(playing|deploy|countdown|intro|paused) /.test(at) || !at.endsWith(' ' + c.mode)) bad.push([c, at]); if (process.env.V) console.log(c.mode, c.map, ((Date.now() - T0) / 1000) | 0); }
    ok(`every mode and map starts (${modes.length} modes, ${maps.length} maps and the range)`, !bad.length && modes.length >= 10, bad);
  }
  if (part === 'pages' || part === 'maps') {
    const extra = missed.filter((m) => !/^(HEAD|GET) \/(manifest\.webmanifest|sw\.js|icon-192\.png|icon-512\.png|og\.jpg)?$/.test(m)); ok('asked the site for nothing it does not keep', !extra.length, extra.slice(0, 5));
  }
  ok('nothing asked of other sites', !outside.length, outside.slice(0, 5)); ok('no page errors', !errs.length, errs.slice(0, 3));
} catch (e) { ok('ran to the end', false, String(e).slice(0, 400)); }
await ctx.close().catch(() => {}); srv.closeAllConnections(); srv.close(); fs.rmSync(dir, { recursive: true, force: true });
console.log(fail.length ? 'FAILED: ' + fail.join(', ') : `ALL OK offlinefull ${which} ${how} ${part}`); process.exit(fail.length ? 1 : 0);
