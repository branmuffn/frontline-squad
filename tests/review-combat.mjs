// Deep review 2026-12-22 (DR-B...): on-foot combat. Guns, knife, grenades, jumping. Each block names its finding.
// The vehicle half is tests/review-vehicles.mjs. usage: node tests/review-combat.mjs
import { open } from './harness.mjs';
const NAME = 'review-combat';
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

{ // B2: only a frag goes off in your hand
  const r = await page.evaluate(() => { const F = window.__frontline, out = {};
    for (const grenade of ['frag', 'smoke', 'flash', 'sticky']) {
      const P = go({}, { grenade }, {}, { infAmmo: false }), c = clear(4); put(P, c.x, 0, c.z); const n = P.grenades;
      key('KeyG'); __step(200); const held = { hp: r2(P.health), used: n - P.grenades, count: document.getElementById('cook').textContent }; key('KeyG', true); __step(2);
      out[grenade] = { ...held, thrown: F.grenades.length };
    } return out; });
  check('B2 a frag held too long still goes off', r.frag.hp < 50 && r.frag.used === 1, r.frag);
  for (const k of ['smoke', 'flash', 'sticky']) check(`B2 ${k} held 3.3 s: no harm, thrown on release`, r[k].hp === 100 && r[k].used === 0 && r[k].thrown === 1, r[k]);
  check('B2 no countdown for smoke and sticky', !r.smoke.count && !r.sticky.count && r.flash.count === '0.0', [r.smoke.count, r.sticky.count, r.flash.count]);
}

{ // B26: infinite ammo covers a frag cooked too long
  const r = await page.evaluate(() => { const P = go({}, {}, {}, { god: true }), n = P.grenades; for (let i = 0; i < 3; i++) { key('KeyG'); __step(200); key('KeyG', true); __step(40); } return { before: n, after: P.grenades }; });
  check('B26 infinite ammo: three overcooked frags cost none', r.after === r.before, r);
}

{ // B3: spawn protection ends when a bot attacks, and when you throw a grenade
  const r = await page.evaluate(() => { const F = window.__frontline, G = F.G, out = { shots: 0, whileProtected: 0 };
    const P = go({ count: 1, skill: 9 }, {}, {}, { god: true }), b = G.bots[0], c = clear(6);
    for (let k = 0; k < 3; k++) {
      F.damage(b, 999, null, { weapon: 'fall' }); for (let i = 0; i < 400 && !b.alive; i++) { P.health = 100; __step(1); }
      const until = G.now + 2.2; put(b, c.x, 0, c.z - 4, Math.PI); b.protectUntil = until; b.brain.reactAt = 0; let mag = b.brain.mag, gun = b.brain.weapon;
      while (G.now < until - 0.05) { put(P, c.x, 0, c.z + 4); P.health = 100; __step(1); if (b.brain.mag < mag && b.brain.weapon === gun) { out.shots++; if (b.protectUntil > G.now) out.whileProtected++; } mag = b.brain.mag; gun = b.brain.weapon; }
    }
    put(P, c.x, 0, c.z); __step(30); P.protectUntil = G.now + 2; tap('KeyG'); __step(1); out.meAfterThrow = r2(Math.max(0, P.protectUntil - G.now)); return out; });
  check('B3 a bot that shoots loses its spawn protection', r.shots > 5 && r.whileProtected === 0, r);
  check('B3 throwing a grenade ends yours', r.meAfterThrow === 0, r.meAfterThrow);
}

{ // B7: the knife needs a clear line
  const r = await page.evaluate(() => { const F = window.__frontline, G = F.G, out = {}, P = go({ count: 1 }), b = G.bots[0], c = clear(5); b.dummy = true; tap('Digit3'); __step(60);
    const stab = (gap = 1.4) => { b.health = 100; put(P, c.x, 0, c.z); put(b, c.x, 0, c.z - gap, Math.PI); __step(1); F.input.h.onMouseDown(0); __step(15); const hit = b.health < 100; __step(60); return hit; };
    out.open = stab(); wall(c.x - 3, c.x + 3, 0, 4, c.z - 0.65, c.z - 0.4); out.wall = stab(); unwall();
    wall(c.x - 3, c.x + 3, 0, 1.2, c.z - 0.65, c.z - 0.4); out.overLowWall = stab(); unwall(); return out; });
  check('B7 knife: hits in the open and over a low wall, not through a full one', r.open && r.overLowWall && !r.wall, r);
}

