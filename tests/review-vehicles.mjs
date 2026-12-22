// Deep review 2026-12-22 (DR-B..., DR-F...): vehicles. Bot drivers and gunners, getting in and out, wrecks, engine sound.
// The on-foot half is tests/review-combat.mjs. usage: node tests/review-vehicles.mjs
import { open } from './harness.mjs';
const NAME = 'review-vehicles';
const failed = [], check = (id, ok, info) => { console.log(ok ? 'ok  ' : 'FAIL', id, JSON.stringify(info)); if (!ok) failed.push(id); };
const { browser, page, errors } = await open({ stub: true, w: 320, h: 240 });
await page.evaluate(() => {
  const F = window.__frontline, G = F.G, ph = F.physics, W = window; F.input.freeLook = true;
  const base = JSON.stringify([G.profile.loadout, G.profile.lobby]);
  // a fresh match with the default gear, plus the overrides: go({ mode, map, count }, { grenade: 'smoke' }, { vehicles: true }, { god: true })
  W.go = (c, gear, lobby, sandbox, n = 60) => {
    const [a, b] = JSON.parse(base); Object.assign(G.profile.loadout, a, gear); Object.assign(G.profile.lobby, b, lobby); Object.assign(G.profile.lobby.sandbox, sandbox);
    F.input.fire = false; F.deploy({ mode: 'sandbox', map: 'yard', skill: 5, count: 0, power: false, ...c }); G.deployUntil = 0; W.__step(n); // straight past the 3 s countdown
    return G.player;
  };
  W.key = (code, up) => W.dispatchEvent(new KeyboardEvent(up ? 'keyup' : 'keydown', { code }));
  W.tap = (code) => { W.key(code); W.key(code, true); };
  W.r2 = (v) => Math.round(v * 100) / 100;
  W.put = (u, x, y, z, yaw = 0) => Object.assign(u, { x, y, z, yaw, pitch: 0, vx: 0, vz: 0, vy: 0, grounded: true, protectUntil: 0 });
  // a flat open place with nothing within R metres
  const spots = {}; W.clear = (R) => (spots[G.match.map + R] = spots[G.match.map + R] || find(R));
  const find = (R) => { const b = G.world.bounds;
    for (let x = b.minX + R + 1; x < b.maxX - R; x++) for (let z = b.minZ + R + 1; z < b.maxZ - R; z++) {
      if (ph.blocked(x, z, R, -0.44, 6)) continue;
      let ok = true; for (let a = 0; a < 6.28 && ok; a += 0.4) for (let r = 0; r <= R; r++) if (ph.supportHeight(x + Math.cos(a) * r, z + Math.sin(a) * r, 0.3, 8) > 0.02) { ok = false; break; }
      if (ok) return { x, z };
    } return null; };
  // an extra wall on the (cached) map; unwall() takes them all out again
  const extra = []; const hash = () => ph.buildHash(G.world);
  W.wall = (minX, maxX, minY, maxY, minZ, maxZ) => { const c = { minX, maxX, minY, maxY, minZ, maxZ, mat: 'concrete' }; extra.push(c); G.world.colliders.push(c); hash(); return c; };
  W.unwall = () => { G.world.colliders = G.world.colliders.filter((c) => !extra.includes(c)); extra.length = 0; hash(); };
});
// a match with vehicles on: ride(type, cfg) also puts you in the driver's seat of one standing in the open
await page.evaluate(() => {
  const W = window, F = W.__frontline;
  W.V = (type) => F.vehicles.find((v) => v.type === type);
  W.park = (v, x, z, y = 0, yaw = 0) => { Object.assign(v, { x, y, z, yaw, vx: 0, vz: 0, vy: 0, speed: 0, steer: 0 }); W.__step(1); };
  W.ride = (type, cfg, gear, sandbox) => { const P = W.go({ map: 'radar', ...cfg }, gear, { vehicles: true }, sandbox), v = W.V(type), c = W.clear(7); W.park(v, c.x, c.z); W.put(P, c.x + v.spec.hw + 0.8, 0, c.z); W.__step(1); W.tap('KeyE'); W.__step(2); return { P, v, c, in: P.vehicle === v }; };
});

