// PF-3 (Duet find pass, 2026-12): GPU memory must not keep climbing over rematches. Plays 6 rematches each of CTF
// (flags), Zombies (buy stations with canvas labels, power-ups) and S&D (the bomb), and switches maps back and forth
// (pickups), drawing ONE real frame after each with nothing culled so everything in the scene is uploaded, then reads
// renderer.info.memory (per renderer instance). Same random seed every rematch, so each one builds the same scene.
// Map switches check geometries only (other map-change textures are outside PF-3). node tests/gpumem.mjs
import { open } from './harness.mjs';
const fails = [], out = {};
const check = (n, ok, info) => { out[n] = ok ? 'ok' : 'FAIL ' + JSON.stringify(info); if (!ok) fails.push(n); };
const { browser, page, errors } = await open({ w: 320, h: 240, gl: true });

// one real frame (the harness stubs render), nothing frustum-culled, so every mesh, sprite and texture gets uploaded
const sample = () => page.evaluate(() => {
  const G = window.__frontline.G, r = G.renderer, culled = [];
  G.scene.traverse((o) => { if (o.frustumCulled) { culled.push(o); o.frustumCulled = false; } });
  r.__orig.render.call(r, G.scene, G.camera);
  for (const o of culled) o.frustumCulled = true;
  return { geo: r.info.memory.geometries, tex: r.info.memory.textures };
});
const deploy = (cfg) => page.evaluate((cfg) => {
  let s = 12345; Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647; // same bots, looks and picks each time
  const F = window.__frontline; F.input.freeLook = true; F.deploy(cfg); window.__step(30); // still in the deploy countdown: nobody fires
}, cfg);
const climb = (s, key) => Math.max(...s.slice(2).map((q) => q[key])) - s[1][key]; // vs the 2nd rematch (1st warms caches)

async function rematches(mode, before, after) {
  const s = [];
  for (let i = 0; i < 6; i++) {
    await deploy({ mode, map: 'yard', skill: 5, count: 4 });
    if (before) await page.evaluate(before, i);
    s.push(await sample());
    if (after) await page.evaluate(after, i);
  }
  return s;
}

// Warm-up (2026-12-10, first run on a real browser): soldier shapes are cached per look and gun shapes per gun (bounded
// caches, src/entities/soldier.js), and the first CTF rematches kept filling them (92, 96, 98, 99, 99). Four unmeasured
// rounds fill them, so the checks below see only real leaks.
for (let i = 0; i < 4; i++) { await deploy({ mode: 'ctf', map: 'yard', skill: 5, count: 4 }); await sample(); }

// CTF: two flags (pole, cloth, ring) per rematch
const ctf = await rematches('ctf');
check('CTF rematches: geometries do not climb', climb(ctf, 'geo') <= 2, ctf);
check('CTF rematches: textures do not climb', climb(ctf, 'tex') <= 1, ctf);

// Zombies: buy stations (each with its own canvas label) plus two power-ups; one is taken back the way a joiner does it
const zom = await rematches('zombies', (i) => {
  const G = window.__frontline.G, h = G.match.hook, P = G.player;
  h.netPowerup({ a: '+', id: 'maxammo', x: P.x + 1, y: P.y, z: P.z, k: 90000 + i * 2 });
  h.netPowerup({ a: '+', id: 'insta', x: P.x - 1, y: P.y, z: P.z, k: 90001 + i * 2 });
}, (i) => { window.__frontline.G.match.hook.netPowerup({ a: '-', k: 90000 + i * 2 }); });
check('Zombies rematches: geometries do not climb', climb(zom, 'geo') <= 2, zom);
check('Zombies rematches: textures do not climb (station labels)', climb(zom, 'tex') <= 1, zom);
{ // a taken power-up frees its mesh straight away
  const before = await sample();
  await page.evaluate(() => { const G = window.__frontline.G, h = G.match.hook, P = G.player; h.netPowerup({ a: '+', id: 'double', x: P.x, y: P.y, z: P.z + 1, k: 99999 }); });
  const up = await sample();
  await page.evaluate(() => window.__frontline.G.match.hook.netPowerup({ a: '-', k: 99999 }));
  const gone = await sample();
  check('a removed power-up frees its geometry', up.geo > before.geo && gone.geo === before.geo, { before, up, gone });
}

// S&D: a planted bomb each rematch (mirrored the way a joiner gets it)
const snd = await rematches('snd', () => {
  const G = window.__frontline.G, h = G.match.hook, st = h.netState(), P = G.player;
  h.netApply([st[0], st[1], 0, 60, [P.x + 1, P.y, P.z, 30]]);
});
check('S&D rematches: geometries do not climb (bomb)', climb(snd, 'geo') <= 2, snd);
check('S&D rematches: textures do not climb (site letters)', climb(snd, 'tex') <= 1, snd);

// pickups are rebuilt on every map change: yard and outpost back and forth, compare the yard visits
const yardVisits = [];
for (let i = 0; i < 4; i++) {
  await deploy({ mode: 'ffa', map: 'yard', skill: 5, count: 3 }); yardVisits.push(await sample());
  await deploy({ mode: 'ffa', map: 'outpost', skill: 5, count: 3 });
}
check('map switches: geometries do not climb (pickups)', climb(yardVisits, 'geo') <= 4, yardVisits);

check('no page errors', !errors.length, errors.slice(0, 3));
console.log(JSON.stringify(out, null, 1)); console.log(fails.length ? 'FAILED: ' + fails.join(', ') : 'ALL OK gpumem');
process.exitCode = fails.length ? 1 : 0;
await browser.close();
