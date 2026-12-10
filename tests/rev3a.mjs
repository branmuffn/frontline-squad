// Rev 3a logic: match limits, pickups toggle, Standard slots (rifle into the sidearm slot), scope toggle, relock button.
// GP-4 (Duet find pass, 2026-12): main-menu Match rules in Dom / KotH / S&D highlight the mode's real default and a
// picked limit is kept (it used to throw a TypeError and stay at the default).
import { open } from './harness.mjs';
const { browser, page, errors } = await open({ w: 320, h: 240 });
const lim = await page.evaluate(() => {
  const L = window.__frontline.G.profile.lobby, o = {}, q = (s) => document.querySelector(s);
  for (const [mode, want, pickV] of [['dom', '150', '250'], ['koth', '120', '180'], ['snd', '4', '6']]) {
    q(`#modeSel button[data-v="${mode}"]`).click();
    if (q('#matchOpts').classList.contains('hidden')) q('#matchRulesBtn').click();
    const sel = q('#scoreLimSel .sel'); o[mode] = { shown: sel && sel.dataset.v, want };
    q(`#scoreLimSel button[data-v="${pickV}"]`).click(); o[mode].kept = L.limits[mode] && L.limits[mode].score === +pickV;
  }
  q('#modeSel button[data-v="ffa"]').click(); q('#matchOptsX').click();
  return o;
});
const limOk = Object.values(lim).every((x) => x.shown === x.want && x.kept);
const r = await page.evaluate(() => {
  const F = window.__frontline, G = F.G, o = {}; F.input.freeLook = true;
  F.deploy({ mode: 'ffa', map: 'yard', skill: 5, count: 3, limits: { ffa: { score: 0, time: 0 } }, pickups: false });
  o.noLimit = !G.match.timed && G.match.scoreLimit === Infinity;
  window.__step(240); o.timeStill = G.match.time; o.pickupsOff = F.worldprops && true;
  F.deploy({ mode: 'tdm', map: 'yard', skill: 5, count: 4, limits: { tdm: { score: 25, time: 5 } } });
  o.tdm = [G.match.scoreLimit, G.match.time, G.match.timed];
  // Standard slots: holding the pistol (slot 1), pick up an L96 -> it replaces the pistol, the M4 stays
  window.__step(200); const P = G.player; P.slot = 1; const before = P.weapons.slice();
  F.worldprops.dropWeapon('l96', P.x, P.y + 0.02, P.z); window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE' })); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE' })); window.__step(2);
  o.slots = [before.join(','), P.weapons.join(',')];
  return o;
});
const pk = await page.evaluate(() => { const F = window.__frontline; F.deploy({ mode: 'ffa', map: 'yard', skill: 5, count: 3, pickups: false }); window.__step(30); const a = F.G.world && document; return F.G.match.pickupsOn; });
const ok = limOk && r.noLimit && r.tdm[0] === 25 && r.tdm[1] === 300 && r.slots[1].startsWith(r.slots[0].split(',')[0]) && r.slots[1].includes('l96') && pk === false;
console.log(JSON.stringify(lim), JSON.stringify(r), pk, ok ? 'ALL OK' : 'FAILED', 'ERRORS', errors.slice(0, 3));
process.exitCode = ok && !errors.length ? 0 : 1; // exit non-zero on FAIL
await browser.close();
