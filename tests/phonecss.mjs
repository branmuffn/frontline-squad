// Phone-only CSS and page rules from the Duet find pass (2026-12), checked in the source without a browser:
//  PH-4 no pinch / double-tap zoom on phones (viewport tag + touch-action), scroll lists still pan.
//  PH-5 no pull-to-refresh on phones (overscroll-behavior on html and body), no touch gestures on the 3D view.
//  PH-6 short phones: the Sandbox / Range Weapons button clear of 180° Turn, Chat, the stick and the radar.
//  PH-9 a long press on a Loadout gun picture doesn't open the browser's image menu.
//  PH-10 phone main menu buttons have a minimum height, not a fixed one (Firefox font scaling).
//  PH-11 hover looks only where there is a real hover (computers with a mouse keep them).
//  PH-12 the Exit full screen button's font rule is valid.
//  PF-5 phone menu screens don't blur the live 3D view behind them (computers still do).
//  PH-10 A-lite (Brian 2026-12-16): phone score box 67%, button labels 10 px, kill feed HS tag 10.5 px on screen.
//  Q59 C phones: the kill feed sits top left under the health bar, not over the top-right buttons (computers unchanged).
// Computers must stay unchanged, so every phone rule must be under body.touch. node tests/phonecss.mjs
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const read = (f) => fs.readFileSync(path.join(HERE, '..', f), 'utf8');
const fails = [], out = {};
const check = (n, ok, info) => { out[n] = ok ? 'ok' : 'FAIL ' + JSON.stringify(info); if (!ok) fails.push(n); };

// tiny CSS reader: every rule with its selectors, its @media (or '' at top level) and its declarations
function parseCss(src) {
  src = src.replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = [], stack = [];
  let buf = '';
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (c === '{') {
      const head = buf.trim(); buf = '';
      if (head.startsWith('@')) { stack.push(head); continue; }
      const end = src.indexOf('}', i); const body = src.slice(i + 1, end); i = end;
      const decls = {};
      for (const d of body.split(';')) { const k = d.indexOf(':'); if (k > 0) decls[d.slice(0, k).trim().toLowerCase()] = d.slice(k + 1).trim().replace(/\s+/g, ' '); }
      rules.push({ media: stack.filter((h) => h.startsWith('@media')).join(' & '), sels: head.split(',').map((s) => s.trim().replace(/\s+/g, ' ')), decls });
    } else if (c === '}') { stack.pop(); buf = ''; }
    else buf += c;
  }
  return rules;
}
const css = parseCss(read('src/styles.css'));
// the declarations a selector gets from rules that name it exactly (later rules win), in one @media context
const decl = (sel, media = '') => Object.assign({}, ...css.filter((r) => r.media === media && r.sels.includes(sel)).map((r) => r.decls));
const html = read('index.html');

// ---- PH-4: pinch zoom ----
{
  const vp = (/<meta name="viewport" content="([^"]*)"/.exec(html) || [])[1] || '';
  check('PH-4 viewport tag: maximum-scale=1, still device width', /maximum-scale=1(\D|$)/.test(vp) && /width=device-width/.test(vp) && /viewport-fit=cover/.test(vp), vp);
  const ta = decl('body.touch')['touch-action'];
  check('PH-4 body.touch: pans only (no pinch-zoom, no double-tap zoom)', ta === 'pan-x pan-y', ta);
  check('PH-4 computers: body / html have no touch-action', !decl('body')['touch-action'] && !decl('html')['touch-action'], decl('body'));
  const pb = decl('body.touch .panel.fit > .pbody', '@media (max-height: 560px)')['touch-action'];
  check('PH-4 phone panel bodies still scroll up and down', pb === 'pan-y', pb);
}

// ---- PH-5: pull-to-refresh ----
{
  const h = decl('html:has(> body.touch)')['overscroll-behavior'], b = decl('body.touch')['overscroll-behavior'];
  check('PH-5 phones: no pull-to-refresh (html and body)', h === 'none' && b === 'none', { h, b });
  const c = decl('body.touch #game canvas')['touch-action'];
  check('PH-5 phones: the 3D view takes no pans or zooms', c === 'none', c);
  check('PH-5 computers: no overscroll-behavior on html / body', !decl('html')['overscroll-behavior'] && !decl('body')['overscroll-behavior'] && !decl('#game canvas')['touch-action'], [decl('html'), decl('#game canvas')]);
}