{ // B3: a mounted gun ends spawn protection too
  const r = await page.evaluate(() => { const F = window.__frontline, G = F.G, P = go({ map: 'radar', count: 1, skill: 9 }, {}, { vehicles: true }, { god: true }), v = V('jeep'), b = G.bots[0], c = clear(8); park(v, c.x, c.z); F.enterVehicle(b, v, 1);
    b.protectUntil = 1e9; const n = G.mgShots || 0; for (let i = 0; i < 400 && (G.mgShots || 0) === n; i++) { put(P, c.x, 0, c.z - 7); __step(1); } return { fired: (G.mgShots || 0) > n, protected: b.protectUntil > G.now }; });
  check('B3 a jeep gunner who fires loses spawn protection', r.fired && !r.protected, r);
}

{ // B7: a driver can still be stabbed (their own vehicle is no wall)
  const r = await page.evaluate(() => { const F = window.__frontline, G = F.G, P = go({ map: 'radar', count: 1 }, {}, { vehicles: true }), v = V('jeep'), b = G.bots[0], c = clear(7); park(v, c.x, c.z); F.enterVehicle(b, v, 0); b.vRoute = null; __step(2);
    tap('Digit3'); __step(60); b.health = 100; b.protectUntil = 0; put(P, b.x - 1.4, 0, b.z, -Math.PI / 2); __step(1); F.input.h.onMouseDown(0); __step(15); return { inJeep: b.vehicle === v || !b.alive, hp: r2(b.health) }; });
  check('B7 a jeep driver can still be stabbed', r.inJeep && r.hp < 100, r);
}

{ // B10: vehicles stop grenades; one that lands on a jeep rides along; one that is driven over isn't stuck inside
  const r = await page.evaluate(() => { const F = window.__frontline, out = {}, P = go({ map: 'radar' }, {}, { vehicles: true }), v = V('jeep'), c = clear(7); park(v, c.x, c.z, 0, Math.PI / 2); put(P, c.x, 0, c.z + 6);
    F.throwGrenade(P, c.x, 0.8, c.z + 2.4, 0, 1, -14, 3); let g = F.grenades[0], inside = 0, minZ = 9; for (let i = 0; i < 60; i++) { __step(1); minZ = Math.min(minZ, g.z - c.z); if (Math.abs(g.z - c.z) < 1.02 && g.y > 0.33 && g.y < 1.27) inside++; } out.side = { inside, minZ: r2(minZ) };
    F.grenades.length = 0; F.throwGrenade(P, c.x, 2.2, c.z, 0, -2, 0, 9); g = F.grenades[0]; __step(120); const top = r2(g.y); for (let i = 0; i < 20; i++) park(v, c.x + i * 0.15, c.z, 0, Math.PI / 2); out.onTop = { top, moved: r2(g.x - c.x), y: r2(g.y) };
    F.grenades.length = 0; park(v, c.x, c.z + 5, 0, Math.PI / 2); F.throwGrenade(P, c.x, 0.9, c.z, 0, -2, 0, 9); g = F.grenades[0]; park(v, c.x, c.z, 0, Math.PI / 2); __step(90); out.drivenOver = r2(g.y); F.grenades.length = 0; return out; });
  check('B10 a parked jeep stops a grenade', r.side.inside === 0 && r.side.minZ > 1, r.side);
  check('B10 a grenade on the bonnet rides along', r.onTop.top > 1.3 && r.onTop.moved > 2.5, r.onTop);
  check('B10 a grenade a jeep drives over is not trapped in the hull', r.drivenOver < 0.32, r.drivenOver);
}

