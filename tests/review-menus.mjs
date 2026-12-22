// Deep review 2026-12, menus and phone controls (DR-E2 to E8, E13 to E20, E22, E23): node tests/review-menus.mjs
import fs from 'node:fs';
import { open } from './harness.mjs';
const bad = [], css = fs.readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const check = (id, ok, info = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + id + (ok ? '' : '  ' + JSON.stringify(info))); if (!ok) bad.push(id); };
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const HELP = () => {
  window.$ = (i) => document.getElementById(i); window.F = window.__frontline; window.q = (s) => document.querySelector(s);
  // presses a key on an element; true = the game blocked its normal effect
  window.key = (code, el, more) => { const o = { code, key: code.replace(/^(Key|Digit)/, ''), bubbles: true, cancelable: true, ...more }, e = new KeyboardEvent('keydown', o); el.dispatchEvent(e); el.dispatchEvent(new KeyboardEvent('keyup', o)); return e.defaultPrevented; };
  window.blocked = (codes, el) => codes.filter((c) => key(c, el));
  window.play = (cfg, n = 300) => { F.input.freeLook = true; F.deploy({ mode: 'ffa', map: 'yard', skill: 5, count: 1, ...cfg }); F.G.player.protectUntil = 1e9; window.__step(n); };
  // chosen or not: every choice button must say the same to a screen reader as its look (class sel / on) says
  window.unsaid = (box) => { const all = [...document.querySelectorAll(box + ' button')], st = (b) => b.getAttribute('aria-pressed') || b.getAttribute('aria-selected'), look = (b) => b.classList.contains('sel') || b.classList.contains('on');
    return all.length && all.some(look) && all.every((b) => st(b) === String(look(b))) ? [] : [box]; };
  window.leave = () => { if (F.G.state === 'paused') { $('quit').click(); $('quit').click(); } };
};
const { page, errors, browser } = await open({ stub: true, w: 1280, h: 720 });
const ev = (f, a) => page.evaluate(f, a);
await ev(HELP);

