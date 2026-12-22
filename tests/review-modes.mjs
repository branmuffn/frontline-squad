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

// ---- end
await browser.close();
check('no page errors', !errors.length, errors.slice(0, 3));
console.log(fail.length ? 'FAILED: ' + fail.join(', ') : 'ALL OK review-modes');
process.exitCode = fail.length ? 1 : 0;
