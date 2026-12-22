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

check('no page errors', !errors.length, errors.slice(0, 3));
console.log(failed.length ? 'FAILED: ' + failed.join(', ') : 'ALL OK ' + NAME);
process.exitCode = failed.length ? 1 : 0;
await browser.close();
