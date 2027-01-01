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
  // Enter in a chat box; w = { isComposing } or { keyCode: 229 } while a word is still being picked
  window.enter = (el, w = {}) => { const e = new KeyboardEvent('keydown', { code: 'Enter', key: 'Enter', bubbles: true, cancelable: true }); for (const k in w) Object.defineProperty(e, k, { value: w[k] }); el.dispatchEvent(e); };
  window.lobbyChat = () => { window.__NET_OPTS = { nobroker: true }; F.openMp(); $('mpHost').click(); const i = $('mpChatIn'), o = [], said = () => ($('mpChatLog').textContent.match(/ni hao/g) || []).length;
    for (const w of [{ isComposing: true }, { keyCode: 229 }, {}]) { i.value = 'ni hao'; enter(i, w); o.push(said(), i.value); } $('mpBack').click(); $('mpBack').click(); return o; };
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
  const p = await ev(() => { const o = []; tapOn($('openSettings')); o.push(at()); tapOn(q('#setTabs [data-tab=graphics]')); const b = q('#qualSel [data-v=max]'); tapOn(b); o.push(at()); tapOn($('resetSettings')); tapOn($('settingsDone')); o.push(at()); return o; });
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
{ // DR-E16: leaving the key bindings page stops waiting for a key
  const r = await ev(() => { const k = F.G.profile.settings.keys, go = (t) => q(`#setTabs [data-tab=${t}]`).click(), b = () => q('#binds [data-a=reload]'), o = [];
    $('openSettings').click(); go('keys'); b().click(); o.push(!!F.input.capture, b().textContent); go('controls'); o.push(!!F.input.capture, key('Tab', $('set_volume')), k.reload, k.scoreboard); go('keys'); o.push(b().textContent);
    b().click(); key('KeyN', document.body); o.push(k.reload); b().click(); key('KeyR', document.body); o.push(k.reload); $('settingsDone').click(); return o; });
  check('DR-E16 another Settings tab cancels "Press a key"; picking a key still works', eq(r, [true, 'Press a key…', false, false, 'KeyR', 'Tab', 'R', 'KeyN', 'KeyR']), r);
}
{ // DR-E16: nor when the screen changes by itself (a multiplayer match ends while the pause menu waits for a key)
  const r = await ev(() => { const k = F.G.profile.settings.keys, o = []; play(); key('Escape', document.body); $('pauseSettings').click(); q('#setTabs [data-tab=keys]').click(); q('#binds [data-a=reload]').click(); o.push(!!F.input.capture);
    window.__NET_OPTS = { nobroker: true }; F.openMp('The host left.'); o.push(!!F.input.capture, key('Tab', document.body), k.reload); k.reload = 'KeyR'; $('mpBack').click(); F.ui.showPause(); leave(); return o; });
  check('DR-E16 a screen that changes by itself cancels "Press a key" too', eq(r, [true, false, false, 'KeyR']), r);
}
{ // DR-E17: the Enter that picks a Chinese / Japanese / Korean word doesn't send the chat
  const r = await ev(() => { const o = [], i = $('chatIn'), up = () => !i.classList.contains('hidden'); play(); F.G.mp = { live: true }; key('KeyT', document.body); o.push(up()); i.value = 'ni hao';
    for (const w of [{ isComposing: true }, { keyCode: 229 }, {}]) { enter(i, w); o.push(up()); } F.G.mp = null; key('Escape', document.body); leave(); return o; });
  check('DR-E17 match chat stays open while a word is picked, a normal Enter sends and closes', eq(r, [true, true, true, false]), r);
  const l = await ev(() => lobbyChat()); check('DR-E17 lobby chat: the same', eq(l, [0, 'ni hao', 0, 'ni hao', 1, '']), l);
}
{ // DR-E18: a profile with gear this build doesn't know still opens Loadout and plays; everything it does know is kept
  const bad18 = { grenade: 'newnade', equip: 'newequip', vest: 'constructor', belt: 7, att: { m4: ['newatt', 'optic'], ak47: 'optic' }, camo: 'newcamo', primary: 'scarh' };
  const r = await ev((b) => { const o = {}, p = JSON.parse(JSON.stringify(F.G.profile)); delete p.loadout; o.before = JSON.stringify(p.presets[1]); Object.assign(p.presets[0], b); p.settings.slots = 'newslots'; p.streaks.picks = null; p.rangeRack = {}; p.xp = 1234; p.preset = 0;
    o.old = localStorage.getItem('frontline_solo_ops_v2'); localStorage.setItem('frontline_solo_ops_v2', JSON.stringify(p)); return o; }, bad18);
  await page.goto('http://game.local/'); await page.waitForFunction(() => window.__frontline && window.__frontline.ready, null, { timeout: 30000, polling: 50 }); await ev(HELP); const n = errors.length;
  const s = await ev(() => { const p = F.G.profile, q0 = p.presets[0], o = { gear: [q0.grenade, q0.equip, q0.vest, q0.belt, q0.att, q0.primary], slots: p.settings.slots, picks: p.streaks.picks, rack: p.rangeRack, xp: p.xp, kept: JSON.stringify(p.presets[1]) };
    $('deploy').click(); o.pre = !$('loadout').classList.contains('hidden') && document.querySelectorAll('#loRow button').length > 3; $('loadoutBack').click(); $('openStreaks').click(); o.st = document.querySelectorAll('.streak-card').length > 5; $('streaksDone').click(); play(); o.state = F.G.state; key('Escape', document.body); leave(); return o; }).catch((e) => ({ threw: e.message }));
  check('DR-E18 unknown gear, attachments, slot mode and lists fall back; the rest of the profile is kept; Deploy works', eq(s.gear, ['frag', 'claymore', 'standard', 'none', { m4: ['optic'] }, 'scarh']) && s.slots === 'classic' && eq(s.picks, ['uav', 'mortar', 'sentry']) && eq(s.rack, []) && s.xp === 1234 && s.kept === r.before && s.pre && s.st && s.state === 'playing' && errors.length === n, [s, errors.slice(n, n + 2)]);
}
{ // DR-E22: names and announcements for screen readers
  const r = await ev(() => { const o = {}, l = (s) => [...document.querySelectorAll(s)].map((b) => b.getAttribute('aria-label') || ''), uniq = (a) => a.length > 3 && a.every(Boolean) && new Set(a).size === a.length;
    o.skill = $('skillRange').getAttribute('aria-label'); o.live = ['mpStatus', 'xhMsg', 'mpChatLog', 'lockMsg'].map((i) => $(i).getAttribute('role'));
    $('openStreaks').click(); o.streaks = uniq(l('#streakCards button')); $('streaksDone').click();
    $('openSettings').click(); q('#setTabs [data-tab=keys]').click(); const b = q('#binds [data-a=forward]'); o.binds = uniq(l('#binds button')); o.fwd = [b.getAttribute('aria-label')]; b.click(); o.fwd.push(b.getAttribute('aria-label')); $('settingsDone').click();
    window.__NET_OPTS = { nobroker: true }; F.openMp(); $('mpHost').click(); const g = $('mpChatLog'), say = (t) => { $('mpChatIn').value = t; enter($('mpChatIn')); }; say('one'); const first = g.lastElementChild; say('two'); o.log = [first.isConnected, first.textContent, g.lastElementChild.textContent];
    for (let i = 0; i < 45; i++) say('m' + i); o.len = [g.children.length, g.lastElementChild.textContent]; $('mpBack').click(); $('mpBack').click(); F.openMp(); $('mpHost').click(); o.fresh = /m44/.test(g.textContent); $('mpBack').click(); $('mpBack').click(); return o; });
  check('DR-E22 bot skill, killstreak and key buttons have names of their own', !!r.skill && r.streaks && r.binds && eq(r.fwd, ['Move forward: W', 'Move forward: press a key']), r);
  check('DR-E22 status lines are announced; the lobby chat adds only the new line, keeps 40 and starts empty in a new room', eq(r.live, ['status', 'status', 'log', 'alert']) && r.log[0] && / one$/.test(r.log[1]) && / two$/.test(r.log[2]) && r.len[0] === 40 && / m44$/.test(r.len[1]) && !r.fresh, r);
}
{ // DR-E23: the crosshair's Copy only says so when the browser took it
  const r = await ev(async () => { const o = [], c = { writeText: () => Promise.reject(new Error('refused')) }; Object.defineProperty(navigator, 'clipboard', { configurable: true, get: () => c });
    const go = async () => { $('xhCopy').click(); await new Promise((r) => setTimeout(r, 60)); o.push($('xhMsg').textContent.replace($('xhCode').value, 'CODE')); };
    $('openSettings').click(); q('#setTabs [data-tab=gameplay]').click(); $('xhEdit').click(); await go(); c.writeText = () => Promise.resolve(); await go(); $('xhX').click(); $('settingsDone').click(); return o; });
  check('DR-E23 crosshair Copy: a refusal says to copy from the box, success says Copied', eq(r, ['Copy the code from the box.', 'Copied CODE']), r);
}
{ // DR-E19: an invite link in a browser with a saved name, without one, and with site data blocked
  const html = fs.readFileSync(new URL('../dist-standalone/frontline_solo_ops.html', import.meta.url), 'utf8');
  await page.addInitScript('window.__NET_OPTS = { nobroker: true };');
  await page.route(/game\.local\/#join/, (r) => r.fulfill({ contentType: 'text/html', body: html }));
  await page.route('http://game.local/empty', (r) => r.fulfill({ contentType: 'text/html', body: '<p>empty</p>' })); // leave the page first, or only the # part would change
  for (const [who, name] of [['saved name', true], ['first visit', false], ['site data blocked', false]]) {
    if (who === 'site data blocked') await page.addInitScript("Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new Error('SecurityError'); } });");
    else await ev((v) => { if (v) localStorage.setItem('frontline_mp_v1', '{"name":"ANNA"}'); else localStorage.removeItem('frontline_mp_v1'); }, name);
    const n = errors.length; await page.goto('http://game.local/empty'); await page.goto('http://game.local/#join=ABCDE'); await page.waitForFunction(() => window.__frontline && window.__frontline.ready, null, { timeout: 30000, polling: 50 }); await page.waitForTimeout(700);
    const r = await ev(() => [document.getElementById('mpCode').value, document.getElementById('mpStatus').textContent, document.getElementById('mp').classList.contains('hidden')]);
    check(`DR-E19 invite link, ${who}: ${name ? 'joins by itself' : 'asks for a name'}`, r[0] === 'ABCDE' && !r[2] && (name ? r[1] !== '' && !/Type your name/.test(r[1]) : r[1] === 'Type your name, then press Join.') && (name || errors.length === n), [r, errors.slice(n)]);
    if (name) errors.length = n; // this join has no room to find
    if (who === 'first visit') { // the link pasted while the game is already open (only the # part changes)
      const again = await ev(async () => { const o = [], wait = () => new Promise((r) => setTimeout(r, 120)), $ = (i) => document.getElementById(i), G = window.__frontline.G, was = G.state;
        $('mpCode').value = ''; G.state = 'play'; location.hash = '#join=ABCDF'; await wait(); o.push($('mpCode').value);
        history.replaceState(null, '', '/'); G.state = 'menu'; location.hash = '#join=ABCDG'; await wait(); o.push($('mpCode').value, location.hash); G.state = was; return o; });
      check('invite link while the game is open: read in the menu, left alone in a match', again[0] === '' && again[1] === 'ABCDG' && again[2] === '', again);
    }
  }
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
  { // DR-E14, DR-E15: touches on the stick and on Crouch
    await pev(() => { $('openSettings').click(); q('#touchSel [data-v=on]').click(); $('settingsDone').click(); q('.t-stick')._rect = { left: 34, top: 258, width: 116, height: 116 }; // where styles.css puts it at 915x412 (only a test page without layout reads this)
      window.fing = (type, id, sel, x = 795, y = 222) => q(sel).dispatchEvent(new PointerEvent('pointer' + type, { pointerId: id, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, cancelable: true }));
      F.G.profile.settings.killcam = false; F.G.profile.settings.touchTipN = 9; F.G.profile.settings.touchGuide = 1;
      window.go = () => { F.deploy({ mode: 'tdm', map: 'yard', skill: 5, count: 2 }); __step(260); for (const b of F.G.bots) { b.x = 999; b.z = 999; } };
      window.mv = () => [+F.input.moveX.toFixed(1), +F.input.moveY.toFixed(1), !!F.input.keys.KeyW, !!F.input.keys.KeyD]; window.low = () => [!!F.G.player.crouch, !!F.G.player.prone, !!F.input.keys.KeyC];
      window.die = () => { const P = F.G.player; P.protectUntil = 0; F.damage(P, 999, null, { weapon: 'm4', sx: P.x + 5, sz: P.z }); }; });
    const r = await pev(() => { const o = []; go(); fing('down', 1, '.t-left', 92, 316); fing('move', 1, '.t-left', 92, 262); __step(3); o.push(mv());
      fing('down', 2, '.t-left', 100, 330); fing('move', 2, '.t-left', 140, 330); __step(3); o.push(mv()); fing('up', 2, '.t-left', 140, 330); __step(3); o.push(mv());
      fing('down', 3, '.t-left', 92, 316); fing('move', 3, '.t-left', 146, 316); __step(3); fing('up', 1, '.t-left', 92, 262); __step(3); o.push(mv()); // the first thumb lifts: the other one takes over
      fing('up', 3, '.t-left', 146, 316); __step(3); o.push(mv()); return o; });
    check('DR-E14 a second finger brushing the stick does not stop you; it takes over only when the first lifts', eq(r, [[0, 1, true, false], [0, 1, true, false], [0, 1, true, false], [1, 0, false, true], [0, 0, false, false]]), r);
    const c = await pev(() => { const o = {}; fing('down', 4, '.t-crouch'); __step(6); die(); __step(260); o.state = F.G.state; o.held = low(); fing('up', 4, '.t-crouch'); __step(10); o.lifted = low();
      fing('down', 5, '.t-crouch'); __step(4); fing('up', 5, '.t-crouch'); __step(10); o.tap = low(); fing('down', 6, '.t-crouch'); __step(40); o.long = low(); fing('up', 6, '.t-crouch'); fing('down', 7, '.t-crouch'); __step(3); fing('up', 7, '.t-crouch'); __step(30); o.up = low();
      F.deploy({ mode: 'tdm', map: 'yard', skill: 5, count: 2 }); __step(20); fing('down', 8, '.t-crouch'); __step(5); fing('down', 9, '.t-pause'); __step(5); o.paused = F.G.state; $('resume').click(); __step(260); o.resumed = low(); fing('up', 8, '.t-crouch'); fing('up', 9, '.t-pause'); __step(5); o.after = low();
      key('Escape', document.body); fing('down', 10, '.t-pause'); __step(3); fing('up', 10, '.t-pause'); leave(); return o; });
    check('DR-E15 Crouch held through death: you come back standing', c.state === 'playing' && eq([c.held, c.lifted], [[false, false, false], [false, false, false]]), c);
    check('DR-E15 pausing in the countdown with a thumb on Crouch: you start standing', c.paused === 'paused' && eq([c.resumed, c.after], [[false, false, false], [false, false, false]]), c);
    check('DR-E15 a tap still crouches, a long press still goes prone, a tap gets up', c.tap[0] && c.long[1] && !c.up[1], c);
  }
  { // DR-E17: phone keyboards mark ordinary words as unfinished, so there Enter always sends
    const l = await pev(() => lobbyChat()); check('DR-E17 phone: Enter always sends', eq(l, [1, '', 2, '', 3, '']), l);
  }
  //--next phone
  check('no page errors (phone)', P.errors.length === 0, P.errors.slice(0, 3)); await P.browser.close();
}
check('no page errors', errors.length === 0, errors.slice(0, 3));
await browser.close();
console.log(bad.length ? 'FAILED: ' + bad.join('; ') : 'ALL OK review-menus'); process.exitCode = bad.length ? 1 : 0;
