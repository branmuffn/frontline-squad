// Phones show no keyboard hints (Brian 12-20: "nothing about pushing F for streak on mobile, only on the computer").
// Every menu screen, killstreaks earned at 1-25 kills (banners, "ready" chip, first-time hints), pause, armory, death:
// no visible <kbd> with a key name and no "Press X". The computer still shows F. Run: node tests/phonekeys.mjs
import { open } from './harness.mjs';
const fails = [];
const KEY = /^(?:[A-Z0-9]|Esc|Tab|Shift|Ctrl|Space|Enter|Wheel|W A S D|Mouse(?: \d)?|Left click|Right click)$/;
const grab = (page, where) => page.evaluate(([where, KEYS]) => {
  const KEY = new RegExp(KEYS), out = [];
  for (const el of document.querySelectorAll('body *')) {
    if (el.children.length && el.tagName !== 'KBD') continue;
    const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue;
    let p = el, vis = true;
    while (p) { const c = getComputedStyle(p); if (c.display === 'none' || c.visibility === 'hidden' || c.opacity === '0') { vis = false; break; } p = p.parentElement; }
    if (!vis) continue;
    const t = el.textContent.trim();
    if ((el.tagName === 'KBD' && KEY.test(t)) || /\b[Pp]ress (?:[A-Z0-9]|Esc|Tab)\b/.test(t)) out.push(`${where}: ${el.tagName} "${t.slice(0, 80)}"`);
  }
  return out;
}, [where, KEY.source]);
async function sweep(touch) {
  const { browser, page, errors } = await open({ w: touch ? 915 : 1280, h: touch ? 412 : 720, touch });
  const seen = [...await grab(page, 'menu')];
  const ids = await page.evaluate(() => [...document.querySelectorAll('section[id]')].map((e) => e.id).filter((id) => id !== 'armory'));
  for (const id of ids) { await page.evaluate((id) => { try { window.__frontline.ui.showScreen(id); } catch {} }, id); seen.push(...await grab(page, 'screen ' + id)); }
  await page.evaluate(() => { const F = window.__frontline; F.deploy({ mode: 'tdm', map: 'yard', difficulty: 'normal', count: 2 }); window.__step(120); });
  for (let n = 1; n <= 25; n++) { await page.evaluate((n) => { window.__frontline.checkStreak(n); window.__step(2); }, n); seen.push(...await grab(page, 'kills ' + n)); }
  await page.evaluate(() => window.__frontline.ui.showPause()); seen.push(...await grab(page, 'pause'));
  await page.evaluate(() => { const F = window.__frontline; F.deploy({ mode: 'sandbox', map: 'yard', difficulty: 'normal', count: 0 }); window.__step(60); F.ui.showArmory(); });
  seen.push(...await grab(page, 'armory'));
  await page.evaluate(() => { const F = window.__frontline; F.ui.showScreen('none'); F.G.state = 'playing'; F.damage(F.G.player, 999, null); window.__step(30); });
  seen.push(...await grab(page, 'death'));
  await browser.close(); return { seen: [...new Set(seen)], errors };
}
const ph = await sweep(true), pc = await sweep(false);
if (ph.seen.length) fails.push('phone shows keyboard hints:\n  ' + ph.seen.join('\n  '));
if (!pc.seen.some((s) => /"F"|Press F/.test(s))) fails.push('computer no longer shows F for killstreaks (expected it): ' + pc.seen.slice(0, 5).join(' | '));
for (const x of [ph, pc]) if (x.errors.length) fails.push('page errors: ' + x.errors.slice(0, 2).join(' | '));
if (fails.length) { console.log('FAIL phonekeys\n' + fails.join('\n')); process.exit(1); }
console.log('ALL OK phonekeys');
