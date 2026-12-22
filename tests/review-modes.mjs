// Deep review 2026-12, match and mode logic: one block per finding (DR-A1 to DR-A24, DR-F10). Each check fails on the
// code before its fix. One page for solo play, then one host + joiner room (manual codes, no broker).
// usage: node tests/review-modes.mjs        (FPS_LOOPBACK=1 to connect over 127.0.0.1, see README)
import { open } from './harness.mjs';
const fail = [];
const check = (id, ok, info) => { console.log(`${ok ? 'ok   ' : 'FAIL '}${id}${ok ? '' : ' ' + JSON.stringify(info)}`); if (!ok) fail.push(id); };
const { browser, page, errors } = await open({ stub: true, w: 640, h: 360 });
const T = async (id, fn, good) => { let r; try { r = await page.evaluate(fn); } catch (e) { check(id, false, String(e.message).split('\n')[0]); return; } check(id, !!good(r), r); };
await page.evaluate(() => {
  const F = window.__frontline, D = document;
  const key = (code) => { for (const t of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(t, { code, bubbles: true })); };
  window.K = {
    key, $: (id) => D.getElementById(id), step: (n) => window.__step(n),
    // a match that has started, bots standing still
    go(o, frames = 200) { F.input.freeLook = true; F.deploy({ map: 'yard', skill: 1, count: 3, ...o }); window.__step(frames); for (const b of F.G.bots) { b.brain.stunUntil = 1e9; b.protectUntil = 0; } F.G.player.protectUntil = 1e9; return F.G.player; },
    pauseThen(id, clicks = 1) { F.input.freeLook = true; F.G.player.lastHitAt = -10; key('Escape'); for (let i = 0; i < clicks; i++) D.getElementById(id).click(); },
    quit() { K.pauseThen('quit', 2); },
    fall(u) { u.protectUntil = 0; F.damage(u, 9999, null, { weapon: 'fall' }); },
    put: (u, p) => Object.assign(u, { x: p.x, y: p.y, z: p.z }),
  };
});

// A7: quitting from a vehicle left the vehicle panel up and the ammo and crosshair hidden for the whole next match
await T('DR-A7 the vehicle panel is gone in the next match', () => {
  const F = window.__frontline, G = F.G; G.profile.lobby.vehicles = true;
  const P = K.go({ mode: 'tdm', map: 'gorge' }), v = F.vehicles[0]; Object.assign(P, { x: v.x + 2, y: v.y, z: v.z }); K.step(1); K.key('KeyE'); K.step(3);
  const o = { drove: !!P.vehicle && K.$('hud').classList.contains('in-vehicle') };
  K.quit(); o.state = G.state; G.profile.lobby.vehicles = false; K.go({ mode: 'ffa' });
  return { ...o, stuck: K.$('hud').classList.contains('in-vehicle'), panel: !K.$('vehHud').classList.contains('hidden') };
}, (r) => r.drove && r.state === 'menu' && !r.stuck && !r.panel);

// A1: 99 meant "no respawn", but it is also just 99 s on the match clock
await T('DR-A1 the respawn countdown runs at 2:00 of a match too', () => {
  const G = window.__frontline.G, out = {}; G.profile.settings.killcam = false;
  for (const mode of ['ffa', 'survival', 'zombies']) for (const last of [false, true]) {
    if (mode === 'ffa' && last) continue;
    const P = K.go({ mode }); G.now = 120; G.match.nextSpawnAt = 1e9; if (last) G.match.lives = 1; K.fall(P);
    const seen = []; for (let i = 0; i < 3; i++) { K.step(20); seen.push(K.$('deathTimer').textContent); }
    out[mode + (last ? ' last life' : '')] = seen;
  }
  G.profile.settings.killcam = true; return out;
}, (r) => { const run = (l) => l.every((t) => /^Respawn in \d/.test(t)) && new Set(l).size === 3, out = (l) => l.every((t) => t === 'No lives left');
  return run(r.ffa) && run(r.survival) && run(r.zombies) && out(r['survival last life']) && out(r['zombies last life']); });

// A2: the HUD wrote the infinity sign over the round clock on every frame
await T('DR-A2 Search & Destroy shows the round clock and the bomb countdown', () => {
  const F = window.__frontline, G = F.G; K.go({ mode: 'snd', count: 4 });
  const see = () => { const l = new Set(); for (let i = 0; i < 60; i++) { K.step(1); l.add(K.$('scT').textContent); } return [...l]; };
  const o = { round: see() }, P = G.player; // plant: hold E on a site
  let site = null; for (const u of G.bots) if (u.team === P.team) { const g = G.match.hook.botGoal(u); if (g) site = g; }
  K.put(P, site); F.input.keys[G.profile.settings.keys.interact] = true; K.step(200); F.input.keys[G.profile.settings.keys.interact] = false;
  o.planted = !!G.match.hook.netState()[4]; o.bomb = see(); K.go({ mode: 'ffa', limits: { ffa: { time: 0 } } }); o.noLimit = see(); return o;
}, (r) => r.round.every((t) => +t > 80 && +t <= 100) && r.planted && r.bomb.every((t) => +t > 25 && +t <= 35) && r.noLimit.join() === '∞');

