// GP-1 + GP-2 (Duet find pass, 2026-12): on a phone in Search & Destroy, standing on a bomb site shows the
// "Hold Use to plant" hint and the Use button, and holding Use plants the bomb (it used to act only on lift, so a
// hold did nothing, and the hint was wiped every frame, which also hid the Use button). A quick tap on Use still acts
// once on lift. node tests/usehold.mjs
import { open } from './harness.mjs';
const fails = [], out = {};
const check = (n, ok, info) => { out[n] = ok ? 'ok' : 'FAIL ' + JSON.stringify(info); if (!ok) fails.push(n); };
const { browser, page, errors } = await open({ w: 915, h: 412, touch: true });
const cdp = await page.context().newCDPSession(page);
let fingers = [];
const send = async (type) => { await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: fingers.map((f) => ({ x: f.x, y: f.y, id: f.id })) }); await page.waitForTimeout(35); };
const down = async (id, x, y) => { fingers.push({ id, x, y }); await send('touchStart'); };
const up = async (id) => { fingers = fingers.filter((q) => q.id !== id); await send('touchEnd'); };
const step = (n) => page.evaluate((n) => window.__step(n), n);
const ev = (fn, arg) => page.evaluate(fn, arg);

// solo S&D, round 1: the player attacks (team 0). Bots far away and passive, the player on the target site.
const r0 = await ev(() => {
  const F = window.__frontline, G = F.G;
  F.deploy({ mode: 'snd', map: 'yard', skill: 5, count: 3 }); window.__step(300);
  G.match.rules = { passive: true }; for (const b of G.bots) { b.x = 999; b.z = 999; }
  const P = G.player, h = G.match.hook, att = h.netState()[1], g = h.botGoal({ team: att, id: 0 });
  P.x = g.x; P.z = g.z - 1.2; P.y = g.y; P.protectUntil = 1e9;
  window.__step(20);
  const use = document.querySelector('[data-t="use"]');
  return { team: P.team, att, prompt: document.getElementById('prompt').textContent.trim(), useShown: !!use && getComputedStyle(use).display !== 'none' && use.getBoundingClientRect().width > 0 };
});
check('player attacks in round 1', r0.team === r0.att, r0);
check('site hint shows (phone wording)', /Hold\s*Use\s*to plant/.test(r0.prompt), r0);
check('Use button shows on the site', r0.useShown, r0);

const c = await ev(() => { const b = document.querySelector('[data-t="use"]').getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; });
// a quick tap on Use still acts once, on lift (key pressed and released, nothing left held)
const r2 = await ev(() => { const F = window.__frontline; F.__downs = 0; const h = F.input.h, o = h.onKeyDown; h.onKeyDown = function (code, e) { if (code === F.G.profile.settings.keys.interact) F.__downs++; return o.call(this, code, e); }; return true; });
await down(6, c[0], c[1]); await step(3); await up(6); await step(3);
const r3 = await ev(() => ({ downs: window.__frontline.__downs, held: !!window.__frontline.input.keys[window.__frontline.G.profile.settings.keys.interact] }));
check('a quick tap acts once and lets go', r2 && r3.downs === 1 && r3.held === false, r3);
// hold Use for ~4 s of game time (plant takes 3 s, plus the short hold delay)
await down(5, c[0], c[1]);
let mid = '';
for (let i = 0; i < 16; i++) { await step(15); if (i === 8) mid = await ev(() => document.getElementById('prompt').textContent.trim()); }
await up(5); await step(4);
const r1 = await ev(() => ({ bomb: window.__frontline.G.match.hook.netState()[4], held: !!window.__frontline.input.keys[window.__frontline.G.profile.settings.keys.interact] }));
check('progress shows while holding', /Planting… \d+%/.test(mid), mid);
check('holding Use plants the bomb', Array.isArray(r1.bomb), r1);
check('Use key is let go after lifting', r1.held === false, r1);

check('no page errors', !errors.length, errors.slice(0, 3));
console.log(JSON.stringify(out, null, 1)); console.log(fails.length ? 'FAILED: ' + fails.join(', ') : 'ALL OK usehold');
process.exitCode = fails.length ? 1 : 0;
await browser.close();