{ // B11: a jeep gunner loses you in smoke, as bots on foot do
  const r = await page.evaluate(() => { const F = window.__frontline, G = F.G, out = {};
    for (const smoke of [false, true]) { const P = go({ map: 'radar', count: 1 }, {}, { vehicles: true }, { god: true }), v = V('jeep'), b = G.bots[0], c = clear(10); park(v, c.x, c.z); F.enterVehicle(b, v, 1);
      if (smoke) { F.throwGrenade(P, c.x, 0.2, c.z - 5, 0, 0, 0, 1, 'smoke'); __step(110 + 150); }
      let n = 0; for (let i = 0; i < 160; i++) { put(P, c.x, 0, c.z - 9.5); __step(1); if (i > 40 && b.vTarget === P) n++; } out[smoke ? 'smoke' : 'clear'] = n; } return out; });
  check('B11 gunner aims at you in the clear, not through smoke', r.clear > 90 && r.smoke === 0, r);
}

{ // B12: passive bots don't fire a vehicle gun
  const r = await page.evaluate(() => { const F = window.__frontline, G = F.G, out = {};
    for (const passive of [false, true]) { const P = go({ map: 'radar', count: 1, skill: 10 }, {}, { vehicles: true }, { passive, god: true }), v = V('jeep'), b = G.bots[0], c = clear(8); park(v, c.x, c.z); F.enterVehicle(b, v, 1); const n = G.mgShots || 0; for (let i = 0; i < 200; i++) { put(P, c.x, 0, c.z - 7); __step(1); } out[passive ? 'passive' : 'normal'] = (G.mgShots || 0) - n; } return out; });
  check('B12 a passive jeep gunner holds fire (a normal one shoots)', r.passive === 0 && r.normal > 3, r);
}

{ // B18: the mounted gun fires at the 60 fps rate at every frame rate
  const r = await page.evaluate(() => { const F = window.__frontline, G = F.G, out = {}, S = G.profile.settings, cap = S.fpsCap; S.fpsCap = 0;
    for (const fps of [144, 60, 30, 20]) { const ms = 1000 / fps, { v } = ride('jeep'); tap('Digit2'); __step(2, ms); const n = G.match.stats.shots, t0 = G.now; let last = t0; F.input.fire = true; for (let i = 0; i < fps * 1.5; i++) { const k = G.match.stats.shots; __step(1, ms); if (G.match.stats.shots > k) last = G.now; } F.input.fire = false; const shots = G.match.stats.shots - n; out[fps] = { shots, gap: Math.round((last - t0) / (shots - 1) * 1000) / 1000, heat: r2(v.heat) }; } S.fpsCap = cap; return out; });
  check('B18 60 fps: 13 shots in 1.5 s as before', r[60].shots === 13, r[60]);
  check('B18 same count at 20, 30 and 144 fps', [144, 30, 20].every((f) => Math.abs(r[f].shots - 13) <= 1 && Math.abs(r[f].gap - r[60].gap) < 0.006), r);
}

{ // B4: a bot rider on Cascade Gorge gets free of the rock on its route (it used to stand still for 87 of 90 s)
  const r = await page.evaluate(() => { const F = window.__frontline, G = F.G, out = {};
    for (const id of [5, 6]) { const P = go({ map: 'gorge', count: 1 }, {}, { vehicles: true }, { passive: true, god: true }), v = F.vehicles.find((q) => q.vid === id), b = G.bots[0]; put(P, -6, 0, -28); F.enterVehicle(b, v, 0); b.vRoute = G.world.def.vehicleRoutes[id === 5 ? 0 : 1]; b.vWp = 0; let still = 0, dist = 0;
      for (let s = 0; s < 18; s++) { b.vTarget = null; b.vtAt = 1e9; const x = v.x, z = v.z; __step(60); const m = Math.hypot(v.x - x, v.z - z); dist += m; if (m < 0.8) still++; } out[v.type + id] = { still, dist: Math.round(dist), riding: b.vehicle === v }; } return out; });
  check('B4 both Gorge ATVs keep moving (18 s)', Object.values(r).every((o) => o.riding && o.still < 10 && o.dist > 45), r);
}