// A3: the Use key did nothing anywhere in Search & Destroy but plant and defuse
await T('DR-A3 Use picks up guns and opens care packages in Search & Destroy', () => {
  const F = window.__frontline, G = F.G, st = F.streakState, P = K.go({ mode: 'snd', count: 4 }), o = {};
  F.worldprops.dropWeapon('rpg', P.x, P.y, P.z, null, true); K.step(3); o.prompt = K.$('prompt').textContent; K.key('KeyE'); K.step(2); o.gun = P.weapons.includes('rpg');
  st.ready.push('care'); P.pitch = -1.2; K.step(2); K.key('KeyF'); K.step(240); o.dropped = st.crates.length; if (st.crates[0]) K.put(P, st.crates[0]); K.step(2); K.key('KeyE'); K.step(2); o.left = st.crates.length;
  // on a site E still belongs to the bomb: a gun lying there stays on the floor
  let site = null; for (const u of G.bots) if (u.team === P.team) { const g = G.match.hook.botGoal(u); if (g) site = g; }
  K.put(P, site); F.worldprops.dropWeapon('m249', P.x, P.y, P.z, null, true); K.step(3); o.plantHint = K.$('prompt').textContent; K.key('KeyE'); K.step(2); o.tookOnSite = P.weapons.includes('m249'); return o;
}, (r) => /RPG/.test(r.prompt) && r.gun && r.dropped === 1 && r.left === 0 && /plant/.test(r.plantHint) && !r.tookOnSite);

// A4: Pause, Redeploy kept the enemy flag in your hands at a spawn next to your own base
await T('DR-A4 Redeploy leaves a carried flag behind', () => {
  const G = window.__frontline.G, P = K.go({ mode: 'ctf', map: 'outpost' }), H = G.match.hook;
  const f = H.netState()[1], at = { x: f[2], y: f[3], z: f[4] }; for (const b of G.bots) b.alive = false; // nobody near the flag
  K.put(P, at); K.step(3); const o = { had: H.isCarrier(P) };
  K.pauseThen('redeploy'); K.step(30); const n = H.netState()[1];
  return { ...o, state: G.state, still: H.isCarrier(P), flag: n[0], moved: Math.hypot(n[2] - at.x, n[4] - at.z), away: Math.hypot(P.x - at.x, P.z - at.z), score: G.match.teamScores.join() };
}, (r) => r.had && r.state === 'playing' && !r.still && r.flag === 2 && r.moved < 2 && r.away > 10 && r.score === '0,0');

// A6: Redeploy skipped the mode's spawn step, so an infected player lost their speed until the next death
await T('DR-A6 an infected player keeps their speed after Redeploy', () => {
  const F = window.__frontline, G = F.G, P = K.go({ mode: 'infection', count: 5 });
  for (const b of G.bots) b.protectUntil = 1e9;
  if (P.team !== 1) { P.protectUntil = 0; F.damage(P, 999, G.units.find((u) => u.team === 1), { weapon: 'knife', melee: true }); K.step(260); }
  const before = P.speedMul; K.pauseThen('redeploy'); K.step(3); return { team: P.team, state: G.state, before, after: P.speedMul };
}, (r) => r.team === 1 && r.state === 'playing' && r.before === 1.25 && r.after === 1.25);

// A8: "Buy back" sold you the gun with the ammo it had when you swapped it away (0 / 0)
await T('DR-A8 a gun bought back in Zombies comes with ammo', () => {
  const G = window.__frontline.G, P = K.go({ mode: 'zombies' }); G.match.points = 20000; G.match.nextSpawnAt = 1e9;
  const buy = (name) => { for (const p of G.world.pickups) { K.put(P, p); K.step(1); const t = K.$('prompt').textContent; if (t.includes(name)) { K.key('KeyE'); K.step(2); return t; } } return ''; };
  buy('MP5'); const full = { ...P.ammo.mp5 }; P.ammo.mp5 = { mag: 0, res: 0 };
  P.slot = P.weapons.indexOf('mp5'); buy('M870'); const gone = !P.weapons.includes('mp5'), prompt = buy('MP5');
  return { full, gone, prompt, now: P.ammo.mp5, has: P.weapons.includes('mp5') };
}, (r) => r.gone && /Buy back/.test(r.prompt) && r.has && r.full.mag > 0 && r.now.mag === r.full.mag && r.now.res === r.full.res);

// A9: the end after the last life ran on a wall-clock timer: under the Pause menu, and a frame after the respawn
await T('DR-A9 the last life ends on the match clock, not under the Pause menu', async () => {
  const G = window.__frontline.G, P = K.go({ mode: 'survival' }), o = {}; G.match.lives = 1; K.fall(P); K.step(30);
  K.pauseThen('pauseTitle'); await new Promise((r) => setTimeout(r, 1900)); o.paused = [G.state, K.$('pause').classList.contains('hidden')];
  K.$('resume').click(); K.step(2); o.resumed = G.state; o.back = 0;
  for (let i = 0; i < 120 && G.state === 'dead'; i++) { K.step(1); if (P.alive) o.back++; }
  o.end = G.state; o.reason = K.$('endTitle').textContent; return o;
}, (r) => r.paused[0] === 'paused' && !r.paused[1] && r.resumed === 'dead' && r.back === 0 && ['ended', 'finale'].includes(r.end));

// ---- end
await browser.close();
check('no page errors', !errors.length, errors.slice(0, 3));
console.log(fail.length ? 'FAILED: ' + fail.join(', ') : 'ALL OK review-modes');
process.exitCode = fail.length ? 1 : 0;
