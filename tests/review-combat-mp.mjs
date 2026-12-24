// Deep review 2026-12-22, combat fixes between two pages (host + joiner over manual codes, no broker): a joiner's shot ends
// their spawn protection on the host too (DR-B3), and the joiner's honest shots, stabs and thrown frags still count.
// usage: node tests/review-combat-mp.mjs        (FPS_LOOPBACK=1 to connect over 127.0.0.1, see README)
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
  await ev(H, (a) => window.__frontline.net.hostOpen('ALPHA', { mode: a[0], map: a[1], difficulty: 'normal', count: 1 }), [mode, map]);
  const invite = await ev(H, () => window.__frontline.net.hostInvite());
  const reply = await ev(C, (c) => window.__frontline.net.joinManual('BRAVO', c), invite);
  await ev(H, (r) => window.__frontline.net.hostAccept(r), reply);
  for (let i = 0; i < 60 && !(await ev(C, () => !!window.__frontline.net.session.link)); i++) await sleep(50);
  await ev(C, () => window.__frontline.net.setReady(true));
  for (let i = 0; i < 100 && !(await ev(H, () => window.__frontline.net.canStart())); i++) await sleep(50);
  await ev(H, (a) => { const n = window.__frontline.net; n.hostCfg({ mode: a[0], map: a[1], difficulty: 'normal', count: 1, sameTeam: false }); n.hostStart(); }, [mode, map]);
  for (let i = 0; i < 40 && (await ev(C, () => window.__frontline.G.state)) !== 'deploy'; i++) await sleep(50);
  await ev(H, () => { window.__frontline.G.match.rules = { passive: true }; }); // bots hold fire
  const run = async (frames) => { for (let i = 0; i < frames; i += 2) { await ev(H, () => window.__step(2)); await ev(C, () => window.__step(2)); if (i % 20 === 0) await sleep(5); } };
  await run(240);
  return { H, C, run };
}

{ // B2b: a joiner's frag held too long goes off on the host too, and hurts the joiner
  const { H, C, run } = await room('tdm', 'yard');
  await run(20); await ev(C, () => { window.__frontline.G.player.protectUntil = 0; window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyG' })); });
  let low = 100, blast = 0; for (let i = 0; i < 110; i++) { await run(2); blast = Math.max(blast, await ev(H, () => window.__frontline.grenades.length)); low = Math.min(low, await ev(H, () => window.__frontline.G.units.find((u) => u.remote).health)); }
  const mine = await ev(C, () => ({ hp: window.__frontline.G.player.health, alive: window.__frontline.G.player.alive, left: window.__frontline.G.player.grenades }));
  check('B2b the host sets it off and the joiner is hurt', blast === 1 && low < 60 && mine.hp < 60 && mine.left === 1, { blast, low, mine });
}

{ // B3, and that the host still believes honest hits (B7, B9)
  const { H, C, run } = await room('tdm', 'yard');
  const place = async (gap) => { await run(20);
    for (let i = 0; i < 40 && (await ev(H, () => window.__frontline.G.state)) !== 'playing'; i++) await run(20); // the joiner faces the host's player across `gap` metres of open ground, on both pages
    const c = await ev(H, () => { const F = window.__frontline, G = F.G, ph = F.physics, b = G.world.bounds; for (let x = b.minX + 6; x < b.maxX - 6; x++) for (let z = b.minZ + 6; z < b.maxZ - 6; z++) if (!ph.blocked(x, z, 5, -0.44, 6) && !ph.supportHeight(x, z, 4, 8)) return { x, z }; });
    await ev(H, (a) => { const G = window.__frontline.G, P = G.player; Object.assign(P, { x: a.x, y: 0, z: a.z - a.gap, health: 100, protectUntil: 0 }); for (const b of G.bots) b.dummy = true; }, { ...c, gap });
    await ev(C, (a) => Object.assign(window.__frontline.G.player, { x: a.x, y: 0, z: a.z, yaw: 0, pitch: 0, vx: 0, vz: 0 }), { ...c, gap }); await run(30);
  };
  const hostHp = () => ev(H, () => window.__frontline.G.player.health), prot = () => ev(H, () => { const G = window.__frontline.G, u = G.units.find((q) => q.remote); return u.protectUntil > G.now; });
  await place(4); await ev(H, () => { const G = window.__frontline.G; G.units.find((q) => q.remote).protectUntil = G.now + 60; });
  const before = await prot(); await ev(C, () => { const F = window.__frontline; F.G.player.pitch = -0.06; F.input.fire = true; }); await run(12); await ev(C, () => { window.__frontline.input.fire = false; }); await run(20);
  check('B3 a joiner who shoots loses spawn protection on the host', before && !(await prot()), before);
  check('a joiner\'s shots still hurt the host', (await hostHp()) < 100, await hostHp());
  await place(1.4); await ev(C, () => { const F = window.__frontline; F.giveWeapons(['m4', 'usp', 'knife'], 'knife'); }); await run(60); await ev(C, () => { const F = window.__frontline; F.input.h.onMouseDown(0); }); await run(30);
  check('a joiner\'s knife still hits', (await hostHp()) < 100, [await hostHp(), await ev(C, () => { const G = window.__frontline.G, P = G.player; return { w: P.weapons[P.slot], a: P.alive, s: G.state, u: G.units.map((u) => [u.x - P.x, u.z - P.z, u.alive, u.team, u.protectUntil > G.now].join()) }; })]);
  await place(4); const g = await ev(C, () => { const F = window.__frontline, P = F.G.player; P.pitch = -0.9; const n = P.grenades; for (const t of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(t, { code: 'KeyG' })); window.__step(1); return { had: n, left: P.grenades }; });
  let seen = 0; for (let i = 0; i < 10 && !seen; i++) { await run(4); seen = await ev(H, () => window.__frontline.grenades.length); } await run(200);
  check('a joiner\'s frag lands on the host and hurts', g.left === g.had - 1 && seen === 1 && (await hostHp()) < 100, { g, seen, hp: await hostHp(), st: await ev(H, () => [window.__frontline.G.state, window.__frontline.G.player.x, window.__frontline.G.player.z]) });
}

check('no page errors', !errors.length, errors.slice(0, 3));
console.log(JSON.stringify(out)); console.log(fail.length ? 'FAILED: ' + fail.join(', ') : 'ALL OK review-combat-mp');
process.exitCode = fail.length ? 1 : 0;
await browser.close(); process.exit(process.exitCode);