{ // B5: stepping out 1 m up costs nothing, wherever you got in; a real 10 m drop still hurts
  const r = await page.evaluate(() => { const F = window.__frontline, out = {};
    for (const up of [1, 10]) { const P = go({ map: 'gorge' }, {}, { vehicles: true }), v = V('heli'), j = F.vehicles[2], x = j.x, z = j.z; park(j, x + 500, z); put(P, v.x + 2.2, v.y, v.z); __step(2); const top = r2(v.y); tap('KeyE'); __step(2); const inV = P.vehicle === v; park(v, x, z, up); v.rotorSpeed = 30; tap('KeyE'); __step(120); out[up] = { top, inV, hp: r2(P.health), alive: P.alive }; } return out; });
  check('B5 out of a helicopter 1 m up: no damage', r[1].inV && r[1].top > 5 && r[1].hp === 100, r[1]);
  check('B5 out of it 10 m up: still a hard fall', r[10].inV && r[10].hp < 60, r[10]);
}

{ // B6: who gets the kill for a wreck
  const r = await page.evaluate(() => { const F = window.__frontline, G = F.G, out = {};
    const run = (who, wait) => { const P = go({ mode: 'tdm', map: 'gorge', count: 3 }, {}, { vehicles: true }), v = F.vehicles[2], b = G.bots.find((q) => (q.team === P.team) === (who === 'mate')); for (const q of G.bots) q.dummy = true;
      put(P, v.x + 9, v.y, v.z); F.damageVehicle(v, 500, P); F.enterVehicle(b, v, 0); b.vRoute = null; __step(wait * 60); const k = P.kills, s = G.match.teamScores[P.team]; F.damageVehicle(v, 999, null); return { dead: !b.alive, kills: P.kills - k, score: G.match.teamScores[P.team] - s }; };
    out.mate = run('mate', 1); out.foe = run('foe', 1); out.foeLate = run('foe', 10); return out; });
  check('B6 a teammate crashing a jeep you shot is not your kill', r.mate.dead && !r.mate.kills && !r.mate.score, r.mate);
  check('B6 an enemy crashing a second after your hit is', r.foe.dead && r.foe.kills === 1 && r.foe.score === 1, r.foe);
  check('B6 but not 10 s later', r.foeLate.dead && !r.foeLate.kills && !r.foeLate.score, r.foeLate);
}

{ // B13: god mode and your own wreck
  const r = await page.evaluate(() => { const F = window.__frontline, G = F.G, out = {}; for (const god of [true, false]) { const q = ride('jeep', {}, {}, { god }); F.damageVehicle(q.v, 9999, null); __step(2); out[god ? 'god' : 'normal'] = { in: q.in, alive: q.P.alive, out: !q.P.vehicle, state: G.state }; } return out; });
  check('B13 god mode survives the wreck, without it you die', r.god.in && r.god.alive && r.god.out && !r.normal.alive, r);
}

{ // B16 (F4): no engine tone in the pause menu or on the end screen; it comes back on resume
  const r = await page.evaluate(() => { const F = window.__frontline, G = F.G, out = {}, q = ride('jeep'); key('KeyW'); __step(30); out.driving = !!q.v.engine;
    key('KeyW', true); key('Escape'); __step(10); out.paused = [G.state, !!q.v.engine]; G.state = 'playing'; F.ui.showScreen(null); __step(5); out.resumed = !!q.v.engine; F.endMatch('time'); __step(10); out.ended = [G.state, !!q.v.engine]; return out; });
  check('B16 engine: on while driving, off paused, on again, off at the end', r.driving && r.paused[0] === 'paused' && !r.paused[1] && r.resumed && r.ended[0] === 'ended' && !r.ended[1], r);
}

