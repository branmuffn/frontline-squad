// PH-7 (Duet find pass, 2026-12): a cancelled touch (Android's edge Back gesture, a notification pull) only lets go: it
// used to act like a lift, so a held Reload reloaded, a quick look tap shot (tap to fire) and Crouch toggled. A button
// held while you die is dropped: lifting it after respawning used to act (here: Jump). Normal taps still act (controls).
// node tests/touchcancel.mjs
import { open } from './harness.mjs';
const fails = [], out = {};
const check = (n, ok, info) => { out[n] = ok ? 'ok' : 'FAIL ' + JSON.stringify(info); if (!ok) fails.push(n); };
const { browser, page, errors } = await open({ w: 915, h: 412, touch: true });
const cdp = await page.context().newCDPSession(page);
let fingers = [];
// finger events reach the page on the next real frame (the game clock is fake), so wait a moment after each
const send = async (type) => { await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: fingers.map((f) => ({ x: f.x, y: f.y, id: f.id })) }); await page.waitForTimeout(35); };
const down = async (id, x, y) => { fingers.push({ id, x, y }); await send('touchStart'); };
const up = async (id) => { fingers = fingers.filter((q) => q.id !== id); await send('touchEnd'); };
const cancel = async () => { fingers = []; await send('touchCancel'); };
const step = (n) => page.evaluate((n) => window.__step(n), n);
const ev = (fn, arg) => page.evaluate(fn, arg);
const center = (sel) => ev((sel) => { const b = document.querySelector(sel).getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; }, sel);
// count the keys the touch buttons press and the shots a tap fires
const counts = () => ev(() => { const F = window.__frontline, k = F.G.profile.settings.keys; return { reload: F.__k[k.reload] || 0, jump: F.__k[k.jump] || 0, shots: F.__m }; });
const reset = () => ev(() => { window.__frontline.__k = {}; window.__frontline.__m = 0; });

await ev(() => {
  const F = window.__frontline, G = F.G, s = G.profile.settings; s.tapFire = true; s.killcam = false;
  F.deploy({ mode: 'tdm', map: 'yard', skill: 5, count: 2 }); window.__step(240);
  G.match.rules = { passive: true }; for (const b of G.bots) { b.x = 999; b.z = 999; }
  const h = F.input.h, kd = h.onKeyDown, md = h.onMouseDown;
  h.onKeyDown = function (code, e) { F.__k[code] = (F.__k[code] || 0) + 1; return kd.call(this, code, e); };
  h.onMouseDown = function (b) { F.__m++; return md.call(this, b); };
  F.__k = {}; F.__m = 0;
});
await step(10);
const rl = await center('.t-reload'), cr = await center('.t-crouch'), jp = await center('.t-jump'), look = [600, 150];

// Reload: cancelled = nothing; a tap reloads
await down(1, ...rl); await step(2); await cancel(); await step(3);
const c1 = await counts();
await down(1, ...rl); await step(2); await up(1); await step(3);
const c2 = await counts();
check('cancelled Reload does nothing', c1.reload === 0, c1);
check('a Reload tap still reloads', c2.reload === 1, c2);

// look side, tap to fire on: a cancelled quick tap doesn't shoot; a real one does
await reset();
await down(2, ...look); await step(1); await cancel(); await step(3);
const c3 = await counts();
await step(30);
await down(2, ...look); await step(1); await up(2); await step(3);
const c4 = await counts();
check('cancelled look tap does not shoot', c3.shots === 0, c3);
check('a look tap still shoots (tap to fire)', c4.shots === 1, c4);

// Crouch: cancelled = no toggle; a tap crouches
const crouchKey = () => ev(() => { const F = window.__frontline; return !!F.input.keys[F.G.profile.settings.keys.crouch]; });
await down(3, ...cr); await step(2); await cancel(); await step(3);
const k1 = await crouchKey();
await down(3, ...cr); await step(2); await up(3); await step(3);
const k2 = await crouchKey();
await down(3, ...cr); await step(2); await up(3); await step(3); // stand up again
check('cancelled Crouch does not toggle', k1 === false, k1);
check('a Crouch tap still crouches', k2 === true, k2);

// Jump held while you die, lifted after the respawn: dropped
await reset();
await down(4, ...jp); await step(2);
const life = await ev(() => {
  const F = window.__frontline, G = F.G, P = G.player, kb = G.bots.find((q) => q.alive && q.team !== P.team);
  kb.x = P.x + 6; kb.z = P.z; kb.y = P.y; P.protectUntil = 0; F.damage(P, 999, kb, { weapon: 'm4', sx: kb.x, sz: kb.z });
  const dead = G.state; let n = 0; while (G.state === 'dead' && n++ < 600) window.__step(1); window.__step(5);
  return { dead, after: G.state, alive: P.alive };
});
await up(4); await step(3);
const c5 = await counts();
check('died and respawned while holding Jump', life.dead === 'dead' && life.after === 'playing' && life.alive, life);
check('Jump held through death does nothing on lift', c5.jump === 0, c5);

check('no page errors', !errors.length, errors.slice(0, 3));
console.log(JSON.stringify(out, null, 1)); console.log(fails.length ? 'FAILED: ' + fails.join(', ') : 'ALL OK touchcancel');
process.exitCode = fails.length ? 1 : 0;
await browser.close();
