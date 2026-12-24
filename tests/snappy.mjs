// Quick answers (2026-12-24): every tap shows at once and the slow work comes after it. Real clock, nothing drawn, any engine:
//   node tests/snappy.mjs [chromium|firefox]
// - the menu is on the screen before the 3D scene behind it is built, and solo play starts no multiplayer code
// - a map tile lights up before its map is built; quick taps along the row build only the last one
// - Loadout opens before its gun pictures are drawn, and all of them come; the bots' grid is ready before the second Deploy
// - Back (phone button, browser button) closes what is open, as Esc does, and leaves the game only from the main menu
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const pw = createRequire(import.meta.url)('playwright'), which = process.argv[2] || 'chromium', bad = [];
const html = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '../dist-standalone/frontline_solo_ops.html'), 'utf8');
const check = (n, ok, info = '') => { console.log((ok ? 'ok   ' : 'FAIL ') + n, ok ? '' : JSON.stringify(info)); if (!ok) bad.push(n); };
const b = await pw[which].launch(which === 'chromium' ? { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } : { firefoxUserPrefs: { 'webgl.force-enabled': true } });
const ctx = await b.newContext({ viewport: { width: 915, height: 412 }, hasTouch: true, ...(which === 'chromium' ? { isMobile: true } : {}) });
const p = await ctx.newPage(), errs = []; p.setDefaultTimeout(20000); p.on('pageerror', (e) => errs.push(e.message)); p.on('dialog', (d) => d.accept().catch(() => {}));
await ctx.route('http://game.local/**', (r) => (new URL(r.request().url()).pathname === '/' ? r.fulfill({ contentType: 'text/html', body: html }) : r.fulfill({ contentType: 'text/html', body: '<title>before</title>before' })));
await ctx.addInitScript(() => {
  for (const C of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) if (C) for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'clear']) C.prototype[k] = () => {};
  const R = window.RTCPeerConnection; window.__rtc = 0; if (R) window.RTCPeerConnection = class extends R { constructor(...a) { super(...a); window.__rtc++; } };
  window.__NET_OPTS = { nobroker: true, nostun: true };
  const see = () => { const m = document.getElementById('menu'); if (m && !m.classList.contains('hidden') && window.__first === undefined) { window.__first = !!(window.__frontline && window.__frontline.G.world); } else requestAnimationFrame(see); }; requestAnimationFrame(see);
});
// from the source: the loading words come before the font (a fifth of the download), and every button has a pressed look
check('the loading screen comes before the font in the download', html.indexOf('id="loader"') > 0 && html.indexOf('id="loader"') < html.indexOf('@font-face'), [html.indexOf('id="loader"'), html.indexOf('@font-face')]);
check('every button has a pressed look', /button:active:not\(:disabled\)[^{]*\{\s*filter:/.test(html));
const ev = (f, a) => p.evaluate(f, a), tap = (s) => p.locator(s).click(), shown = () => ev(() => [...document.querySelectorAll('.screen:not(.hidden)')].map((e) => e.id).join() || window.__frontline.G.state);
try {
  await p.goto('http://game.local/before'); await p.goto('http://game.local/'); await p.waitForFunction(() => window.__frontline && window.__frontline.ready, null, { polling: 50 });
  check('the menu shows before the 3D scene is built', (await ev(() => window.__first)) === false, await ev(() => String(window.__first)));
  check('solo play starts no multiplayer connection', (await ev(() => window.__rtc)) === 0);
  // map tiles
  const m = await ev(async () => { const F = window.__frontline, q = (id) => document.querySelector(`#mapSel [data-v=${id}]`), old = F.G.world.id, seen = [];
    for (const id of ['atomic', 'gorge', 'outpost']) q(id).click();
    const lit = q('outpost').classList.contains('sel') && !q('atomic').classList.contains('sel'), still = F.G.world.id === old;
    for (let i = 0; i < 200 && (F.G.world.id !== 'outpost' || F.G.warming); i++) { if (seen[seen.length - 1] !== F.G.world.id) seen.push(F.G.world.id); await new Promise((r) => setTimeout(r, 20)); }
    return { lit, still, now: F.G.world.id, seen, warming: !!F.G.warming, old }; });
  check('a map tile lights up before its map is built', m.lit && m.still, m);
  check('quick taps build only the last map, and it is drawn again', m.now === 'outpost' && !m.seen.some((x) => x === 'atomic' || x === 'gorge') && !m.warming, m);
  // loadout
  const l = await ev(async () => { const pics = () => [...document.querySelectorAll('#loRow img')], blank = (i) => i.src.startsWith('data:image/gif'); document.getElementById('deploy').click();
    const at = { open: !document.getElementById('loadout').classList.contains('hidden'), waiting: pics().filter(blank).length, n: pics().length };
    for (let i = 0; i < 300 && (pics().some(blank) || !window.__frontline.G.world.nav); i++) await new Promise((r) => setTimeout(r, 30));
    return { ...at, left: pics().filter(blank).length, nav: !!window.__frontline.G.world.nav, nodes: window.__frontline.G.world.nav && window.__frontline.G.world.nav.main.length, op: !!document.querySelector('#loPreview canvas') }; });
  check('Loadout opens before its pictures are drawn', l.open && l.n > 8 && l.waiting === l.n, l);
  check('every gun picture comes, and the operator', l.left === 0 && l.op, l); // (nothing is drawn in this test, so they are all empty here)
  check('the bots’ grid is ready before the second Deploy', l.nav && l.nodes > 100, l);
  check('the grid made ahead is the same as one made in one go', await ev(() => { const F = window.__frontline, sum = () => { const n = F.G.world.nav; let h = 7; const add = (v) => { h = (h * 31 + Math.round(v * 100)) | 0; };
    for (const d of n.nodes) { add(d.x); add(d.y); add(d.z); add(d.main ? 1 : 0); add(typeof d.cover === 'number' ? d.cover : d.cover ? 1 : 0); for (const v of Object.values(d)) if (Array.isArray(v)) add(v.length); } return [n.nodes.length, n.main.length, n.covers.length, h].join(); };
    const one = sum(); F.G.world.nav = null; F.nav.buildNav(); return one === sum(); }));
  // Back
  const back = async () => { await p.waitForTimeout(80); await ev(() => history.back()); await p.waitForTimeout(250); return shown(); };
  check('Back in Loadout: main menu', (await back()) === 'menu', await shown());
  await tap('#openSettings'); check('Back in Settings: main menu', (await back()) === 'menu', await shown());
  await tap('#matchRulesBtn'); check('Back with Match rules open: closes only that', (await back()) === 'menu' && await ev(() => document.getElementById('matchOpts').classList.contains('hidden')), await shown());
  await tap('#openMp'); check('Back in Multiplayer: main menu', (await back()) === 'menu', await shown());
  await ev(() => { const F = window.__frontline; F.G.profile.settings.touchGuide = 1; F.deploy({ mode: 'ffa', map: 'outpost', skill: 1, count: 1 }); }); await p.waitForTimeout(300);
  check('Pause takes a finger: 44 px or more, and only its own area', await ev(() => { const e = document.querySelector('.t-pause'), r = e.getBoundingClientRect(), at = (x, y) => document.elementFromPoint(x, y) === e || e.contains(document.elementFromPoint(x, y));
    const cx = r.x + r.width / 2, cy = r.y + r.height / 2; let l = cx, t = cy, R = cx, b = cy; while (at(l - 1, cy)) l--; while (R < innerWidth - 1 && at(R + 1, cy)) R++; while (t > 0 && at(cx, t - 1)) t--; while (at(cx, b + 1)) b++; return R - l >= 44 && b - t >= 44; }));
  await p.mouse.click(600, 200); check('Back in a match: the pause menu', (await back()) === 'pause' && await ev(() => window.__frontline.G.state === 'paused'), await shown());
  check('Back again: still in the game', (await back()) === 'pause', await shown());
  await tap('#pauseSettings'); check('Back in Settings during a match: the pause menu', (await back()) === 'pause', await shown());
  await tap('#quit'); await tap('#quit'); check('quit: main menu', (await shown()) === 'menu', await shown());
  await ev(() => history.back()); await p.waitForFunction(() => document.title === 'before', null, { polling: 50, timeout: 4000 }).catch(() => {});
  check('Back on the main menu leaves the game', (await p.title()) === 'before', await p.title());
} catch (e) { check('ran to the end', false, String(e).slice(0, 300)); }
check('no page errors', !errs.length, errs.slice(0, 3));
await b.close(); console.log(bad.length ? 'FAILED: ' + bad.join('; ') : 'ALL OK snappy ' + which); process.exit(bad.length ? 1 : 0);
