// End-of-match replay: the kill that ends the match is replayed ("Final kill"), any key skips, then the end screen.
// Phones (PH-1, Duet find pass 2026-12): the replay says "Tap to skip"; a tap on its banner skips it, a tap elsewhere doesn't
// (the touch controls are hidden during the replay, so taps used to do nothing at all).
import { open } from './harness.mjs';
const { browser, page, errors } = await open({ w: 320, h: 240 });
const r = await page.evaluate(() => {
  const F = window.__frontline, G = F.G, o = {}; F.input.freeLook = true;
  const run = (skip) => {
    F.deploy({ mode: 'ffa', map: 'yard', skill: 5, count: 3 }); window.__step(300);
    G.match.scoreLimit = 1; const P = G.player, b = G.bots.find((q) => q.alive); b.protectUntil = 0; b.x = P.x + 6; b.z = P.z; window.__step(30);
    F.damage(b, 999, P, { weapon: 'm4', zone: 'head', headshot: true, dist: 6 });
    const a = { state: G.state, tag: document.querySelector('#killcam .kc-tag b').textContent, vis: !document.getElementById('killcam').classList.contains('hidden') };
    if (skip) { window.__step(70); /* keys skip only after the first second (2026-11-16) */ window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyQ' })); window.__step(3); a.afterSkip = G.state; }
    else { let n = 0; while (G.state === 'finale' && n++ < 600) window.__step(1); a.frames = n; a.after = G.state; }
    a.endShown = !document.getElementById('end').classList.contains('hidden');
    return a;
  };
  o.full = run(false); o.skip = run(true);
  return o;
});
let ok = r.full.state === 'finale' && r.full.tag === 'Final kill' && r.full.vis && r.full.after === 'ended' && r.full.frames > 60 && r.full.endShown && r.skip.afterSkip === 'ended';
const errs = [...errors];
await browser.close();

// ---- phone (PH-1): tap the banner to skip ----
{
  const { browser, page, errors } = await open({ w: 915, h: 412, touch: true });
  const cdp = await page.context().newCDPSession(page);
  // finger events reach the page on the next real frame (the game clock is fake), so wait a moment after each
  const touch = async (type, x, y) => { await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] }); await page.waitForTimeout(35); };
  const tapAt = async ([x, y]) => { await touch('touchStart', x, y); await touch('touchEnd'); await page.evaluate(() => window.__step(3)); };
  const p0 = await page.evaluate(() => {
    const F = window.__frontline, G = F.G; G.profile.settings.killcam = true;
    F.deploy({ mode: 'ffa', map: 'yard', skill: 5, count: 3 }); window.__step(300);
    G.match.scoreLimit = 1; const P = G.player, b = G.bots.find((q) => q.alive); b.protectUntil = 0; b.x = P.x + 6; b.z = P.z; window.__step(30);
    F.damage(b, 999, P, { weapon: 'm4', zone: 'head', headshot: true, dist: 6 });
    window.__step(70); // a tap skips only after the first second, like a key
    const t = document.querySelector('#killcam .kc-tag').getBoundingClientRect();
    return { state: G.state, hint: getComputedStyle(document.querySelector('#killcam .kc-tag small'), '::after').content, ban: [t.x + t.width / 2, t.y + t.height / 2] };
  });
  await tapAt([150, 330]); // the stick's corner: not the banner
  const p1 = await page.evaluate(() => window.__frontline.G.state);
  await tapAt(p0.ban);
  const p2 = await page.evaluate(() => ({ state: window.__frontline.G.state, end: !document.getElementById('end').classList.contains('hidden') }));
  r.phone = { p0, p1, p2 };
  ok = ok && p0.state === 'finale' && /Tap to skip/.test(p0.hint) && p1 === 'finale' && p2.state === 'ended' && p2.end;
  errs.push(...errors);
  await browser.close();
}
ok = ok && !errs.length;
console.log(JSON.stringify(r), ok ? 'ALL OK' : 'FAILED', 'ERRORS', errs.slice(0, 3));
process.exitCode = ok ? 0 : 1; // exit non-zero on FAIL