{ // DR-E2: keys in the pause menu and the screens opened from it
  const r = await ev(() => { const out = {}, K = ['Tab', 'Space', 'ArrowRight', 'KeyA', 'Digit1'];
    play(); out.live = blocked(['Tab', 'Space', 'ArrowRight', 'KeyA'], document.body);
    window.__step(5); key('Escape', document.body); out.state = F.G.state; out.menu = !$('pause').classList.contains('hidden');
    out.pause = blocked(K, $('resume'));
    $('pauseSettings').click(); q('#setTabs [data-tab=gameplay]').click(); $('xhEdit').click();
    out.code = blocked(['KeyF', 'KeyX', 'Digit1', 'KeyE', 'KeyV', 'KeyC'], $('xhCode')); out.all = key('KeyA', $('xhCode'), { ctrlKey: true }); out.save = key('KeyS', document.body, { ctrlKey: true });
    out.vol = key('ArrowRight', $('set_volume')); $('xhX').click(); $('settingsDone').click(); $('resume').click(); window.__step(3);
    out.again = F.G.state; out.live2 = blocked(['Tab', 'Space', 'KeyA'], document.body); window.__step(3); key('Escape', document.body); out.esc = F.G.state; leave();
    play({ mode: 'sandbox', count: 0 }); key('KeyB', document.body); out.arm = !$('armory').classList.contains('hidden'); out.armKeys = blocked(['Tab', 'Space', 'ArrowDown'], q('#armory button')); key('KeyB', document.body); out.armShut = $('armory').classList.contains('hidden') && F.G.state; key('Escape', document.body); leave(); return out; });
  check('DR-E2 the pause menu, its Settings and the weapon menu leave keys alone', r.menu && eq([r.pause, r.code, r.all, r.vol, r.armKeys], [[], [], false, false, []]), r);
  check('DR-E2 in the match game keys are still held back, Esc still pauses, B still opens and shuts the weapon menu', eq(r.live, ['Tab', 'Space', 'ArrowRight', 'KeyA']) && eq(r.live2, ['Tab', 'Space', 'KeyA']) && r.save && r.state === 'paused' && r.again === 'playing' && r.esc === 'paused' && r.arm && r.armShut === 'playing', r);
}
{ // DR-E3: a crosshair slider survives its own drag
  const r = await ev(() => { F.ui.showScreen('menu'); $('openSettings').click(); q('#setTabs [data-tab=gameplay]').click(); $('xhEdit').click();
    const s = q('#xhRows input[data-k=len]'), c = q('#xhChk input[data-k=dot]'), v = []; s.focus();
    for (const x of [10, 12, 15]) { s.value = x; s.dispatchEvent(new Event('input', { bubbles: true })); v.push(s.isConnected, F.G.profile.settings.xh.len, s.parentElement.querySelector('output').textContent, +$('xhCode').value.split('-')[2]); }
    c.checked = false; c.dispatchEvent(new Event('change', { bubbles: true })); const dot = [c.isConnected, F.G.profile.settings.xh.dot]; $('xhX').click(); $('settingsDone').click(); return { v, dot }; });
  check('DR-E3 crosshair sliders and tick boxes stay in hand; value, number and code follow', eq(r, { v: [true, 10, '10', 10, true, 12, '12', 12, true, 15, '15', 15], dot: [true, false] }), r);
}
{ // DR-E13: Reset also resets the live switches
  const r = await ev(() => { $('openSettings').click(); $('set_scopeToggle').click(); const on = F.input.aimToggle; $('resetSettings').click(); const r = [on, $('set_scopeToggle').checked, !!F.input.aimToggle]; $('settingsDone').click(); return r; });
  check('DR-E13 Reset switches "Right-click toggles aim" off in the game too', eq(r, [true, false, false]), r);
}
{ // DR-E5: the backup reminder waits in the menu, not over the match
  await ev(() => { const p = F.G.profile; p.xp = 5000; p.backup = { last: 0, nag: 0 }; window.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); });
  await page.waitForTimeout(4400);
  const rule = (css.match(/([^{}]*#toast[^{}]*)\{\s*display: none;\s*\}/g) || []).map((x) => x.split('{')[0].trim());
  const r = await ev((sel) => { const t = $('toast'), up = () => !!t && !sel.some((s) => t.matches(s)), o = [up()]; play(); o.push(up()); key('Escape', document.body); leave(); o.push(up()); t.querySelectorAll('button')[1].click(); o.push(up()); return o; }, rule);
  check('DR-E5 the backup reminder shows in the menu, hides in the match and is back in the menu until closed', eq(r, [true, false, true, false]), [r, rule]);
}
{ // DR-E6: the main buttons' keyboard ring is drawn inside their cut-corner shape (their clip-path hides anything outside)
  const rule = (/\.btn-primary:focus-visible\s*\{([^}]*)\}/.exec(css) || [])[1] || '', off = +(/outline-offset:\s*(-?\d+)px/.exec(rule) || [])[1], w = +(/outline:\s*(\d+)px/.exec(rule) || [])[1];
  check('DR-E6 main buttons: the focus ring is inside the button and only for keyboard focus', w >= 2 && off <= -w && !/\.btn-primary:focus\s*[,{]/.test(css), rule);
}
{ // DR-E20: phone screens keep clear of a camera cut-out at the sides (the page draws under it: viewport-fit=cover)
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8'), pads = [...css.matchAll(/body\.touch \.screen \{[^}]*padding:([^;}]*)/g)].map((m) => m[1].trim()), pop = (/body\.touch \.bot-pop \{([^}]*)\}/.exec(css) || [])[1] || '';
  check('DR-E20 phone screens and the Rules pop-up add the safe area at the sides, and stay 10 px without one', /viewport-fit=cover/.test(html) && pads.length === 1 && pads[0] === '6px max(10px, env(safe-area-inset-right, 0px)) 6px max(10px, env(safe-area-inset-left, 0px))' && /right: max\(clamp\(12px, 3vw, 40px\), env\(safe-area-inset-right, 0px\)\)/.test(pop), [pads, pop]);
}
{ // DR-E7: the keyboard focus moves with the screens and survives rebuilt lists
  await ev(() => { window.kb = (el) => { el.focus(); key('Enter', el); el.click(); }; window.tapOn = (el) => { el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); el.focus(); el.click(); };
    // where the focus is: 'title:<screen>', an id, or '<list id> <data>'; '!' in front = on nothing useful
    window.at = () => { const a = document.activeElement; if (!a || a === document.body || !a.isConnected || a.closest('.hidden')) return '!'; if (/^H[12]$/.test(a.tagName)) return 'title:' + a.closest('.screen').id; return a.id || a.parentElement.closest('[id]').id + ' ' + [...a.attributes].filter((t) => t.name.startsWith('data-')).map((t) => t.value).join(' '); }; });
  const r = await ev(() => { const o = []; $('openSettings') && kb($('openSettings')); o.push(at()); kb($('settingsDone')); o.push(at());
    kb($('openSettings')); for (const [t, x] of [['graphics', '#qualSel [data-v=max]'], ['graphics', '#set_autoRes'], ['gameplay', '#crossSel [data-v="#7dff9a"]']]) { kb(q(`#setTabs [data-tab=${t}]`)); kb(q(x)); o.push(at()); } kb($('resetSettings')); kb($('settingsDone'));
    kb($('openLoadout')); for (const x of ['#loRow [data-v=ak47]', '#loTabs [data-t=vest]', '#presetTabs [data-v="1"]', '#presetTabs [data-v="0"]']) { kb(q(x)); o.push(at()); } kb($('loadoutDone')); o.push(at());
    kb($('openStreaks')); kb(q('.sk-step[data-k=uav][data-d="1"]')); o.push(at()); kb(q('.sk-step[data-k=uav][data-d="-1"]')); kb($('streaksDone'));
    kb(q('#modeSel [data-v=sandbox]')); kb(q('#ruleSel [data-k=god]')); o.push(at()); kb(q('#ruleSel [data-k=god]')); kb($('botRulesBtn')); kb(q('#botRuleSel [data-k=loot]')); o.push(at()); kb(q('#botRuleSel [data-k=loot]')); kb($('botOptsX')); return o; });
  check('DR-E7 menus: a new screen starts at its title, Done returns to the button, pressed choices keep the focus', eq(r, ['title:settings', 'openSettings', 'qualSel max', 'set_autoRes', 'crossSel #7dff9a', 'loRow ak47', 'loTabs vest', 'presetTabs 1', 'presetTabs 0', 'openLoadout', 'streakCards uav 1', 'ruleSel god', 'botRuleSel loot']), r);
  const m = await ev(() => { const o = []; play(); key('Escape', document.body); o.push(at()); kb($('pauseSettings')); o.push(at()); kb($('settingsDone')); o.push(at()); kb($('resume')); __step(5); o.push(F.G.state); F.endMatch('time'); __step(900); o.push(at()); kb($('endMenu')); o.push(at(), F.G.state);
    play({ mode: 'range', count: 0 }); key('KeyB', document.body); o.push(at()); kb(q('#armPrimary [data-r=l96]')); o.push(at()); kb(q('#armPrimary [data-r=l96]')); key('Escape', document.body); key('Escape', document.body); leave(); return o; });
  check('DR-E7 match: pause, end screen and weapon menu start at their title; back from Settings to its button', eq(m, ['title:pause', 'title:settings', 'pauseSettings', 'playing', 'title:end', 'title:menu', 'menu', 'title:armory', 'armPrimary l96']), m);
  const p = await ev(() => { const o = []; tapOn($('openSettings')); o.push(at()); const b = q('#qualSel [data-v=max]'); tapOn(b); o.push(at()); tapOn($('resetSettings')); tapOn($('settingsDone')); o.push(at()); return o; });
  check('DR-E7 mouse and touch: no button is ever given the focus (so no ring can appear), titles have no ring', eq(p, ['title:settings', '!', 'title:menu']) && /h1:focus, h2:focus \{ outline: none; \}/.test(css), p);
}
{ // DR-E8: screen readers hear which option is chosen
  const r = await ev(() => { const o = [], c = (...b) => { for (const x of b) o.push(...unsaid(x)); };
    q('#modeSel [data-v=tdm]').click(); q('#mapSel button:nth-child(2)').click(); c('#modeSel', '#mapSel', '#diffSel', '#countSel'); q('#modeSel [data-v=ffa]').click(); q('#mapSel button').click();
    $('openSettings').click(); q('#fpsSel [data-v="30"]').click(); q('#crossSel button:nth-child(3)').click(); c('#touchSel', '#qualSel', '#fpsSel', '#pixSel', '#shadowSel', '#scaleSel', '#partSel', '#crossSel', '#setSlotSel', '#namesSel', '#setTabs'); $('resetSettings').click(); $('settingsDone').click();
    $('openLoadout').click(); c('#presetTabs', '#slotSel'); for (const b of [...document.querySelectorAll('#loTabs button')].map((x) => x.dataset.t)) { q(`#loTabs [data-t=${b}]`).click(); if (b !== 'att') c('#loRow'); } c('#loTabs'); $('loadoutDone').click();
    $('openStreaks').click(); o.push(...[...document.querySelectorAll('.sk-pick')].filter((b) => b.getAttribute('aria-pressed') !== String(b.textContent === 'Equipped')).map(() => 'streaks')); $('streaksDone').click();
    play({ mode: 'range', count: 0 }); key('KeyB', document.body); q('#armPrimary button').click(); c('#armPrimary'); q('#armPrimary button').click(); key('Escape', document.body); key('Escape', document.body); leave(); return o; });
  check('DR-E8 every chosen option also says so to a screen reader', eq(r, []), r);
}
//--next
//--phone
{ // a phone, 915x412
  const P = await open({ stub: true, w: 915, h: 412, touch: true }), pev = (f, a) => P.page.evaluate(f, a); await pev(HELP);
  { // DR-E4: Reset to defaults on a phone
    const r = await pev(() => { const g = () => { const s = F.G.profile.settings; return [s.quality, s.pixelMax, s.renderScale, s.touchV]; }, s = F.G.profile.settings, out = { first: g() };
      s.touchGuide = 1; s.touchTipN = 3; s.sens = 2; $('openSettings').click(); q('#qualSel [data-v=max]').click(); $('resetSettings').click();
      const n = F.G.profile.settings; out.reset = g(); out.tips = [n.touchGuide, n.touchTipN]; out.sens = n.sens; q('#qualSel [data-v=battery]').click(); out.pick = g(); $('settingsDone').click(); return out; });
    check('DR-E4 phone: Reset gives the first-visit graphics, keeps seen tips, and the next choice will stick', eq(r.reset, r.first) && r.first[1] === 2 && eq(r.tips, [1, 3]) && r.sens === 1 && r.pick[0] === 'battery' && r.pick[3] === 2, r);
  }
  { // DR-E13
    const r = await pev(() => { $('openSettings').click(); q('#touchSel [data-v=off]').click(); const off = F.input.touch; $('resetSettings').click(); const r = [off, F.G.profile.settings.touch, F.input.touch, document.body.classList.contains('touch')]; $('settingsDone').click(); return r; });
    check('DR-E13 phone: Reset brings the touch controls back at once', eq(r, [false, 'auto', true, true]), r);
  }
  { // DR-E8: the phone lobby's mode chips and map tiles
    const r = await pev(() => { window.__NET_OPTS = { nobroker: true }; F.openMp(); $('mpHost').click(); $('mpMode').value = 'tdm'; $('mpMode').dispatchEvent(new Event('change')); const o = [...unsaid('#mpModeChips'), ...unsaid('#mpMapTiles')]; $('mpBack').click(); $('mpBack').click(); return o; });
    check('DR-E8 phone lobby: mode and map say which is chosen', eq(r, []), r);
  }
  //--next phone
  check('no page errors (phone)', P.errors.length === 0, P.errors.slice(0, 3)); await P.browser.close();
}
check('no page errors', errors.length === 0, errors.slice(0, 3));
await browser.close();
console.log(bad.length ? 'FAILED: ' + bad.join('; ') : 'ALL OK review-menus'); process.exitCode = bad.length ? 1 : 0;
