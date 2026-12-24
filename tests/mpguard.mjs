// MP-11 (Duet find pass, 2026-12): a modified joiner's messages with consequences are checked by the host. Two pages
// (host + joiner over manual codes, no broker); the joiner sends bad messages straight down its link and the host must
// ignore them: a "fall" that heals, a 1000-damage M4 hit, a grenade flood, a rocket while holding an M4, a shot in a
// bot's name, an RPG "dropped" without picking anything up. MP-12: door / barrel / Zombies station ids "__proto__",
// -1 or too big must not touch Array.prototype or turn the squad's points into NaN. The pure checks: tests/guard.mjs (node).
// usage: node tests/mpguard.mjs        (FPS_LOOPBACK=1 to connect over 127.0.0.1, see README)
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const THREE = fs.readFileSync(path.join(HERE, 'three.min.js'), 'utf8');
const INIT = `window.__rafq=[];window.__t=0;window.requestAnimationFrame=function(f){window.__rafq.push(f);return window.__rafq.length;};
window.__step=function(n,dtms){dtms=dtms||16.6667;for(let i=0;i<n;i++){window.__t+=dtms;const q=window.__rafq;window.__rafq=[];for(const f of q)f(window.__t);}};
performance.now=function(){return window.__t;}; window.__NET_OPTS={nostun:true,nobroker:true,loopback:${process.env.FPS_LOOPBACK === '1'}};`;
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-features=WebRtcHideLocalIpsWithMdns', '--allow-loopback-in-peer-connection'] });
const html = fs.readFileSync(path.join(HERE, '../dist-standalone/frontline_solo_ops.html'), 'utf8');
const errors = [];
async function mk(tag) {
  const page = await browser.newPage({ viewport: { width: 320, height: 240 } });
  page.on('request', (q) => { const u = q.url(); if (!u.startsWith('http://game.local/') && !u.startsWith('data:') && !u.startsWith('blob:')) errors.push(tag + ' EXTERNAL ' + u); });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(tag + ' ' + m.text()); });
  page.on('pageerror', (e) => errors.push(tag + ' PAGEERR ' + e.message + ' ' + (e.stack || '').split('\n').slice(0, 3).join(' | ')));
  await page.route('**/three.min.js', (r) => r.fulfill({ contentType: 'application/javascript', body: THREE }));
  await page.route('http://game.local/', (r) => r.fulfill({ contentType: 'text/html', body: html }));
  await page.addInitScript(INIT);
  await page.goto('http://game.local/');
  await page.waitForFunction(() => window.__frontline && window.__frontline.ready, null, { timeout: 30000, polling: 50 });
  await page.evaluate(() => { const r = window.__frontline.G.renderer; r.clear = () => {}; r.clearDepth = () => {}; r.render = (s, c) => { s.updateMatrixWorld(); if (c && !c.parent) c.updateMatrixWorld(); }; window.__frontline.input.freeLook = true; });
  return page;
}
const out = {}, fail = [];
const check = (name, ok, info) => { out[name] = ok ? 'ok' : 'FAIL ' + JSON.stringify(info); if (!ok) fail.push(name); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ev = (p, f, a) => p.evaluate(f, a);
async function room(mode, map) {
  const H = await mk('HOST'), C = await mk('JOINER');
  await ev(H, (a) => window.__frontline.net.hostOpen('ALPHA', { mode: a[0], map: a[1], difficulty: 'normal', count: 3 }), [mode, map]);
  const invite = await ev(H, () => window.__frontline.net.hostInvite());
  const reply = await ev(C, (c) => window.__frontline.net.joinManual('BRAVO', c), invite);
  await ev(H, (r) => window.__frontline.net.hostAccept(r), reply);
  for (let i = 0; i < 60 && !(await ev(C, () => !!window.__frontline.net.session.link)); i++) await sleep(50);
  await ev(C, () => window.__frontline.net.setReady(true));
  for (let i = 0; i < 100 && !(await ev(H, () => window.__frontline.net.canStart())); i++) await sleep(50);
  await ev(H, (a) => { const n = window.__frontline.net; n.hostCfg({ mode: a[0], map: a[1], difficulty: 'normal', count: 3, sameTeam: false }); n.hostStart(); }, [mode, map]);
  for (let i = 0; i < 40 && (await ev(C, () => window.__frontline.G.state)) !== 'deploy'; i++) await sleep(50);
  await ev(H, () => { window.__frontline.G.match.rules = { passive: true }; }); // bots hold fire
  const run = async (frames) => { for (let i = 0; i < frames; i += 2) { await ev(H, () => window.__step(2)); await ev(C, () => window.__step(2)); if (i % 20 === 0) await sleep(5); } };
  await run(240);
  return { H, C, run };
}
// the joiner sends raw messages, as a modified client would
const send = (C, msgs) => ev(C, (list) => { for (const m of list) window.__frontline.net.session.link.send(m); }, msgs);
const remote = (H) => ev(H, () => { const u = window.__frontline.G.units.find((x) => x.remote); return { id: u.id, x: u.x, y: u.y, z: u.z, hp: u.health, alive: u.alive }; });

{
  const { H, C, run } = await room('tdm', 'yard');
  check('playing', (await ev(H, () => window.__frontline.G.state)) === 'playing' && (await ev(C, () => window.__frontline.G.state)) === 'playing');
  // 'self': a negative fall heals, text makes NaN: both ignored
  await ev(H, () => { const u = window.__frontline.G.units.find((x) => x.remote); u.health = 70; });
  await send(C, [{ t: 'self', a: -500, w: 'fall' }, { t: 'self', a: 'lots', w: 'fall' }, { t: 'self', a: null, w: 'fall' }]);
  await sleep(150); await run(4);
  let r = await remote(H);
  check('self: no heal, no NaN', r.hp === 70 && Number.isFinite(r.hp), r);
  await send(C, [{ t: 'self', a: 12, w: 'fall' }]); await sleep(150); await run(4);
  r = await remote(H); check('self: a real fall still hurts', r.hp > 50 && r.hp < 70, r);
  // 'hit': 1000 with an M4 is ignored; a real M4 hit lands
  const bot = await ev(H, () => { const G = window.__frontline.G, me = G.units.find((x) => x.remote), b = G.bots.find((x) => x.alive && x.team !== me.team); b.protectUntil = 0; b.x = me.x + 4; b.z = me.z; return { id: b.id, hp: b.health }; });
  await send(C, [{ t: 'hit', id: bot.id, a: 1000, w: 'm4', z: 'head', h: true, m: false, d: 4 }, { t: 'hit', id: bot.id, a: 60, w: '__proto__', z: 'body', h: false, m: false, d: 4 }]);
  await sleep(150); await run(2);
  const hp1 = await ev(H, (id) => window.__frontline.G.units.find((x) => x.id === id).health, bot.id);
  check('hit: 1000 with an M4 (and a made-up weapon) ignored', hp1 === bot.hp, [bot.hp, hp1]);
  await send(C, [{ t: 'hit', id: bot.id, a: 25, w: 'm4', z: 'body', h: false, m: false, d: 4 }]); await sleep(150); await run(2);
  const hp2 = await ev(H, (id) => window.__frontline.G.units.find((x) => x.id === id).health, bot.id);
  check('hit: a real M4 hit lands', hp2 <= bot.hp - 24, [bot.hp, hp2]);
  // 'gr': a flood of 10 smoke grenades at the joiner's feet: at most a life's worth replayed
  r = await remote(H);
  const g0 = await ev(H, () => window.__frontline.grenades.length);
  await send(C, Array.from({ length: 10 }, () => ({ t: 'gr', o: 0, a: [r.x, r.y + 1.5, r.z, 0, 2, 0, 1.5], k: 'smoke' })));
  await sleep(200); const g1 = await ev(H, () => window.__frontline.grenades.length);
  check('gr: a flood of grenades is cut to what they carry', g1 - g0 >= 1 && g1 - g0 <= 3, [g0, g1]);
  await send(C, [{ t: 'gr', o: 0, a: [r.x + 60, r.y + 1.5, r.z + 60, 0, 2, 0, 1.5], k: 'smoke' }]); await sleep(150);
  check('gr: a grenade far from the joiner ignored', (await ev(H, () => window.__frontline.grenades.filter((g) => g.owner && g.owner.remote && Math.abs(g.x - g.owner.x) > 30).length)) === 0);
  // 'rk': a rocket while holding the starting rifle
  const k0 = await ev(H, () => window.__frontline.rockets.length);
  await send(C, [{ t: 'rk', o: 0, a: [r.x, r.y + 1.5, r.z, 1, 0, 0, 55, 0] }]); await sleep(150);
  check('rk: no rocket without a launcher in hand', (await ev(H, () => window.__frontline.rockets.length)) === k0, k0);
  // 'sh': a shot in a bot's name is replayed as the joiner's own
  await send(C, [{ t: 'sh', s: [bot.id, 0, r.x, r.y + 1.5, r.z, r.x + 20, r.y + 1.5, r.z] }]); await sleep(150);
  const last = await ev(H, () => { const S = window.__frontline.net.session; return S.shots.length ? S.shots[S.shots.length - 1][0] : null; });
  check('sh: shots always in the sender\'s own name', last === r.id, [last, r.id, bot.id]);
  // 'drop': an RPG with lots of ammo, never picked up
  await send(C, [{ t: 'drop', id: 'rpg', ammo: { mag: 99, res: 999 } }]); await sleep(150); await run(2);
  check('drop: no RPG out of thin air', !(await ev(H, () => window.__frontline.worldprops.drops.some((d) => d.id === 'rpg'))));
  // MP-12: ids that aren't in the list ("__proto__" reached Array.prototype)
  const protoKeys = () => ev(H, () => Object.getOwnPropertyNames(Array.prototype).length + '/' + Object.getOwnPropertyNames(Object.prototype).length);
  const k1 = await protoKeys();
  await send(C, ['__proto__', 'length', -1, 1e9, 1.5].flatMap((i) => [{ t: 'door', i }, { t: 'brl', i, a: 50 }]));
  await send(C, [{ t: 'hit', id: bot.id, a: 10, w: 'constructor', z: 'body', h: false, m: false, d: 4 }, { t: 'drop', id: '__proto__', ammo: null }]);
  await sleep(150); await run(4);
  check('MP-12: bad door / barrel ids leave Array.prototype alone', (await protoKeys()) === k1, [k1, await protoKeys()]);
  await H.close(); await C.close();
}
{ // MP-12: Zombies 'buy' with station "__proto__" made the squad's points NaN (every buy free after that)
  const { H, C, run } = await room('zombies', 'yard');
  const p0 = await ev(H, () => window.__frontline.G.match.points);
  await send(C, [{ t: 'buy', s: '__proto__', have: [] }, { t: 'buy', s: -1, have: 'm4' }, { t: 'buy', s: 'length', have: { length: 5 } }]);
  await sleep(150); await run(4);
  const p1 = await ev(H, () => window.__frontline.G.match.points);
  check('MP-12: Zombies points stay a number', Number.isFinite(p1) && p1 >= p0, [p0, p1]);
  await H.close(); await C.close();
}

await browser.close();
console.log(JSON.stringify(out, null, 1));
if (errors.length) console.log('ERRORS', errors.slice(0, 10));
console.log(fail.length || errors.length ? 'FAIL ' + fail.join(', ') : 'ALL OK mpguard');
process.exit(fail.length || errors.length ? 1 : 0);
