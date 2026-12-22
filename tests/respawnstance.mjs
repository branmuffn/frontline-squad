// A new life starts standing (Brian 12-20: on a phone he died crouched and came back crouched).
// Bots too: one that dies crouched in cover comes back standing. Keyboard: Ctrl/C held through a death is let go at the
// respawn (press again to crouch). Run: node tests/respawnstance.mjs
import { open } from './harness.mjs';
const fails = [];
const check = (name, ok, info) => { if (!ok) fails.push(name + (info !== undefined ? ' ' + JSON.stringify(info) : '')); };

const { browser, page, errors } = await open({ w: 320, h: 240 });
const r = await page.evaluate(() => {
  const F = window.__frontline, G = F.G, out = {};
  F.input.freeLook = true;
  F.deploy({ mode: 'ffa', map: 'yard', skill: 5, count: 3 }); window.__step(200);
  const P = G.player;
  const k = (a) => G.profile.settings.keys[a];
  // player: crouch key held (as the phone's Crouch toggle does), then killed
  F.input.keys[k('crouch')] = true; window.__step(10); out.crouchedBefore = P.crouch;
  P.protectUntil = 0; F.damage(P, 999, null, { weapon: 'm4', sx: P.x + 5, sz: P.z });
  for (let i = 0; i < 60 && !(P.alive && G.state === 'playing'); i++) { window.__step(30); window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' })); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' })); }
  window.__step(10);
  out.player = { alive: P.alive, crouch: P.crouch, key: !!F.input.keys[k('crouch')] };
  // bot: wants to crouch (in cover) when it dies
  const b = G.bots.find((q) => q.alive);
  b.crouch = b.brain.wantCrouch = true; out.botCrouchedBefore = b.crouch; // set right before the death: a frame later a patrolling bot has stood up again
  b.protectUntil = 0; F.damage(b, 999, P, { weapon: 'm4', sx: b.x + 5, sz: b.z });
  let n = 0; while (!b.alive && n++ < 400) window.__step(5);
  out.bot = { alive: b.alive, crouch: b.crouch, want: b.brain.wantCrouch };
  return out;
});
check('player: was crouched', r.crouchedBefore, r);
check('player: respawns standing, crouch key let go', r.player.alive && !r.player.crouch && !r.player.key, r);
check('bot: was crouched', r.botCrouchedBefore, r);
check('bot: respawns standing', r.bot.alive && !r.bot.crouch && !r.bot.want, r);
if (errors.length) fails.push('page errors: ' + errors.slice(0, 3).join(' | '));
await browser.close();
if (fails.length) { console.log('FAIL respawnstance\n' + fails.join('\n')); process.exit(1); }
console.log('ALL OK respawnstance');