{ // B8, B9: rockets and grenades start on your side of a wall you touch
  const r = await page.evaluate(() => { const F = window.__frontline, G = F.G, out = {}, P = go({ count: 1 }), b = G.bots[0], c = clear(6); b.dummy = true;
    const alive = () => { while (!P.alive || !b.alive || G.state !== 'playing') __step(10); P.health = b.health = 100; };
    F.giveWeapons(['rpg', 'usp', 'knife']); __step(60);
    const rocket = () => { alive(); P.ammo.rpg = { mag: 1, res: 4 }; if (P.weapons[P.slot] !== 'rpg') { F.giveWeapons(['rpg', 'usp', 'knife']); __step(60); P.ammo.rpg.mag = 1; } put(P, c.x, 0, c.z); put(b, c.x, 0, c.z - 5); __step(1);
      F.input.fire = true; __step(1); F.input.fire = false; const q = F.rockets[0], z = q ? r2(q.z - c.z) : null; __step(30); const o = { start: z, me: r2(P.health), behindWall: r2(b.health) }; __step(90); return o; };
    out.rocketOpen = rocket();
    for (const th of [0.2, 0.4]) { wall(c.x - 5, c.x + 5, 0, 5, c.z - 0.37 - th, c.z - 0.37); out['rocket' + th] = rocket(); unwall(); }
    // a frag at a thick wall in front of your nose, a bot beside you
    wall(c.x - 5, c.x + 5, 0, 5, c.z - 2.37, c.z - 0.37); alive(); P.grenades = 2; put(P, c.x, 0, c.z); put(b, c.x + 1.5, 0, c.z); __step(2); tap('KeyG'); const g = F.grenades[0]; let deepest = 9;
    for (let i = 0; i < 175 && F.grenades.length; i++) { deepest = Math.min(deepest, g.z - c.z); put(b, c.x + 1.5, 0, c.z); __step(1); } __step(20); out.frag = { inWall: deepest < -0.37, bot: b.alive ? r2(b.health) : 0 }; unwall(); return out; });
  check('B8 a rocket in the open starts where it did', r.rocketOpen.start !== null && r.rocketOpen.start < -0.75, r.rocketOpen);
  check('B8 a rocket at a thin wall goes off on your side', ['rocket0.2', 'rocket0.4'].every((k) => r[k].behindWall === 100 && r[k].me < 100), r);
  check('B9 a frag thrown at a wall you touch works', !r.frag.inWall && r.frag.bot < 100, r.frag);
}

{ // B10: a closed boxcar door stops a grenade, an open doorway doesn't
  const r = await page.evaluate(() => { const F = window.__frontline, G = F.G, P = go({ map: 'gorge', mode: 'ffa' }), d = G.world.doors[0], out = {};
    const far = (s) => { F.grenades.length = 0; F.throwGrenade(P, d.x, d.y + 1.2, d.z + s * 0.6, 0, 1, -s * 12, 3); let m = -9; for (let i = 0; i < 40; i++) { __step(1); const g = F.grenades[0]; if (g) m = Math.max(m, -s * (g.z - d.z)); } return r2(m); };
    d.target = 0; __step(80); out.closed = [far(1), far(-1)]; d.target = 1; __step(80); out.open = [far(1), far(-1)]; return out; });
  check('B10 closed door stops grenades from both sides', r.closed.every((m) => m < 0.1), r);
  check('B10 open doorway lets them through', r.open.every((m) => m > 1), r.open);
}

{ // B11: phone auto-fire and aim assist don't see through smoke
  const r = await page.evaluate(() => { const F = window.__frontline, G = F.G, out = {}, P = go({ count: 1 }), b = G.bots[0], c = clear(6); b.dummy = true;
    const see = () => { put(P, c.x, 0, c.z + 6); put(b, c.x, 0, c.z - 6); P.pitch = -0.04; __step(6); return { autoFire: F.enemyUnderCrosshair(P, 70), slowdown: F.aimAssistFactor(P) < 1 }; };
    out.clear = see(); F.throwGrenade(P, c.x, 0.2, c.z, 0, 0, 0, 1, 'smoke'); __step(110 + 150); out.smoke = see(); return out; });
  check('B11 auto-fire and aim assist: enemy seen in the clear, not through smoke', r.clear.autoFire && r.clear.slowdown && !r.smoke.autoFire && !r.smoke.slowdown, r);
}

