// End screen: a K/D board for every mode; an Infection timer win goes straight to the end screen (no stale replay).
// GP-8 (Duet find pass, 2026-12): a timed Sandbox ends as "Time's up" (it said "Overrun, wave 0") and adds nothing to
// Career; the practice range adds nothing either.
// GP-13: losing your last Survival life, then restarting within 1.6 s, must not end the new match.
import { open } from './harness.mjs';
const { browser, page, errors } = await open({ w: 1280, h: 720 });
const out = {};
for (const [mode, map, count] of [['infection', 'gorge', 5], ['gungame', 'yard', 3], ['ctf', 'yard', 3], ['zombies', 'yard', 0], ['dom', 'outpost', 3], ['snd', 'yard', 2]]) {
  out[mode] = await page.evaluate(([mode, map, count]) => {
    const F = window.__frontline, G = F.G; F.input.freeLook = true;
    F.deploy({ mode, map, skill: 5, count }); window.__step(240);
    const P = G.player; P.protectUntil = 1e9;
    if (mode === 'infection') { G.match.time = 0.5; for (let i = 0; i < 400 && G.state !== 'ended'; i++) { if (P.team === 1) P.team = 0; window.__step(1); } }
    else { F.endMatch('limit'); for (let i = 0; i < 600 && G.state !== 'ended'; i++) window.__step(1); }
    return [G.state, document.querySelectorAll('#endBoard tr').length, document.getElementById('endTitle').textContent];
  }, [mode, map, count]);
}
const sb = await page.evaluate(() => {
  const F = window.__frontline, G = F.G, c = G.profile.career, before = JSON.stringify(c), xp = G.profile.xp;
  F.deploy({ mode: 'sandbox', map: 'yard', skill: 5, count: 3, limits: { sandbox: { time: 5 } } }); window.__step(240);
  G.player.protectUntil = 1e9; G.match.time = 0.5;
  for (let i = 0; i < 600 && G.state !== 'ended'; i++) window.__step(1);
  const r = { state: G.state, title: document.getElementById('endTitle').textContent, detail: document.getElementById('endDetail').textContent, career: JSON.stringify(G.profile.career) === before, xp: G.profile.xp === xp };
  F.deploy({ mode: 'range', map: 'range', skill: 5, count: 0 }); window.__step(240); F.endMatch('limit');
  for (let i = 0; i < 600 && G.state !== 'ended'; i++) window.__step(1);
  r.rangeCareer = JSON.stringify(G.profile.career) === before;
  return r;
});
out.sandbox = sb;
await page.evaluate(() => {
  const F = window.__frontline, G = F.G;
  F.deploy({ mode: 'survival', map: 'yard', skill: 5, count: 0 }); window.__step(240);
  G.match.lives = 1; G.player.protectUntil = 0; F.damage(G.player, 9999, null, { weapon: 'frag' }); window.__step(2);
  F.deploy({ mode: 'survival', map: 'yard', skill: 5, count: 0 }); window.__step(30); // restart at once
});
await new Promise((r) => setTimeout(r, 2200)); // the old 1.6 s end timer (real time) has fired by now
out.restart = await page.evaluate(() => { window.__step(5); const G = window.__frontline.G; return { ended: G.match.ended, state: G.state }; });
await page.screenshot({ path: '/tmp/endboard.png' });
const restartOk = !out.restart.ended && out.restart.state !== 'ended';
const sbOk = sb.state === 'ended' && /Time/.test(sb.title) && !/wave/i.test(sb.detail) && sb.career && sb.xp && sb.rangeCareer;
const ok = Object.entries(out).every(([k, v]) => k === 'sandbox' || k === 'restart' || (v[0] === 'ended' && v[1] >= 2)) && out.infection[2] === 'Victory' && sbOk && restartOk;
console.log(JSON.stringify(out), ok && !errors.length ? 'PASS endboard' : 'FAIL endboard', errors.slice(0, 3));
process.exitCode = ok && !errors.length ? 0 : 1; // exit non-zero on FAIL
await browser.close();
