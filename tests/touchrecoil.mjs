// Phones (Brian 12-20): recoil returns to where you aimed (no permanent climb), sniper / marksman kick halved; computers
// unchanged (part of the kick stays until you pull down). Run: node tests/touchrecoil.mjs
import { open } from './harness.mjs';
const fails = [];
const check = (name, ok, info) => { if (!ok) fails.push(name + (info !== undefined ? ' ' + JSON.stringify(info) : '')); };
async function climb(touch, wid) {
  const { browser, page, errors } = await open({ w: touch ? 915 : 320, h: touch ? 412 : 240, touch });
  const r = await page.evaluate((wid) => {
    const F = window.__frontline, G = F.G; F.input.freeLook = true;
    F.deploy({ mode: 'sandbox', map: 'yard', difficulty: 'normal', count: 0 }); window.__step(240);
    const P = G.player; P.weapons[0] = wid; P.ammo[wid] = { mag: 10, res: 10 };
    Object.assign(P, { pitch: 0, recoilP: 0, slot: 0, switchStart: -10, adsT: 1 }); window.__step(30); P.pitch = 0; P.recoilP = 0;
    let peak = 0; F.input.fire = true; window.__step(2); F.input.fire = false;
    for (let i = 0; i < 6; i++) { window.__step(1); peak = Math.max(peak, P.pitch + P.recoilP); }
    window.__step(180); // well past the recovery
    return { shots: G.match.stats.shots, peak: +peak.toFixed(4), settled: +(P.pitch + P.recoilP).toFixed(4) };
  }, wid);
  await browser.close(); return { ...r, errors };
}
const pc = await climb(false, 'l96'), ph = await climb(true, 'l96'), phM4 = await climb(true, 'm4'), pcM4 = await climb(false, 'm4');
check('computer L96 shot', pc.shots >= 1, pc); check('phone L96 shot', ph.shots >= 1, ph);
check('computer: L96 aim stays raised (unchanged)', pc.settled > 0.01, pc);
check('phone: L96 aim comes back to where you aimed', Math.abs(ph.settled) < 0.001, ph);
check('phone: L96 kick about half of the computer one', ph.peak > 0 && ph.peak < pc.peak * 0.6, { ph, pc });
check('phone: M4 aim comes back too', Math.abs(phM4.settled) < 0.001 && phM4.shots >= 1, phM4);
check('computer: M4 unchanged (some stays)', pcM4.settled > 0.001, pcM4);
for (const x of [pc, ph, phM4, pcM4]) if (x.errors.length) fails.push('page errors: ' + x.errors.slice(0, 2).join(' | '));
if (fails.length) { console.log('FAIL touchrecoil\n' + fails.join('\n')); process.exit(1); }
console.log('ALL OK touchrecoil');
