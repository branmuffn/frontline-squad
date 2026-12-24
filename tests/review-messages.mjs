// Odd or broken messages from another player (deep review, 2026-12). Real game pages joined with manual codes (no broker);
// one side sends messages the game itself never would, straight down its link, and the other side must stay whole:
//  - DR-D1: text sent as a number (ping, kills, points, lives) or as a name never becomes page content on a joiner
//  - DR-D2: driving data that isn't numbers never reaches the vehicle (the host's picture stopped)
//  - DR-D3: whatever a host claims at match end, a joiner's Career totals survive the next load
//  - DR-D4: a repeated hello never adds a second soldier
//  - DR-D5: text as a position is ignored
//  - DR-D6: hits come no faster than the gun can fire, with room for 3 s of them arriving at once after a lag spike
//  - DR-D7: a connection that never says hello can't chat or vote, and doesn't keep its seat
//  - DR-D8: the host passes on only a grenade's own numbers
//  - DR-D9: a life's worth of claymores
//  - DR-D10: a made-up gun or huge counts from the host don't stop a joiner's picture
// The honest side of every rule is checked too: normal play must never be refused. The pure rules: tests/guard.mjs (node).
// usage: node tests/review-messages.mjs        (FPS_LOOPBACK=1 to connect over 127.0.0.1, see README)
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const THREE = fs.readFileSync(path.join(HERE, 'three.min.js'), 'utf8');
// __step answers how many frames threw (a frame that throws is a frozen picture)
const INIT = `window.__rafq=[];window.__t=0;window.requestAnimationFrame=function(f){window.__rafq.push(f);return window.__rafq.length;};
window.__step=function(n,dtms){dtms=dtms||16.6667;let bad=0;for(let i=0;i<n;i++){window.__t+=dtms;const q=window.__rafq;window.__rafq=[];for(const f of q){try{f(window.__t);}catch(e){bad++;window.__lastErr=e.message;}}}return bad;};
performance.now=function(){return window.__t;}; window.__NET_OPTS={nostun:true,nobroker:true,loopback:${process.env.FPS_LOOPBACK === '1'}};`;
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-features=WebRtcHideLocalIpsWithMdns', '--allow-loopback-in-peer-connection'] });
const html = fs.readFileSync(path.join(HERE, '../dist-standalone/frontline_solo_ops.html'), 'utf8');
const out = {}, fail = [];
const check = (id, ok, info) => { out[id] = ok ? 'ok' : 'FAIL ' + JSON.stringify(info); if (!ok) fail.push(id); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ev = (p, f, a) => p.evaluate(f, a);
async function mk() {
  const page = await browser.newPage({ viewport: { width: 320, height: 240 } });
  await page.route('**/three.min.js', (r) => r.fulfill({ contentType: 'application/javascript', body: THREE }));
  await page.route('http://game.local/', (r) => r.fulfill({ contentType: 'text/html', body: html }));
  await page.addInitScript(INIT);
  await page.goto('http://game.local/');
  await page.waitForFunction(() => window.__frontline && window.__frontline.ready, null, { timeout: 30000, polling: 50 });
  await ev(page, () => { const r = window.__frontline.G.renderer; r.clear = () => {}; r.clearDepth = () => {}; r.render = (s, c) => { s.updateMatrixWorld(); if (c && !c.parent) c.updateMatrixWorld(); }; window.__frontline.input.freeLook = true; });
  return page;
}
async function join(H, name) {
  const C = await mk(), invite = await ev(H, () => window.__frontline.net.hostInvite());
  const reply = await ev(C, (a) => window.__frontline.net.joinManual(a[0], a[1]), [name, invite]);
  await ev(H, (r) => window.__frontline.net.hostAccept(r), reply);
  for (let i = 0; i < 60 && !(await ev(C, () => !!window.__frontline.net.session.link)); i++) await sleep(50);
  await ev(C, () => window.__frontline.net.setReady(true)); await sleep(60);
  return C;
}
// a room with a match running (or still in the lobby); vehicles: the host's setting on both pages (each page builds them)
async function room(cfg, names = ['BRAVO'], lobby = false) {
  cfg = { difficulty: 'normal', count: 3, sameTeam: false, ...cfg };
  const H = await mk(); await ev(H, (c) => window.__frontline.net.hostOpen('ALPHA', c), cfg);
  const Cs = []; for (const n of names) Cs.push(await join(H, n));
  const all = [H, ...Cs];
  const run = async (frames) => { const bad = all.map(() => 0); for (let i = 0; i < frames; i += 2) { for (let k = 0; k < all.length; k++) bad[k] += await ev(all[k], () => window.__step(2)); if (i % 10 === 0) await sleep(3); } return bad; };
  const close = async () => { for (const p of all) await p.close(); };
  if (!lobby) {
    for (let i = 0; i < 100 && !(await ev(H, () => window.__frontline.net.canStart())); i++) await sleep(50);
    await ev(H, () => window.__frontline.net.hostStart());
    for (const C of Cs) for (let i = 0; i < 40 && (await ev(C, () => window.__frontline.G.state)) !== 'deploy'; i++) await sleep(50);
    await ev(H, () => { window.__frontline.G.match.rules = { passive: true }; }); // bots hold fire
    await run(240);
  }
  return { H, C: Cs[0], Cs, run, close };
}
// raw text down the ordered channel: what a changed game can put on the wire (1e999 reads back as Infinity)
const fromJoiner = async (C, ...msgs) => { await ev(C, (l) => { for (const s of l) window.__frontline.net.session.link._sendRel(s); }, msgs.map((m) => (typeof m === 'string' ? m : JSON.stringify(m)))); await sleep(120); };
const fromHost = async (H, ...msgs) => { await ev(H, (l) => { for (const s of l) for (const r of window.__frontline.net.session.remotes) r.link._sendRel(s); }, msgs.map((m) => (typeof m === 'string' ? m : JSON.stringify(m)))); await sleep(120); };

// a joiner's Career (DR-D3): set known totals, read back what is saved after the match
const CAREER = { kills: 4321, deaths: 1234, bestStreak: 17, tdm: 25, wave: 12, survival: 9000 };
const setCareer = (C) => ev(C, (w) => { const p = window.__frontline.G.profile; Object.assign(p.career, { kills: w.kills, deaths: w.deaths, bestStreak: w.bestStreak }); p.best.tdm = w.tdm; p.best.wave = w.wave; p.best.survival.normal = w.survival; }, CAREER);
const savedCareer = (C) => ev(C, () => { const p = JSON.parse(localStorage.getItem('frontline_solo_ops_v2')); return { kills: p.career.kills, deaths: p.career.deaths, bestStreak: p.career.bestStreak, tdm: p.best.tdm, wave: p.best.wave, survival: p.best.survival.normal }; });
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ---- DR-D1: what the host sends is shown as numbers and plain text ----
const X = '<img src="x" class="odd">'; // stands in for page code; it must never become an element
const odd = (C, id) => ev(C, (i) => document.getElementById(i).querySelectorAll('.odd').length, id);
{
  const { H, C, run, close } = await room({ mode: 'tdm', map: 'yard' });
  const before = await ev(C, () => { const G = window.__frontline.G; return { n: G.now, hid: G.units.find((u) => u.proxy).hid, uid: window.__frontline.net.session.uid }; });
  const board = () => ev(C, () => { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Tab' })); window.__step(40); return document.getElementById('board').textContent; });
  await fromHost(H, { t: 'sn', n: before.n, u: [[before.hid, 1, 0, 1, 0, 0, 0, 0, 9, X, X, X, 0, 0], [before.uid, 1, 0, 1, 0, 0, 0, 0, 9, 100, X, X, 0, 0]], m: { time: X, ts: [X, X], pts: X, wave: X, round: X, rem: X, lives: X, insta: X, dbl: X, kt: X } }, { t: 'stk', n: X });
  await board(); check('DR-D1: scoreboard, text as kills / deaths / team score / streak', (await odd(C, 'board')) === 0 && (await odd(C, 'score')) === 0);
  // an honest host's numbers still arrive
  await ev(H, () => { const G = window.__frontline.G; G.match.teamScores = [4, 7]; G.units.find((u) => u.remote).kills = 6; }); await run(40); await sleep(50); await run(10);
  const s = await ev(C, () => { const G = window.__frontline.G; return { ts: G.match.teamScores, k: G.player.kills }; });
  check('DR-D1: real scores still arrive', s.ts.join() === '4,7' && s.k === 6, s);
  // match end: the end screen
  await setCareer(C);
  await fromHost(H, { t: 'sn', n: before.n + 1, u: [[before.hid, 1, 0, 1, 0, 0, 0, 0, 9, 100, X, X, 0, 0], [before.uid, 1, 0, 1, 0, 0, 0, 0, 9, 100, X, X, 0, 0]] }, { t: 'end', reason: 'time', m: { time: 0, ts: [X, X], pts: X, wave: X, round: X, rem: X, lives: X } });
  check('DR-D1: end screen', (await ev(C, () => window.__frontline.G.state)) === 'ended' && (await odd(C, 'end')) === 0, await ev(C, () => window.__frontline.G.state));
  const c1 = await savedCareer(C); check('DR-D3: text as the counts at match end: saved Career stays whole', same(c1, CAREER), c1);
  await close();
}
{ // Zombies: the "Hold E to revive NAME" line, with a name from the host's player list
  const { H, C, close } = await room({ mode: 'zombies', map: 'yard' });
  const me = await ev(C, () => { const G = window.__frontline.G; return { n: G.now, uid: window.__frontline.net.session.uid, x: G.player.x, y: G.player.y, z: G.player.z }; });
  const unit = (n) => ({ t: 'ro', u: [{ id: me.uid, n: 'BRAVO', tm: 0 }, { id: 9001, n, tm: 0, l: {}, w: 'usp', hp: 100, hu: 1, sy: 'soldier' }] });
  const line = async (name) => {
    await fromHost(H, unit(name));
    return ev(C, () => { const G = window.__frontline.G; let t = ''; for (let i = 0; i < 30 && !/revive/.test(t); i++) { const u = G.units.find((q) => q.hid === 9001); Object.assign(u, { alive: true, x: G.player.x + 1, y: G.player.y, z: G.player.z, downed: G.now + 20, buf: [] }); G.match.hook.clientUpdate(0.016); t = document.getElementById('prompt').textContent; } return t; });
  };
  const t = await line(X);
  check('DR-D1: Zombies revive line, page code as a name', /revive/.test(t) && (await odd(C, 'prompt')) === 0, t);
  await close();
}

// ---- DR-D2: a joiner's driving data ----
{
  const { H, C, run, close } = await room({ mode: 'tdm', map: 'gorge', vehicles: true, count: 0 });
  await ev(C, () => { const F = window.__frontline, P = F.G.player, v = F.vehicles[0]; P.x = v.x + 2.6; P.z = v.z; P.y = v.y; }); await run(20);
  await ev(C, () => { const F = window.__frontline, P = F.G.player, v = F.vehicles[0]; F.net.session.link.send({ t: 'ven', i: v.vid, s: 0, x: P.x, z: P.z }); }); await sleep(60); await run(20);
  const car = () => ev(H, () => { const v = window.__frontline.vehicles[0], u = v.seats[0]; return { driver: !!(u && u.remote), x: v.x, z: v.z, ok: [v.x, v.y, v.z, v.yaw, v.pitch, v.roll, v.speed, v.gunYaw, v.gunPitch].every(Number.isFinite) }; });
  const a = await car();
  await ev(C, () => { window.__frontline.input.keys.KeyW = true; }); await run(100); await ev(C, () => { window.__frontline.input.keys.KeyW = false; }); await run(20);
  const b = await car(), mine = await ev(C, () => { const v = window.__frontline.vehicles[0]; return [v.x, v.z]; });
  check('DR-D2: honest driving still reaches the host', b.driver && Math.hypot(b.x - a.x, b.z - a.z) > 2 && Math.hypot(b.x - mine[0], b.z - mine[1]) < 1.5, { a, b, mine });
  // the joiner's own stream off, so the odd message is the newest one the host has
  await ev(C, () => { const L = window.__frontline.net.session.link; L.sendFast = () => {}; }); await run(4);
  let bad = 0;
  for (const v of ['"x",0,0,0,0,0,0,0,0,0,0', '1e999,0,0,0,0,0,0,0,0,0,0', '1e300,0,0,0,0,0,0,0,0,0,0', '0,0,0', '0,0,0,0,0,0,null,0,0,0,0']) {
    const q = await ev(H, () => { const u = window.__frontline.G.units.find((x) => x.remote); return [u.rec.seq, window.__frontline.G.now, u.x, u.y, u.z, window.__frontline.vehicles[0].vid]; });
    await fromJoiner(C, `{"t":"st","q":${q[0]},"n":${q[1]},"x":${q[2]},"y":${q[3]},"z":${q[4]},"yaw":0,"p":0,"c":0,"ms":0,"f":8,"w":0,"v":[${q[5]},${v}]}`);
    bad += await ev(H, () => window.__step(20));
  }
  const c = await car();
  check('DR-D2: odd driving data is ignored: the vehicle keeps real numbers and every host frame draws', bad === 0 && c.ok && Math.hypot(c.x - b.x, c.z - b.z) < 3, { bad, c });
  // DR-D3, the honest side: 30 kills, 4 deaths and a streak of 21, counted by the host, are saved in full
  await setCareer(C); await ev(H, () => { const G = window.__frontline.G, u = G.units.find((q) => q.remote); u.kills = 30; u.deaths = 4; G.mp.toRemote(u, { t: 'stk', n: 21 }); });
  await run(40); await sleep(60); await run(10); await ev(H, () => window.__frontline.net.session.hostEnded('time')); await sleep(120);
  const c2 = await savedCareer(C); check('DR-D3: an honest match still counts in full', same(c2, { ...CAREER, kills: 4351, deaths: 1238, bestStreak: 21, tdm: 30 }), c2);
  await close();
}

// ---- DR-D4, DR-D5, DR-D6, DR-D8, DR-D9: one Team Deathmatch room, a host and two joiners ----
{
  const { H, C, Cs, run, close } = await room({ mode: 'tdm', map: 'yard' }, ['BRAVO', 'CHARLIE']);
  // ---- DR-D5: text or a missing number as a position ----
  {
    const at = () => ev(H, () => { const F = window.__frontline, u = F.G.units.find((x) => x.name === 'BRAVO'); return { p: [u.x, u.y, u.z, u.yaw, u.aimPitch, u.moveSpeed], seq: u.rec.seq, n: F.G.now }; });
    const mine = () => ev(C, () => { const P = window.__frontline.G.player; return [P.x, P.z]; });
    await run(20); const a = await at(), me = await mine();
    check('DR-D5: an honest position still arrives', Math.hypot(a.p[0] - me[0], a.p[2] - me[1]) < 0.3, { a, me });
    await ev(C, () => { const L = window.__frontline.net.session.link; window.__sf = L.sendFast; L.sendFast = () => {}; });
    let ok = true;
    for (const [k, v] of [['x', '"a"'], ['z', 'null'], ['y', '1e999'], ['yaw', '"b"'], ['ms', '{}'], ['n', '"c"'], ['x', '1e300']]) {
      const q = await at(), st = { t: 'st', q: q.seq, n: q.n + 0.01, x: q.p[0], y: q.p[1], z: q.p[2], yaw: 0, p: 0, c: 0, ms: 0, f: 8, w: 0 };
      await fromJoiner(C, JSON.stringify({ ...st, [k]: '@' }).replace('"@"', v)); await ev(H, () => window.__step(8));
      const b = await at(); if (!b.p.every(Number.isFinite) || Math.hypot(b.p[0] - a.p[0], b.p[2] - a.p[2]) > 1) ok = [k, v, b.p.map(String)];
    }
    check('DR-D5: odd positions are ignored', ok === true, ok);
    await ev(C, () => { window.__frontline.net.session.link.sendFast = window.__sf; }); await run(20);
  }
  // ---- DR-D6: the pace of hits ----
  {
    const setBot = () => ev(H, () => { const G = window.__frontline.G, me = G.units.find((u) => u.name === 'BRAVO'), b = G.bots.find((q) => q.team !== me.team); Object.assign(b, { health: 60000, maxHealth: 60000, protectUntil: 0, alive: true }); return b.id; });
    const id = await setBot(), later = async () => { for (let i = 0; i < 12; i++) { await ev(H, () => window.__step(10, 100)); await ev(C, () => window.__frontline.net.session.link.send({ t: 'pi', c: 1 })); await sleep(15); } }; // 12 s on the host's clock: no hits, the joiner still heard every second
    // real shots: BRAVO holds the trigger on an enemy 3 m away while the ordered line is held up for 3 s, then all of it arrives at once
    await ev(C, () => { const G = window.__frontline.G, L = window.__frontline.net.session.link, o = L._sendRel; window.__sent = 0; window.__held = null;
      L._sendRel = (s) => { const m = JSON.parse(s); if (m.t === 'hit') window.__sent += m.a; if (window.__held) window.__held.push(s); else o(s); }; window.__flush = () => { const h = window.__held; window.__held = null; for (const s of h) o(s); };
      G.match.rules = { infAmmo: true }; });
    const aim = async (frames) => { for (let i = 0; i < frames; i++) {
      const p = await ev(H, (i2) => { const G = window.__frontline.G, me = G.units.find((u) => u.name === 'BRAVO'), b = G.units.find((u) => u.id === i2); const hold = () => Object.assign(b, { x: me.x - Math.sin(me.yaw) * 3, y: me.y, z: me.z - Math.cos(me.yaw) * 3, vx: 0, vz: 0 }); hold(); window.__step(2); hold(); return [b.x, b.y, b.z]; }, id);
      await ev(C, (a) => { const F = window.__frontline, G = F.G, u = G.units.find((q) => q.hid === a[0]), P = G.player; Object.assign(u, { x: a[1][0], y: a[1][1], z: a[1][2], buf: [], alive: true, protectUntil: 0 }); P.pitch = -0.1; F.input.fire = true; window.__step(2); }, [id, p]);
      if (i % 10 === 0) await sleep(2);
    } };
    for (let i = 0; i < 40 && !(await ev(C, () => { const G = window.__frontline.G; return G.state === 'playing' && G.player.alive; })); i++) await run(20); // a bot may just have killed BRAVO
    // face a way with 3.5 m of open ground, wherever BRAVO spawned (a wall there: no shot could land); alive, unhurt
    await ev(C, () => { const F = window.__frontline, P = F.G.player; for (let k = 0; k < 24; k++) { const y = P.yaw + k * Math.PI / 12, dx = -Math.sin(y), dz = -Math.cos(y);
      if ([0.4, 1, 1.6].every((h) => F.physics.losClear(P.x, P.y + h, P.z, P.x + dx * 3.6, P.y + h, P.z + dz * 3.6))) { P.yaw = y; break; } } });
    await ev(H, () => { const G = window.__frontline.G, me = G.units.find((u) => u.name === 'BRAVO'); me.health = me.maxHealth = 60000; for (const b of G.bots) b.protectUntil = 0; }); await run(20);
    await aim(30); await ev(C, () => { window.__held = []; }); await aim(90); await ev(C, () => window.__flush()); await sleep(100); await aim(30);
    await ev(C, () => { window.__frontline.input.fire = false; window.__frontline.G.match.rules = null; }); await sleep(150);
    const sent = await ev(C, () => window.__sent), took = 60000 - await ev(H, (i) => window.__frontline.G.units.find((u) => u.id === i).health, id);
    check('DR-D6: real M4 fire, 3 s of hits arriving at once: every hit counts', sent > 600 && Math.abs(sent - took) < 1, { sent, took });
    // a flood: 60 Barrett hits in one instant on that same enemy
    await later(); await setBot();
    const hit = (w, a, n) => Array.from({ length: n }, () => ({ t: 'hit', id, a, w, z: 'body', h: false, m: false, d: 3 })), hp = () => ev(H, (i) => window.__frontline.G.units.find((u) => u.id === i).health, id);
    await fromJoiner(C, ...hit('barrett', 110, 60)); let left = await hp();
    check('DR-D6: 60 Barrett hits in one instant: only a few seconds of fire count', 60000 - left >= 6 * 110 && 60000 - left <= 9 * 110, 60000 - left);
    // the rail gun goes through everyone in line, so it counts only once the host handed one over
    await later(); await setBot(); await fromJoiner(C, ...hit('rail', 160, 3)); left = await hp();
    check('DR-D6: rail gun hits from someone who never picked one up are ignored', left === 60000, 60000 - left);
    const k = await ev(H, () => { const F = window.__frontline, u = F.G.units.find((q) => q.name === 'BRAVO'); F.worldprops.dropWeapon('rail', u.x + 0.5, u.y, u.z, null, true); return F.worldprops.drops.at(-1).key; });
    await fromJoiner(C, { t: 'take', k }, ...hit('rail', 160, 16)); left = await hp();
    check('DR-D6: after picking one up, a slug through 16 enemies counts in full', 60000 - left === 16 * 160, 60000 - left);
  }
  // ---- DR-D8: what the host passes on ----
  {
    const C2 = Cs[1]; await ev(H, () => window.__step(20, 100)); await run(20);
    await ev(H, () => { const r = window.__frontline.net.session.remotes.find((q) => q.name === 'CHARLIE'), o = r.link._sendRel; window.__out = []; r.link._sendRel = (s) => { if (/"t":"(gr|rk)"/.test(s)) window.__out.push(s); o(s); }; });
    await ev(C2, () => { window.__n0 = window.__frontline.grenades.length; });
    const p = await ev(H, () => { const u = window.__frontline.G.units.find((q) => q.name === 'BRAVO'); return [u.x, u.y + 1.5, u.z]; });
    await fromJoiner(C, { t: 'gr', o: 0, a: [...p, 1, 2, 0, 2.5, 'y'.repeat(50000)], k: 'smoke', more: 'x'.repeat(50000) }); await sleep(60);
    const s = await ev(H, () => window.__out), n = await ev(C2, () => window.__frontline.grenades.length - window.__n0);
    check('DR-D8: a grenade is passed on without the extra data, and still seen by the others', s.length === 1 && s[0].length < 300 && n === 1, { sizes: s.map((q) => q.length), n });
  }
  // ---- DR-D9: claymores ----
  {
    await ev(H, () => { const G = window.__frontline.G; G.mp.spawnRemote(G.units.find((u) => u.name === 'BRAVO'), G.mp.cb.pickSpawn(G.units.find((u) => u.name === 'BRAVO'))); }); await run(40);
    await ev(H, () => { const m = window.__frontline.G.mp, o = m.bcast; window.__clays = 0; m.bcast = (q) => { if (q.t === 'cl' && q.p) window.__clays++; o(q); }; });
    const real = await ev(C, () => { const F = window.__frontline, P = F.G.player; F.G.profile.loadout.equip = 'claymore'; P.equip = 'claymore'; P.equipLeft = 1; P.grounded = true; const L = F.net.session.link, o = L.send; let n = 0; L.send = (m) => { if (m.t === 'clay') n++; return o.call(L, m); }; window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyV' })); L.send = o; return n; });
    await sleep(120); const one = await ev(H, () => window.__clays);
    check('DR-D9: your own claymore is set', real === 1 && one === 1, { real, one });
    const p = await ev(H, () => { const u = window.__frontline.G.units.find((q) => q.name === 'BRAVO'); return [u.x, u.y, u.z, 0]; });
    await fromJoiner(C, ...Array.from({ length: 12 }, () => ({ t: 'clay', p })));
    const all = await ev(H, () => window.__clays); check('DR-D9: twelve more in the same life are not', all <= 2, all);
  }
  // ---- DR-D4: hello again and again ----
  {
    const n = () => ev(H, () => window.__frontline.G.units.length), a = await n(), id = await ev(H, () => window.__frontline.G.units.find((u) => u.name === 'BRAVO').id);
    await fromJoiner(C, ...Array.from({ length: 5 }, () => ({ t: 'hello', name: 'BRAVO', v: 2, k: {}, dev: 'pc', ack: 1 }))); await run(20);
    const b = await n(), same = await ev(H, (i) => { const r = window.__frontline.net.session.remotes.find((q) => q.name === 'BRAVO'); return !!r && !!r.unit && r.unit.id === i; }, id);
    check('DR-D4: hello five more times: no extra soldiers, the player keeps their own', b === a && same, { a, b, same });
  }
  await close();
}

// ---- the lobby: DR-D1 (the player list), DR-D7 (a connection that never says hello) ----
{
  const { H, C, close } = await room({ mode: 'tdm', map: 'yard' }, ['BRAVO'], true);
  // DR-D1
  await fromHost(H, { t: 'lobby', p: [{ name: 'ALPHA', slot: 0, host: true, ready: true }, { name: 'BRAVO', slot: 1, ping: X }], cfg: { mode: 'ffa', map: 'yard', count: 3 } });
  check('DR-D1: lobby list, text as a ping', (await odd(C, 'mpPlayers')) === 0 && (await ev(C, () => document.getElementById('mpPlayers').textContent.includes('BRAVO'))));
  await fromHost(H, { t: 'lobby', p: [{ name: 'ALPHA', slot: 0, host: true, ready: true }, { name: 'BRAVO', slot: 1, ping: 42 }], cfg: { mode: 'ffa', map: 'yard', count: 3 } });
  check('DR-D1: a real ping still shows', await ev(C, () => /42 ms/.test(document.getElementById('mpPlayers').textContent)));
  // DR-D7
  const Z = await mk(), invite = await ev(H, () => window.__frontline.net.hostInvite());
  await ev(Z, () => { const js = JSON.stringify; JSON.stringify = function (o, ...a) { return o && o.t === 'hello' ? '{"t":"x"}' : js.call(JSON, o, ...a); }; }); // its hello never goes out
  const reply = await ev(Z, (c) => window.__frontline.net.joinManual('ZED', c), invite); await ev(H, (r) => window.__frontline.net.hostAccept(r), reply);
  for (let i = 0; i < 60 && !(await ev(Z, () => !!window.__frontline.net.session.link)); i++) await sleep(50);
  const links = () => ev(H, () => window.__frontline.net.session.remotes.map((r) => r.hello)), log = (p) => ev(p, () => document.getElementById('mpChatLog').textContent);
  await fromJoiner(Z, { t: 'chat', m: 'not in the list' }); await ev(H, () => window.__step(60)); await fromJoiner(Z, { t: 'chat', m: '/votekick BRAVO' });
  const l = [await log(H), await log(C)];
  check('DR-D7: no chat and no votes from a connection that never said hello', (await links()).join() === 'true,false' && !l.some((t) => /not in the list|vote/.test(t)), l);
  await fromJoiner(C, { t: 'chat', m: 'hi from bravo' });
  check('DR-D7: a player who joined normally chats as before', /BRAVO hi from bravo/.test(await log(H)));
  // the host's one-second check gives the seat back; here the clock on that link is put 30 s back instead of waiting
  await ev(H, () => { for (const r of window.__frontline.net.session.remotes) if (r.at) r.at -= 30000; }); await sleep(2300);
  const early = await links(); // ... but not while the host has only just come (back) to the page
  await ev(H, () => { const o = Date.now; Date.now = () => o() + 20000; for (const r of window.__frontline.net.session.remotes) r.link.heard = Date.now(); }); await sleep(2300);
  check('DR-D7: its seat is free again after a while, the others stay', (await links()).join() === 'true', { early, now: await links() });
  await Z.close(); await close();
}

// ---- DR-D10: guns and counts from the host ----
{
  const { H, C, run, close } = await room({ mode: 'survival', map: 'yard' });
  await ev(H, () => { for (const u of window.__frontline.G.units) u.health = u.maxHealth = 1e6; });
  const me = () => ev(C, () => { const P = window.__frontline.G.player; return { guns: P.weapons.join(), ammo: P.ammo[P.weapons[P.slot]], nades: P.grenades, icons: document.getElementById('nades').querySelectorAll('.nade').length }; });
  const a = await me();
  await fromHost(H, { t: 'give', id: 'nope', ammo: { mag: 1, res: 1 }, drop: 1 }, { t: 'give', id: '__proto__', drop: 1 }, { t: 'resupply', g: 1e300 }, { t: 'resupply', g: 3e5 });
  let bad = await ev(C, () => window.__step(20)); const b = await me();
  check('DR-D10: a gun that does not exist and huge grenade counts: every frame draws', bad === 0 && b.guns === a.guns && b.nades === 3 && b.icons === 3, { bad, a, b });
  const n = await ev(C, () => window.__frontline.G.now);
  await fromHost(H, { t: 'sn', n, u: [], m: { time: 0, ts: [0, 0], pts: 1, wave: 1, rem: 1, lives: 3e5, ws: 'fighting' } });
  const icons = await ev(C, () => { const bad2 = window.__step(1); return [bad2, document.getElementById('scSub').querySelectorAll('.life').length]; });
  check('DR-D10: a huge number of lives', icons[0] === 0 && icons[1] <= 99, icons);
  await fromHost(H, { t: 'give', id: 'ak47', ammo: { mag: 'x', res: null }, drop: 1 }, { t: 'give', id: 'l96', drop: 1 }); bad = await ev(C, () => window.__step(20));
  await fromHost(H, { t: 'give', id: 'scarh', ammo: { mag: 11, res: 37 }, drop: 1 }); bad += await ev(C, () => window.__step(20)); const c = await me();
  check('DR-D10: a gun with odd ammo is harmless, and a real one arrives with its ammo', bad === 0 && /scarh/.test(c.guns) && c.ammo.mag === 11 && c.ammo.res === 37, { bad, c });
  // DR-D3: endless counts at the end of a Survival run
  await setCareer(C); const q = await ev(C, () => ({ n: window.__frontline.G.now, uid: window.__frontline.net.session.uid }));
  await fromHost(H, `{"t":"sn","n":${q.n},"u":[[${q.uid},0,0,0,0,0,0,0,9,100,1e999,1e999,0,0]]}`, '{"t":"stk","n":1e999}', '{"t":"end","reason":"time","m":{"time":0,"ts":[0,0],"pts":1e999,"wave":1e999,"round":0,"rem":0,"lives":0}}');
  const c3 = await savedCareer(C); check('DR-D3: endless counts after a Survival run: saved Career stays whole', same(c3, CAREER), c3);
  await close();
}

await browser.close();
console.log(JSON.stringify(out, null, 1));
console.log(fail.length ? 'FAILED: ' + fail.join(', ') : 'ALL OK review-messages');
process.exitCode = fail.length ? 1 : 0;