{ // F5: the rotor throb fades with distance; near the pilot's camera it is as loud as it was
  const r = await page.evaluate(() => { const F = window.__frontline, G = F.G, P = go({ map: 'gorge', count: 1 }, {}, { vehicles: true }), v = V('heli'), b = G.bots[0], out = {}; F.enterVehicle(b, v, 0); b.vRoute = null; b.dummy = true; __step(3); let last = 0.06; const px = P.x, pz = P.z, g = v.engine && v.engine.lg && v.engine.lg.gain;
    if (g) { const f = g.setTargetAtTime.bind(g); g.setTargetAtTime = (x, ...a) => { last = x; return f(x, ...a); }; }
    // the game's own sound code, with the camera d metres away: move the helicopter, not the listener
    for (const d of [5, 11, 30, 80]) { put(P, px, 8, pz); __step(1); const c = G.camera.position; Object.assign(v, { x: c.x + d, y: c.y, z: c.z, vx: 0, vy: 0, vz: 0 }); b.dummy = true; __step(1); const e = G.camera.position; out[d] = { at: r2(Math.hypot(e.x - v.x, e.y - v.y, e.z - v.z)), throb: Math.round(last * 1e4) / 1e4 }; } return out; });
  check('F5 throb unchanged up to 11 m', r[5].throb === 0.06 && r[11].throb === 0.06, r);
  check('F5 throb fades further out', r[30].throb < 0.02 && r[80].throb < 0.004, r);
}

{ // B19: an ATV hits what is in front of it, not someone 1.3 m to the side; the jeep still does
  const r = await page.evaluate(() => { const out = {}, F = window.__frontline, G = F.G;
    for (const [type, off] of [['atv', 0.3], ['atv', 1.3], ['jeep', 1.3]]) { const { v, c } = ride(type, { count: 1 }), b = G.bots[0]; b.dummy = true; park(v, c.x, c.z + 5); put(b, c.x + off, 0, c.z); b.health = 100; key('KeyW'); v.speed = 15; let gap = 9; for (let i = 0; i < 35 && b.alive && b.health === 100; i++) { gap = Math.min(gap, Math.abs(b.x - v.x) - v.spec.hw - b.r); __step(1); } key('KeyW', true); out[type + off] = { hit: b.health < 100, gap: r2(gap) }; } return out; });
  check('B19 ATV: run over in front, missed beside', r['atv0.3'].hit && !r['atv1.3'].hit && r['atv1.3'].gap > 0.2, r);
  check('B19 jeep: 1.3 m to the side is still a hit', r['jeep1.3'].hit, r['jeep1.3']);
}

{ // B20: getting out beside a wall
  const r = await page.evaluate(() => { const out = {}; for (const w of [false, true]) { const { P, c } = ride('jeep'); if (w) wall(c.x - 1.45, c.x - 1.15, 0, 4, c.z - 6, c.z + 6); tap('KeyE'); __step(3); out[w ? 'wall' : 'open'] = { out: !P.vehicle, x: r2(P.x - c.x), z: r2(P.z - c.z) }; unwall(); } return out; });
  check('B20 no wall: out on the left as before', r.open.out && r.open.x < -1.9, r.open);
  check('B20 a wall on the left: out on this side of it', r.wall.out && r.wall.x > -1.1, r.wall);
}

{ // B21: a vehicle waits while another one stands on its home spot
  const r = await page.evaluate(() => { const F = window.__frontline, G = F.G, [a, b] = (go({ map: 'gorge' }, {}, { vehicles: true }), F.vehicles.filter((q) => q.type === 'jeep')), h = a.home, vid = a.vid, bx = b.x, bz = b.z, by = b.y; const near = () => F.vehicles.filter((q) => q.alive && Math.hypot(q.x - h.x, q.z - h.z) < 3).length;
    park(a, bx + 6, bz, by); F.damageVehicle(a, 9999, null); park(b, h.x, h.z, h.y || 0, h.yaw || 0); a.deadAt = G.now - a.spec.respawn; __step(3 * 60); const while_ = near(); park(b, bx, bz, by); __step(150); return { blocked: while_, after: near(), back: F.vehicles.some((q) => q.vid === vid && q.alive) }; });
  check('B21 no respawn inside a parked jeep, back once it leaves', r.blocked === 1 && r.after === 1 && r.back, r);
}