// ---- PH-6: short phones (320-340 px tall): the Weapons button must not cover 180° Turn ----
{
  // px from a CSS length: "calc(104px + env(...))" -> 104; "clamp(158px, 100% - 172px, 186px)" -> for a screen H px tall
  const px = (v, H) => {
    const c = /clamp\((\d+)px, 100% - (\d+)px, (\d+)px\)/.exec(v); if (c) return Math.min(+c[3], Math.max(+c[1], H - +c[2]));
    const m = /(-?\d+(?:\.\d+)?)px/.exec(v); return m ? +m[1] : NaN;
  };
  const SHORT = '@media (max-height: 340px)';
  const arm = { ...decl('.t-armory'), ...decl('.t-armory', SHORT) }, turn = decl('.t-turn'), chat = decl('.t-chat');
  const box = (l, t, w, h) => ({ l, t, r: l + w, b: t + h });
  const hit = (a, b) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
  const bad = [];
  for (const H of [320, 330, 340]) {
    // Weapons: "WEAPONS" + icon is ~110 px wide; take 130 to be safe
    const A = box(px(arm.left, H), px(arm.top, H), 130, px(arm.height, H));
    const T = box(px(turn.left, H), H - px(turn.bottom, H) - px(turn.height, H), px(turn.width, H), px(turn.height, H));
    const C = box(px(chat.left, H), px(chat.top, H), px(chat.width, H), px(chat.height, H));
    const stickTop = H - px(decl('.t-stick').bottom, H) - px(decl('.t-stick').height, H);
    if (hit(A, T)) bad.push(`${H}: Weapons covers 180° Turn`);
    if (hit(A, C)) bad.push(`${H}: Weapons covers Chat`);
    if (A.b > stickTop) bad.push(`${H}: Weapons reaches the stick`);
    if (hit(A, box(12, 8, 84, 84))) bad.push(`${H}: Weapons over the radar`); // the phone radar: 84 px, 12 px from the left, 8 from the top
  }
  check('PH-6 short phones: Weapons clear of 180° Turn, Chat, the stick and the radar', !bad.length && arm.right === 'auto', { bad, arm });
  const mp = decl('#touchUI.t-mp .t-armory', SHORT).right;
  check('PH-6 short phones, multiplayer: Weapons placed from the left only (no stretched button)', mp === 'auto', mp);
}

// ---- PH-9: gun card pictures ----
{
  const d = decl('body.touch .lo-card img');
  check('PH-9 phones: gun card pictures let the touch through (no image menu on a long press)', d['pointer-events'] === 'none' && d['-webkit-touch-callout'] === 'none', d);
  check('PH-9 computers: gun card pictures unchanged', !decl('.lo-card img')['pointer-events'], decl('.lo-card img'));
}

// ---- PH-10: phone main menu buttons grow with enlarged text instead of overflowing ----
{
  const PH = '@media (max-height: 560px)', bad = {};
  for (const sel of ['body.touch #menu .modes button', 'body.touch #menu .menu-nav button']) {
    const d = decl(sel, PH);
    // at least 34 px, never a fixed height: content at normal font sizes is ~18 px (12 px text), so they stay 34 px
    if (d['min-height'] !== '34px' || (d.height && d.height !== 'auto')) bad[sel] = d;
  }
  check('PH-10 phone menu buttons: at least 34 px, not fixed', !Object.keys(bad).length, bad);
}

// ---- PH-11: hover looks only with a real hover (a tap left them stuck on phones) ----
{
  const all = css.filter((r) => r.sels.some((x) => x.includes(':hover')));
  const loose = all.filter((r) => !/\(hover: hover\)/.test(r.media)).map((r) => r.sels.join(', '));
  check('PH-11 every :hover rule is inside @media (hover: hover)', all.length >= 8 && !loose.length, { n: all.length, loose });
}

// ---- PH-12: the Exit full screen button's font ----
{
  const f = decl('.exit-full').font || '';
  // "inherit" (or any CSS-wide keyword) can't be mixed into the font shorthand: the browser drops the whole declaration
  check('PH-12 Exit full screen font is a valid shorthand in the game font', f === '600 12px/1 var(--font)' && !/\b(inherit|initial|unset|revert)\b/.test(f), f);
}

// ---- PF-5: no backdrop blur behind phone menus ----
{
  const d = decl('body.touch .screen'), pc = decl('.screen');
  check('PF-5 phones: menu screens have no backdrop blur, a darker backdrop instead', d['backdrop-filter'] === 'none' && d['-webkit-backdrop-filter'] === 'none' && /rgba\(9, 12, 14, 0\.8\d?\)/.test(d.background || ''), d);
  check('PF-5 computers: menu screens still blur behind them', pc['backdrop-filter'] === 'blur(3px)' && pc.background === 'rgba(9, 12, 14, 0.7)', pc);
  // the main menu keeps its own see-through gradient on phones (an id rule outranks body.touch .screen)
  check('PF-5 main menu keeps its own backdrop', /linear-gradient/.test(decl('#menu').background || ''), decl('#menu').background);
}

// ---- Q59 C (Brian 2026-12-15): phones put the kill feed top left, under the health bar ----
{
  const kf = decl('body.touch #killfeed'), pc = decl('#killfeed');
  check('Q59 C phones: kill feed top left under health', kf.right === 'auto' && /^calc\(104px/.test(kf.left || '') && /^calc\(86px/.test(kf.top || '')
    && kf['transform-origin'] === 'top left' && kf['align-items'] === 'flex-start', kf);
  check('Q59 C computers: kill feed still top right', pc.right === '16px' && pc['align-items'] === 'flex-end', pc);
}
{ // PH-10 A-lite text sizes on phones; computers keep the full-size score box and 12 px HS tag
  const sc = decl('body.touch .score'), bl = decl('.t-btn small'), hs = decl('body.touch .kf .hs'), pcHs = decl('.kf .hs');
  check('PH-10 A-lite sizes', /scale\(0\.67\)/.test(sc.transform || '') && bl['font-size'] === '10px' && hs['font-size'] === '14px' && pcHs['font-size'] === '12px', { sc, bl, hs, pcHs });
}

console.log(JSON.stringify(out, null, 1)); console.log(fails.length ? 'FAILED: ' + fails.join(', ') : 'ALL OK phonecss');
process.exitCode = fails.length ? 1 : 0;