{ // B12: passive bots throw no frags
  const r = await page.evaluate(() => { const F = window.__frontline, G = F.G, out = {};
    for (const passive of [false, true]) { const P = go({ map: 'radar', count: 5, skill: 10 }, {}, {}, { passive, god: true }), c = clear(8), seen = new Set(); G.match.ai = { ...G.match.ai, grenade: 1 };
      for (let i = 0; i < 400; i++) { put(P, c.x, 0, c.z + 7); if (i % 20 === 0) for (const b of G.bots) if (b.alive) { put(b, c.x + (b.id % 5) - 2, 0, c.z - 7, Math.PI); b.brain.grenadeAt = 0; b.brain.grenades = 1; } __step(1); for (const g of F.grenades) if (g.owner !== P) seen.add(g); }
      out[passive ? 'passive' : 'normal'] = seen.size; } return out; });
  check('B12 passive bots throw no frags (normal ones do)', r.passive === 0 && r.normal > 0, r);
}

{ // B14: the planned reload stays with the emptied gun
  const r = await page.evaluate(() => { const F = window.__frontline, P = go({ mode: 'ffa' }, { primary: 'l96' }), c = clear(4); put(P, c.x, 0, c.z); P.ammo.l96.mag = 1; P.ammo.usp.mag = 10;
    F.input.fire = true; __step(1); F.input.fire = false; const mag = P.ammo.l96.mag; __step(6); tap('Digit2'); let own = false; for (let i = 0; i < 90; i++) { __step(1); own = own || P.reloadStart >= 0; }
    tap('Digit1'); __step(90); P.ammo.l96.mag = 1; F.input.fire = true; __step(1); F.input.fire = false; __step(70); return { mag, pistolReloaded: own, usp: P.ammo.usp.mag, sniperReloads: P.reloadStart >= 0 }; });
  check('B14 last sniper round, swap: the pistol is left alone; staying on it still reloads', r.mag === 0 && !r.pistolReloaded && r.usp === 10 && r.sniperReloads, r);
}

{ // B15: Q after a pickup, and after being handed a gun
  const r = await page.evaluate(() => { const F = window.__frontline, P = go({ mode: 'ffa' }), c = clear(4), held = () => P.weapons[P.slot], out = {}; put(P, c.x, 0, c.z); out.start = held();
    F.worldprops.dropWeapon('ak47', P.x, 0.02, P.z); __step(2); tap('KeyE'); __step(60); out.pickedUp = held(); tap('KeyQ'); __step(60); out.q1 = held(); tap('KeyQ'); __step(60); out.q2 = held();
    F.giveWeapons(['m4', 'deagle', 'knife'], 'deagle'); __step(60); out.given = held(); tap('KeyQ'); __step(60); out.q3 = held(); return out; });
  check('B15 last weapon after a pickup', r.pickedUp === 'ak47' && r.q1 === 'usp' && r.q2 === 'ak47', r);
  check('B15 last weapon after being handed a sidearm', r.given === 'deagle' && r.q3 === 'm4', r);
}