{ // F7: a vehicle's own shapes and paint are freed on a rematch, when it blows up and when it respawns; shared parts stay
  const r = await page.evaluate(() => { const F = window.__frontline, out = {}; const own = (roots) => { const s = new Set(), sh = new Set(); for (const root of roots) root.traverse((o) => { for (const q of [o.geometry, o.material]) if (q) (q.userData && q.userData.shared ? sh : s).add(q); }); let n = 0, bad = 0; for (const q of s) q.addEventListener('dispose', () => n++); for (const q of sh) q.addEventListener('dispose', () => bad++); return () => ({ own: s.size, freed: n, sharedFreed: bad }); };
    go({ map: 'gorge' }, {}, { vehicles: true }); let m = own(F.vehicles.map((v) => v.m.root)); go({ map: 'gorge' }, {}, { vehicles: true }); out.rematch = m();
    const v = V('atv'); m = own([v.m.root]); F.damageVehicle(v, 9999, null); v.deadAt = window.__frontline.G.now - v.spec.respawn; __step(10); out.wreck = { ...m(), back: !F.vehicles.includes(v) && !!V('atv') }; return out; });
  check('F7 rematch frees every vehicle', r.rematch.own > 20 && r.rematch.freed >= r.rematch.own && !r.rematch.sharedFreed, r.rematch);
  check('F7 a wreck that respawned is freed, paint too', r.wreck.back && r.wreck.freed >= r.wreck.own && !r.wreck.sharedFreed, r.wreck);
}

{ // B22: a dead bot's seat reservation goes
  const r = await page.evaluate(() => { const F = window.__frontline, G = F.G; go({ mode: 'tdm', map: 'gorge', count: 3 }, {}, { vehicles: true }, {}, 30); let b = null; for (let i = 0; i < 300 && !b; i++) { __step(2); b = G.bots.find((q) => q.alive && q.brain.board); } if (!b) return null; b.protectUntil = 0;
    F.damage(b, 999, null, { weapon: 'fall' }); const dead = !b.alive; let held = null; for (let i = 0; i < 240 && held === null; i++) { __step(1); if (b.alive) held = !!b.brain.board; } return { dead, back: b.alive, seatStillHeld: held }; });
  check('B22 back from the dead: no seat reserved', r && r.dead && r.back && r.seatStillHeld === false, r);
}

{ // B24: cooking a frag, then getting in
  const r = await page.evaluate(() => { const P = go({ map: 'radar' }, {}, { vehicles: true }, { infAmmo: false }), v = V('jeep'), c = clear(7); park(v, c.x, c.z); put(P, c.x + 1.9, 0, c.z); __step(1); const n = P.grenades; key('KeyG'); __step(5); const cooking = P.cookStart >= 0; tap('KeyE'); __step(300); const inV = P.vehicle === v; key('KeyG', true); tap('KeyE'); __step(10); return { cooking, inV, hp: r2(P.health), left: P.grenades - n }; });
  check('B24 no blast after the ride, grenade kept', r.cooking && r.inV && r.hp === 100 && r.left === 0, r);
}

{ // B25: boarding prone
  const r = await page.evaluate(() => { const P = go({ map: 'radar' }, {}, { vehicles: true }), v = V('jeep'), c = clear(7); park(v, c.x, c.z); put(P, c.x + 1.9, 0, c.z); __step(1); tap('KeyX'); __step(20); const prone = P.h; tap('KeyE'); __step(20); const seated = P.h, inV = P.vehicle === v; tap('KeyE'); __step(20); return { prone, inV, seated, after: P.h }; });
  check('B25 seated at full height after boarding prone', r.prone < 1 && r.inV && r.seated === 1.8 && r.after === 1.8, r);
}

check('no page errors', !errors.length, errors.slice(0, 3));
console.log(failed.length ? 'FAILED: ' + failed.join(', ') : 'ALL OK ' + NAME);
process.exitCode = failed.length ? 1 : 0;
await browser.close();
