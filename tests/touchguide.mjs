// First-match phone guide (Brian picked A, 2026-12-16): shows once on a phone's first solo match, with its rings on the
// real stick and fire button; you can't be hurt while it shows; "Got it" closes it for good; never in multiplayer;
// never on computers. Brian 12-20: a solo match is frozen until Got it (clock, bots, no pause menu; a tap on the
// game doesn't start it). Run: node tests/touchguide.mjs
import { open } from './harness.mjs';
const fails = [];
const check = (name, ok, info) => { if (!ok) fails.push(name + (info !== undefined ? ' ' + JSON.stringify(info) : '')); };
const noFullscreen = () => { Element.prototype.requestFullscreen = function () { return Promise.resolve(); }; };

for (const [w, h] of [[915, 412], [640, 360]]) {
  const { browser, page, errors } = await open({ w, h, touch: true, guide: true });
  await page.evaluate(noFullscreen);
  const r = await page.evaluate(() => {
    const F = window.__frontline, G = F.G, $ = (id) => document.getElementById(id), out = {};
    const shown = () => !$('touchGuide').classList.contains('hidden');
    const near = (a, b) => { const x = a.getBoundingClientRect(), y = b.getBoundingClientRect(); return Math.abs((x.left + x.right) / 2 - (y.left + y.right) / 2) < 3 && Math.abs((x.top + x.bottom) / 2 - (y.top + y.bottom) / 2) < 3; };
    const inside = (el) => { const b = el.getBoundingClientRect(); return b.left >= 0 && b.top >= 0 && b.right <= innerWidth && b.bottom <= innerHeight; };
    window.__step(5); F.ui.showScreen('menu');
    F.deploy({ mode: 'ffa', map: 'yard', skill: 5, count: 3 }); window.__step(30);
    out.first = shown();
    out.rings = near(document.querySelector('.tg-r-stick'), document.querySelector('#touchUI .t-stick')) && near(document.querySelector('.tg-r-fire'), document.querySelector('#touchUI .t-fire'));
    out.tagsOnScreen = [...document.querySelectorAll('#touchGuide .tg-tag, #touchGuide .tg-ok')].every(inside);
    const tags = [...document.querySelectorAll('#touchGuide .tg-tag')].map((e) => e.getBoundingClientRect());
    out.noOverlap = tags.every((a, i) => tags.every((b, j) => i === j || a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top));
    out.protected = G.player.protectUntil > G.now;
    const bots = () => G.units.filter((u) => u !== G.player).map((u) => [u.x.toFixed(2), u.z.toFixed(2)].join()).join('|');
    const t0 = G.now, b0 = bots(), menu0 = () => $('pause').classList.contains('hidden');
    window.__step(240); out.stillProtected = G.player.protectUntil > G.now && G.player.alive;
    out.held = G.state === 'paused' && G.now === t0 && bots() === b0 && menu0();
    const cv = document.querySelector('#game canvas') || document.querySelector('canvas'); cv.dispatchEvent(new MouseEvent('click', { bubbles: true })); window.__step(10);
    out.tapKeepsHold = G.state === 'paused' && shown() && menu0();
    out.sprintTipHidden = !document.querySelector('#touchUI .t-tip').classList.contains('show');
    document.querySelector('#touchGuide .tg-ok').click(); window.__step(2);
    out.closed = !shown(); out.saved = G.profile.settings.touchGuide === 1;
    const t1 = G.now; window.__step(60); out.startsAfter = G.state !== 'paused' && G.now > t1;
    F.deploy({ mode: 'ffa', map: 'yard', skill: 5, count: 3 }); window.__step(30); out.secondMatch = shown();
    // fresh profile, but multiplayer: no guide
    G.profile.settings.touchGuide = 0;
    return out;
  });
  check(`${w}x${h} guide shows on the first solo match`, r.first, r);
  check(`${w}x${h} rings sit on the real stick and fire button`, r.rings, r);
  check(`${w}x${h} labels and Got it on screen`, r.tagsOnScreen, r);
  check(`${w}x${h} labels don't overlap`, r.noOverlap, r);
  check(`${w}x${h} can't be hurt while reading`, r.protected && r.stillProtected, r);
  check(`${w}x${h} sprint tip waits`, r.sprintTipHidden, r);
  check(`${w}x${h} match frozen while the guide shows (clock, bots), no pause menu`, r.held, r);
  check(`${w}x${h} a tap on the game doesn't start it`, r.tapKeepsHold, r);
  check(`${w}x${h} match starts after Got it`, r.startsAfter, r);
  check(`${w}x${h} Got it closes and is remembered`, r.closed && r.saved && !r.secondMatch, r);
  if (errors.length) fails.push(`${w}x${h} page errors: ${errors.slice(0, 3).join(' | ')}`);
  await browser.close();
}
// computers never see it
{
  const { browser, page } = await open({ w: 1280, h: 720 });
  const r = await page.evaluate(() => { const F = window.__frontline; window.__step(5); F.ui.showScreen('menu'); F.deploy({ mode: 'ffa', map: 'yard', skill: 5, count: 3 }); window.__step(30); const g = document.getElementById('touchGuide'); return !g || g.classList.contains('hidden'); });
  check('computer: no guide', r);
  await browser.close();
}
if (fails.length) { console.log('FAIL touchguide\n' + fails.join('\n')); process.exit(1); }
console.log('ALL OK touchguide');
