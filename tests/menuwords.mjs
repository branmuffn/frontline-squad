// Menu words and boxes that were wrong (look review, 2026-12-24):
// 1 the Controls page shows your own keys, 2 and your own killstreaks with their kill counts, 3 the weapon-slot line in Loadout is
// whole and stands only over the guns, 4 the points list stays above the hint box, 5 the loading screen has the game's full name,
// 7 every other text that names a key names your own (mode description, weapon slots, gear, Sandbox line, weapon menu, seats),
// 6 "MVP YOU" in a solo match doesn't add "that's you". Run after a build: node tests/menuwords.mjs
import fs from 'fs';
import { open } from './harness.mjs';
const fails = [];
const check = (n, ok, info) => { if (!ok) fails.push(n + ' ' + JSON.stringify(info)); };
check('5 loading screen name', fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8').includes('class="load-title">FRONTLINE SQUAD<'));
// Every text that names a key, read with the default keys, after changing them, and on a phone (its wording has no keys)
const KEYTEXTS = `(async () => {
  const F = window.__frontline, G = F.G, $ = (i) => document.getElementById(i), S = G.profile.settings, L = G.profile.lobby;
  const read = () => {
    const o = {}, slots = S.slots;
    for (const m of ['sandbox', 'range']) { L.mode = m; F.ui.showScreen('menu'); o[m] = $('modeDesc').textContent; o[m + 'Card'] = $('modeSel').querySelector('[data-v=' + m + '] small').textContent; }
    G.profile.xp = 1e7; S.slots = 'overkill'; $('openLoadout').click(); $('loTabs').querySelector('[data-t=g0]').click(); o.slot = $('slotDesc').textContent;
    $('loTabs').querySelector('[data-t=nade]').click(); o.nade = $('loDetail').textContent;
    $('loTabs').querySelector('[data-t=equip]').click(); o.equip = $('loadout').textContent.match(/Directional mine[^.]*\\./)[0]; $('loadoutDone').click(); S.slots = slots;
    $('openSettings').click(); o.bind = $('binds').querySelector('[data-a=swap]').parentElement.firstChild.textContent; $('settingsDone').click();
    for (const m of ['sandbox', 'range']) { F.deploy({ mode: m, map: 'yard', skill: 1, count: 1 }); window.__step(30); if (m === 'sandbox') o.line = $('scSub').textContent; o.board = $('deathBoard').textContent; F.ui.showArmory(); o[m + 'Arm'] = $('armLede').textContent; F.ui.hideArmory && F.ui.hideArmory(); }
    return o;
  };
  const out = { before: read() };
  Object.assign(S.keys, { armory: 'KeyM', slot4: 'Digit6', swap: 'KeyL', equip: 'KeyU', grenade: 'KeyO', scoreboard: 'KeyI' });
  out.after = read();
  // a key changed from the pause menu in a running Sandbox match reaches the line on the screen at once
  F.deploy({ mode: 'sandbox', map: 'yard', skill: 1, count: 1 }); window.__step(30); $('pauseSettings').click(); $('binds').querySelector('[data-a=armory]').click(); F.input.capture('KeyN'); out.live = $('scSub').textContent;
  return out;
})()`;
const RANGE = 'Its own range: targets at 10 to 100 m, moving targets, damage numbers. Every weapon', TICK = 'Tick as many guns as you like: you carry all of them here.', PICK = 'Sandbox only. Pick anything; it stays with you when you respawn.';
const keyed = (arm, four, swap, eq, nade, tab) => { const sb = `Everything unlocked, no XP. Set your own rules. Press ${arm} for the weapon menu.`, rg = `${RANGE} (${arm}), infinite ammo, no XP.`; return { sandbox: sb, sandboxCard: sb, range: rg, rangeCard: rg,
  slot: `Any three guns and a knife (key ${four}). A pickup replaces the gun in your hands.`, nade: `${nade} throws it (hold to cook a frag). Free for now.`, equip: `Directional mine (${eq}).`, bind: `Last weapon (${swap})`, line: `Sandbox · press ${arm} for weapons`, board: `Hold ${tab} for the scoreboard`,
  sandboxArm: `${PICK} Press ${arm} or Esc to close.`, rangeArm: `${TICK} Switch with 1–9 or ${swap} (or the mouse wheel, if it’s on in Settings). ${arm} or Esc closes.` }; };
const phoneSb = 'Everything unlocked, no XP. Set your own rules. Tap Weapons (top right) for the weapon menu.', phoneRg = `${RANGE} (Weapons button), infinite ammo, no XP.`;
const PHONE = { sandbox: phoneSb, sandboxCard: phoneSb, range: phoneRg, rangeCard: phoneRg, slot: 'Any three guns and a knife. A pickup replaces the gun in your hands.', nade: 'The Grenade button throws it (hold to cook a frag). Free for now.', equip: 'Directional mine.', line: 'Sandbox · tap Weapons',
  sandboxArm: PICK, rangeArm: `${TICK} Tap your gun at the bottom of the screen to switch.` };
const same = (n, got, want) => { for (const k of Object.keys(want)) check(`7 ${n}: ${k}`, got[k] === want[k], got[k]); };
{
  const { browser, page, errors } = await open({ w: 1280, h: 720 });
  const r = await page.evaluate(KEYTEXTS);
  same('default keys', r.before, keyed('B', '4', 'Q', 'V', 'G', 'Tab')); same('own keys', r.after, keyed('M', '6', 'L', 'U', 'O', 'I'));
  check('7 changed during a match', r.live === 'Sandbox · press N for weapons', r.live); if (errors.length) fails.push(errors[0]);
  await browser.close();
  const p = await open({ w: 915, h: 412, touch: true }); const q = await p.page.evaluate(KEYTEXTS);
  same('phone', q.before, PHONE); same('phone, keys changed', q.after, PHONE); if (p.errors.length) fails.push('phone ' + p.errors[0]);
  await p.browser.close();
}
for (const [w, h] of [[1280, 720], [1440, 860], [1024, 768]]) {
  const { browser, page, errors } = await open({ w, h });
  const r = await page.evaluate(() => {
    const F = window.__frontline, G = F.G, $ = (i) => document.getElementById(i), o = {}, S = G.profile.settings;
    const keys = () => [...document.querySelectorAll('#controls kbd[data-k]')].map((k) => k.dataset.k + '=' + k.textContent).join('|');
    $('openControls').click(); o.keys = keys(); o.streaks = $('ctrlStreaks').textContent; $('controlsDone').click();
    S.keys.reload = 'KeyP'; S.keys.forward = 'ArrowUp'; G.profile.streaks.picks = ['gunship', 'cuav']; G.profile.streaks.kills.cuav = 6;
    $('openControls').click(); o.keys2 = keys(); o.streaks2 = $('ctrlStreaks').textContent; $('controlsDone').click();
    S.keys.reload = 'KeyR'; S.keys.forward = 'KeyW';
    // Loadout: the line is whole over the guns (or left out on low screens, as before), the guns still fit, other tabs don't have it
    $('openLoadout').click(); const d = $('slotDesc'), row = $('loRow');
    $('loTabs').querySelector('[data-t=g0]').click(); o.guns = { shown: !!d.offsetHeight, cut: d.scrollWidth - d.clientWidth, over: row.scrollHeight - row.clientHeight };
    o.others = [...$('loTabs').querySelectorAll('button')].map((b) => b.dataset.t).filter((t) => t[0] !== 'g').map((t) => { $('loTabs').querySelector(`[data-t=${t}]`).click(); return $('slotDesc').offsetHeight; });
    $('loadoutDone').click();
    // three quick kills with the first-time killstreak hint up
    F.input.freeLook = true; G.profile.streaks.picks = ['uav', 'mortar', 'sentry']; G.profile.streaks.kills.uav = 3;
    F.deploy({ mode: 'tdm', map: 'yard', skill: 5, count: 5 }); window.__step(260);
    const P = G.player; P.protectUntil = 1e9;
    for (const u of G.units.filter((u) => u.team !== P.team).slice(0, 3)) F.damage(u, 999, P, { weapon: P.weapons[0] });
    window.__step(10);
    const x = $('xpfeed').getBoundingClientRect(), t = $('hint').getBoundingClientRect();
    o.xp = { hint: $('hint').classList.contains('show'), lines: $('xpfeed').children.length, gap: Math.round(t.top - x.bottom), top: x.top > 0 };
    window.__step(700); o.back = [$('hint').classList.contains('show'), $('xpfeed').style.transform];
    // the pause menu's Controls page in a match with its own kill counts (a multiplayer host's)
    G.match.streakKills = { uav: 9 }; const was = G.state; G.state = 'paused'; $('pauseControls').click(); o.match = $('ctrlStreaks').textContent; $('controlsDone').click(); G.state = was; G.match.streakKills = null;
    P.kills = 20; F.endMatch('limit'); for (let i = 0; i < 700 && G.state !== 'ended'; i++) window.__step(1);
    o.mvp = $('endMvp').textContent; return o;
  });
  const at = `${w}x${h} `;
  check(at + '1 default keys', r.keys === 'forward left back right=W A S D|sprint=Shift|crouch=C|crouchAlt=Ctrl|prone=X|jump=Space|reload=R|primary=1|secondary=2|melee=3|slot4=4|swap=Q|grenade=G|equip=V|streak=F|scoreboard=Tab|armory=B|interact=E', r.keys);
  check(at + '1 own keys', /reload=P\|/.test(r.keys2) && /=Up arrow A S D\|/.test(r.keys2), r.keys2);
  check(at + '2 default killstreaks', r.streaks === 'Killstreaks: Recon UAV at 3 kills, Mortar strike at 5, Sentry gun at 7.', r.streaks);
  check(at + '2 own killstreaks', r.streaks2 === 'Killstreaks: Counter-UAV at 6 kills, Gunship at 15.', r.streaks2);
  check(at + '2 the match\'s counts', /Recon UAV at 9/.test(r.match), r.match);
  check(at + '3 slot line whole, guns fit', r.guns.cut <= 1 && r.guns.over <= 1 && r.guns.shown, r.guns);
  check(at + '3 only over the guns', r.others.length > 4 && r.others.every((v) => v === 0), r.others);
  check(at + '4 points above the hint', r.xp.hint && r.xp.lines >= 4 && r.xp.gap >= 0 && r.xp.top, r.xp);
  check(at + '4 back in place after the hint', !r.back[0] && r.back[1] === '', r.back);
  check(at + '6 MVP line', /YOU · \d+ kills/.test(r.mvp) && !/that’s you/.test(r.mvp), r.mvp);
  if (errors.length) fails.push(at + errors[0]);
  await browser.close();
}
console.log(fails.length ? 'FAIL menuwords\n' + fails.join('\n') : 'ALL OK menuwords');
process.exit(fails.length ? 1 : 0);