{ // B17: a wave resupply keeps the Bandolier's extra rounds
  const r = await page.evaluate(() => { const F = window.__frontline, G = F.G, out = {};
    for (const belt of ['none', 'bandolier']) { const P = go({ mode: 'survival' }, { belt }, {}, {}, 60), at = () => [P.ammo.m4.res, P.ammo.usp.res], o = out[belt] = { spawn: at() };
      for (let n = 0; G.match.waveState !== 'intermission' && n < 3000; n++) { P.health = 100; P.protectUntil = G.now + 5; for (const b of G.bots.slice()) if (b.alive) { b.protectUntil = 0; F.damage(b, 999, P, { weapon: 'm4' }); } __step(2); }
      o.state = G.match.waveState; o.resupplied = at(); } return out; });
  check('B17 plain belt: 180 + 75 spare as before', r.none.state === 'intermission' && r.none.spawn.join() === '180,75' && r.none.resupplied.join() === '180,75', r.none);
  check('B17 Bandolier: 270 + 113 at spawn and after a resupply', r.bandolier.state === 'intermission' && r.bandolier.spawn.join() === '270,113' && r.bandolier.resupplied.join() === '270,113', r.bandolier);
  // the two other refills: a care package, and paying for ammo at a Zombies wall gun you own, took the extra rounds (and the bigger magazine) away
  const c = await page.evaluate(() => { const F = window.__frontline, G = F.G, st = F.streakState, P = go({}, { belt: 'bandolier', att: { m4: ['extmag'] } }), at = (id) => [P.ammo[id].mag, P.ammo[id].res], out = { full: at('m4') };
    const rnd = Math.random; st.ready.push('care'); P.pitch = -1.2; __step(2); tap('KeyF'); for (let i = 0; i < 400 && !(st.crates[0] && st.crates[0].landed); i++) __step(1);
    P.ammo.m4 = { mag: 1, res: 5 }; put(P, st.crates[0].x, st.crates[0].y, st.crates[0].z); __step(2); Math.random = () => 0; tap('KeyE'); Math.random = rnd; out.crate = at('m4'); return out; }); // 0 = the refill
  check('B17 a care package fills the Bandolier and the extended magazine', c.full.join() === '45,270' && c.crate.join() === '45,270', c);
  const z = await page.evaluate(() => { const F = window.__frontline, G = F.G, P = go({ mode: 'zombies' }, { belt: 'bandolier' }), at = () => [P.ammo.mp5.mag, P.ammo.mp5.res], out = {}; G.match.points = 20000; G.match.nextSpawnAt = 1e9;
    for (const p of G.world.pickups) { put(P, p.x, p.y, p.z); __step(1); if (document.getElementById('prompt').textContent.includes('MP5')) break; } tap('KeyE'); __step(2); out.has = P.weapons.includes('mp5');
    G.match.roundState = 'fighting'; G.match.round = 1; G.match.toSpawn = 0; __step(2); out.round = at(); P.ammo.mp5 = { mag: 30, res: 200 }; tap('KeyE'); __step(2); out.paid = at(); return out; });
  check('B17 ammo bought at a Zombies wall gun never leaves you with less', z.has && z.round.join() === '30,225' && z.paid.join() === '30,225', z);
}

{ // B18: the same jump at every frame rate, and at 60 fps exactly the old one
  const r = await page.evaluate(() => { const out = {}, S = window.__frontline.G.profile.settings, cap = S.fpsCap; S.fpsCap = 0; const P = go(), c = clear(4); // no 60 fps cap, so 90 and 144 are real
    let y = 0, v = 6.25, old = 0; for (let i = 0; i < 60; i++) { v -= 17 / 60; y += v / 60; old = Math.max(old, y); } out.old60 = old; // the old rule, worked out by hand
    for (const fps of [144, 90, 60, 45, 30, 20]) { const ms = 1000 / fps; put(P, c.x, 0, c.z); __step(4, ms); tap('Space'); let m = 0; for (let i = 0; i < fps; i++) { __step(1, ms); m = Math.max(m, P.y); }
      let climbed = 0; for (const h of [1.5, 1.6]) { wall(c.x - 1.5, c.x + 1.5, 0, h, c.z - 3.5, c.z - 0.9); put(P, c.x, 0, c.z); __step(4, ms); key('KeyW'); tap('Space'); for (let i = 0; i < fps * 0.9; i++) { __step(1, ms); if (P.grounded && Math.abs(P.y - h) < 0.02) climbed = h; } key('KeyW', true); unwall(); __step(6, ms); }
      out[fps] = { apex: m, climbed }; } S.fpsCap = cap; return out; });
  check('B18 60 fps: the jump is exactly the old one', Math.abs(r[60].apex - r.old60) < 1e-4, [r[60].apex, r.old60]);
  check('B18 a 1.5 m crate can be jumped at 20 to 144 fps, a 1.6 m one at none', [144, 90, 60, 45, 30, 20].every((f) => r[f].climbed === 1.5 && Math.abs(r[f].apex - r.old60) < 0.012), r);
}

check('no page errors', !errors.length, errors.slice(0, 3));
console.log(failed.length ? 'FAILED: ' + failed.join(', ') : 'ALL OK ' + NAME);
process.exitCode = failed.length ? 1 : 0;
await browser.close();
