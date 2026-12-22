// The gameplay choices Brian picked on 2026-12-22 (numbers as in that list), one player and bots. The multiplayer half is
// review-session.mjs 4. usage: node tests/choices.mjs [15B]        (one choice only)
import { open } from './harness.mjs';
const fail = [], only = process.argv[2];
const check = (id, ok, info) => { console.log(`${ok ? 'ok   ' : 'FAIL '}${id}${ok ? '' : ' ' + JSON.stringify(info)}`); if (!ok) fail.push(id); };
const { browser, page, errors } = await open({ stub: true, w: 640, h: 360 });
const T = async (id, fn, good) => { if (only && !id.startsWith(only + ' ')) return; let r; try { r = await page.evaluate(fn); } catch (e) { check(id, false, String(e.message).split('\n')[0]); return; } check(id, !!good(r), r); };
await page.evaluate(() => {
  const F = window.__frontline, D = document;
  const key = (code) => { for (const t of ['keydown', 'keyup']) (D.activeElement || window).dispatchEvent(new KeyboardEvent(t, { code, key: code, bubbles: true, cancelable: true })); };
  window.K = {
    key, $: (id) => D.getElementById(id), step: (n, ms) => window.__step(n, ms),
    // a match that has started, bots standing still
    go(o, frames = 68) { F.input.freeLook = true; F.deploy({ map: 'yard', skill: 1, count: 3, ...o }); window.__step(frames, 50); for (const b of F.G.bots) { b.brain.stunUntil = 1e9; b.protectUntil = 0; } F.G.player.protectUntil = 1e9; return F.G.player; },
    pause() { F.input.freeLook = true; F.G.player.lastHitAt = -10; key('Escape'); },
    put: (u, p) => Object.assign(u, { x: p.x, y: p.y, z: p.z }),
    screen: () => [...D.querySelectorAll('.screen')].filter((e) => !e.classList.contains('hidden')).map((e) => e.id).join(),
  };
});

// 8A: Harbour's warehouse doors faced the map edge: a spawn inside had no way out for bots. Checked on every map.
await T('8A bots can walk from every spawn to the middle, on every map', () => {
  const F = window.__frontline, G = F.G, out = {};
  for (const map of ['yard', 'harbour', 'gorge', 'radar', 'atomic', 'atomicnight', 'outpost']) {
    F.input.freeLook = true; F.deploy({ mode: 'ffa', map, count: 0 });
    const W = G.world, B = W.def.bounds, cx = (B.minX + B.maxX) / 2, cz = (B.minZ + B.maxZ) / 2, all = [...W.spawns.ffa, ...W.spawns.teams[0], ...W.spawns.teams[1]];
    const y = (s) => F.physics.supportHeight(s[0], s[1], 0.2, (s[2] || 0) + 0.5), mid = all.slice().sort((a, b) => Math.hypot(a[0] - cx, a[1] - cz) - Math.hypot(b[0] - cx, b[1] - cz))[0];
    out[map] = all.filter((s) => !F.nav.findPath(s[0], y(s), s[1], mid[0], y(mid), mid[1])).map(String);
  }
  return out;
}, (r) => Object.values(r).every((l) => !l.length));

// 9A: Redeploy in Zombies was a free full heal. It is a death now, as in Survival; other modes stay as they were (choice 10).
await T('9A Redeploy in Zombies costs a life, and the button says so', () => {
  const G = window.__frontline.G, o = {};
  for (const mode of ['zombies', 'survival', 'ffa']) {
    const P = K.go({ mode }); G.match.nextSpawnAt = 1e9; P.health = 20; const lives = G.match.lives; K.pause(); const label = K.$('redeploy').textContent; K.$('redeploy').click(); K.step(3);
    o[mode] = { label, cost: lives - G.match.lives, state: G.state }; for (let i = 0; i < 8; i++) K.step(15, 50); o[mode].back = [G.state, P.alive, P.health];
  }
  const P = K.go({ mode: 'zombies' }); G.match.nextSpawnAt = 1e9; G.match.lives = 1; K.pause(); K.$('redeploy').click(); K.step(60, 50); o.last = [G.match.ended, P.alive]; return o;
}, (r) => ['zombies', 'survival'].every((m) => r[m].label === 'Redeploy (costs a life)' && r[m].cost === 1 && r[m].state === 'dead' && r[m].back.join() === 'playing,true,100') && r.ffa.label === 'Redeploy' && r.ffa.cost === 0 && r.ffa.state === 'playing' && r.last.join() === 'true,false');

// 14B: a chopper or gunship called in one round went on shooting in the next
await T('14B a chopper and a gunship leave between Search & Destroy rounds', () => {
  const F = window.__frontline, G = F.G, st = F.streakState, P = K.go({ mode: 'snd', count: 3 }), air = () => [st.choppers.length, st.gunships.length];
  st.ready.push('chopper', 'gunship', 'air'); K.key('KeyF'); K.key('KeyF'); K.step(2); const during = air(), scene = st.choppers[0].m.root, r0 = G.match.hook.roundNo();
  for (const b of G.bots) if (b.team !== P.team) { b.protectUntil = 0; F.damage(b, 9999, null, { weapon: 'fall' }); } K.step(2); const over = air(); K.step(90, 50);
  return { during, over, rounds: G.match.hook.roundNo() - r0, after: air(), gone: !scene.parent, kept: st.ready.join() };
}, (r) => r.during.join() === '1,1' && r.over.join() === '1,1' && r.rounds === 1 && r.after.join() === '0,0' && r.gone && r.kept === 'air');

// 24B: a draw played the defeat tune over its own
await T('24B a draw plays only the draw sound', () => {
  const F = window.__frontline, G = F.G, made = [], A = window.BaseAudioContext.prototype, orig = A.createOscillator, o = {};
  A.createOscillator = function () { const n = orig.call(this); made.push(n); return n; };
  for (const [name, mine, theirs] of [['draw', 3, 3], ['defeat', 1, 3], ['victory', 3, 1]]) {
    const P = K.go({ mode: 'tdm' }); K.step(60, 50); G.match.teamScores[P.team] = mine; G.match.teamScores[1 - P.team] = theirs; made.length = 0; F.endMatch('time');
    o[name] = [K.$('endTitle').textContent, made.filter((n) => n.type === 'triangle').length, made.filter((n) => n.type === 'sawtooth').length]; // the tune (audio.js) and the brass (music.js)
  }
  A.createOscillator = orig; return o;
}, (r) => r.draw[0] === 'Draw' && r.draw[1] === 0 && r.draw[2] > 0 && r.defeat[1] > 0 && r.victory[1] > 0);

// 13B: the infected kept their grenades and claymore, and a claymore set as a survivor turned on the survivors
await T('13B infected players and bots have no grenades or claymore', () => {
  const F = window.__frontline, G = F.G; G.profile.loadout.equip = 'claymore'; const o = {};
  let P; do { P = K.go({ mode: 'infection', count: 5 }); } while (P.team === 1); // patient zero is drawn at random
  o.before = [P.grenades, P.equipLeft]; K.key('KeyV'); K.step(2); const mine = F.claymores.filter((c) => c.owner === P).length; P.equipLeft = 1;
  const zero = G.bots.find((b) => b.team === 1); P.protectUntil = 0; F.damage(P, 999, zero, { weapon: 'knife', melee: true }); K.step(1); o.mines = [mine, F.claymores.length]; for (let i = 0; i < 6; i++) K.step(15, 50);
  o.after = [G.state, P.team, P.grenades, P.equipLeft, K.$('nades').children.length]; const n = F.grenades.length; K.key('KeyG'); K.key('KeyV'); K.step(5); o.thrown = [F.grenades.length - n, F.claymores.length];
  o.bots = G.bots.map((b) => [b.team, b.brain.grenades].join()).sort();
  const box = G.world.pickups.find((p) => p.type === 'ammo'); K.put(P, { x: box.x, y: F.physics.supportHeight(box.x, box.z, 0.2, 0.5), z: box.z }); K.step(10); o.crate = P.grenades;
  G.profile.loadout.equip = 'none'; const Q = K.go({ mode: 'ffa' }); o.ffa = Q.grenades; return o;
}, (r) => r.before.join() === '2,1' && r.mines.join() === '1,0' && r.after.join() === 'playing,1,0,0,0' && r.thrown.join() === '0,0' && r.bots.join(' ') === '0,1 0,1 0,1 0,1 1,0' && r.crate === 0 && r.ffa === 2);

// 15B: one shared cooldown: after a sniper shot the pistol was up in 0.3 s but fired only at 1.28 s
await T('15B the pistol fires as soon as it is up after a sniper shot; the rifle keeps its own wait', () => {
  const F = window.__frontline, G = F.G, P = K.go({ mode: 'ffa', count: 0 }), o = {};
  const tap = () => { F.input.fire = true; K.step(1, 10); F.input.fire = false; K.step(1, 10); };
  P.weapons = ['l96', 'deagle', 'knife']; P.ammo.l96 = { mag: 5, res: 10 }; P.ammo.deagle = { mag: 7, res: 21 }; P.slot = 1; K.key('Digit1'); K.step(200, 10);
  const until = (id, t0) => { const n = P.ammo[id].mag; for (let i = 0; i < 200 && P.ammo[id].mag === n; i++) tap(); return +(G.now - t0).toFixed(2); };
  o.at = until('l96', G.now); o.slot = P.slot; o.shot = P.ammo.l96.mag; const t0 = G.now; K.key('Digit2'); F.input.aim = true; o.pistol = until('deagle', t0); K.step(20, 10); o.ads = P.adsT; F.input.aim = false;
  K.key('Digit1'); o.rifle = until('l96', t0); return o;
}, (r) => r.shot === 4 && r.pistol < 0.6 && r.ads > 0.3 && r.rifle >= 1.27);

// 15B, the same for bots: their guns shared one cooldown too
await T('15B a bot that changes gun keeps each gun\'s own cooldown', () => {
  const F = window.__frontline, G = F.G; K.go({ mode: 'ffa', count: 1 }); const b = G.bots[0].brain; F.setBotWeapon(G.bots[0], 'l96'); b.nextShot = G.now + 5;
  F.setBotWeapon(G.bots[0], 'usp'); const other = b.nextShot <= G.now; F.setBotWeapon(G.bots[0], 'l96'); return { other, kept: +(b.nextShot - G.now).toFixed(1) };
}, (r) => r.other && r.kept === 5);

// 16A: you could climb into a free seat next to an enemy, and ride along unhurt
await T('16A a free seat in an enemy\'s jeep is refused, in a teammate\'s it isn\'t; bots too', () => {
  const F = window.__frontline, G = F.G, o = {}; G.profile.lobby.vehicles = true; const P = K.go({ mode: 'tdm', map: 'radar', count: 3 }); G.profile.lobby.vehicles = false; G.match.bots.vehicles = false;
  const v = F.vehicles.find((q) => q.seats.length > 1), foe = G.bots.find((b) => b.team !== P.team), pal = G.bots.find((b) => b.team === P.team), by = () => { K.put(P, { x: v.x + v.spec.hw + 1, y: v.y, z: v.z }); P.vx = P.vz = P.vy = 0; K.step(2); };
  F.enterVehicle(foe, v, 0); v.speed = 0; by(); o.prompt = K.$('prompt').textContent; K.key('KeyE'); o.foe = [!!P.vehicle, F.enterVehicle(P, v, 1), F.enterVehicle(pal, v, 1)];
  v.seats[0] = null; foe.vehicle = null; F.enterVehicle(foe, v, 1); by(); K.key('KeyE'); o.gunner = !!P.vehicle; // an enemy on the gun, the wheel free
  v.seats[1] = null; foe.vehicle = null; K.put(foe, { x: v.x + 30, y: 0, z: v.z }); F.enterVehicle(pal, v, 0); by(); o.palPrompt = K.$('prompt').textContent; K.key('KeyE'); o.pal = P.vehicle === v && P.seat === 1; return o;
}, (r) => r.prompt === 'Enemies are in this jeep' && r.foe.join() === 'false,false,false' && !r.gunner && /Man the jeep gun/.test(r.palPrompt) && r.pal);

// 23A: Esc did nothing in the menus. Now it does what the screen's Back button does, a text box and a pop-up first
await T('23A Esc goes back in the menus, and closes a pop-up or leaves a text box first', () => {
  const F = window.__frontline, G = F.G, o = {}, esc = () => { K.key('Escape'); return K.screen(); };
  G.state = 'menu'; F.ui.showScreen('menu'); o.menu = esc();
  for (const [btn, name] of [['openSettings', 'settings'], ['openStreaks', 'streaks'], ['openCareer', 'career'], ['openControls', 'controls'], ['openLoadout', 'loadout'], ['deploy', 'loadout']]) { if (!K.$(btn)) { o[btn] = 'missing'; continue; } K.$(btn).click(); const was = K.screen(); o[btn] = [was === name, esc()].join(); }
  K.$('matchRulesBtn').click(); esc(); o.rules = [K.$('matchOpts').classList.contains('hidden'), K.screen(), document.activeElement.id].join();
  K.$('botRulesBtn').click(); esc(); o.bots = [K.$('botOpts').classList.contains('hidden'), K.screen()].join();
  F.openMp(); o.mp = K.screen(); K.$('mpCode').focus(); o.box = [esc(), document.activeElement === document.body].join(); o.mpBack = esc();
  F.openMp(); document.querySelector('#mp .panel').dataset.state = 'host'; o.room = esc(); document.querySelector('#mp .panel').dataset.state = 'choose'; esc(); // in a room: nothing (it would close the room)
  K.go({ mode: 'ffa' }); K.pause(); o.pause = K.screen(); K.$('pauseSettings').click(); o.fromPause = [K.screen(), esc(), G.state].join(); o.stay = [esc(), G.state].join(); // the pause menu stays (Resume is a click)
  F.endMatch('time'); K.step(400, 50); o.end = [K.screen(), esc()].join(); return o;
}, (r) => r.menu === 'menu' && ['openSettings', 'openStreaks', 'openCareer', 'openControls', 'openLoadout', 'deploy'].every((k) => r[k] === 'true,menu' || r[k] === 'missing') && r.rules === 'true,menu,matchRulesBtn' && r.bots === 'true,menu' && r.mp === 'mp' && r.box === 'mp,true' && r.mpBack === 'menu' && r.room === 'mp' && r.pause === 'pause' && r.fromPause === 'settings,pause,paused' && r.stay === 'pause,paused' && r.end === 'end,end');

// 11A and 19A stay as they are, but Match rules and the lobby say so
await T('11A 19A Match rules and the lobby say what a match with no limits and a host change mean', () => {
  const F = window.__frontline, L = F.G.profile.lobby, o = {}, keep = JSON.stringify(L), note = () => (K.$('ruleNote').classList.contains('hidden') ? '' : K.$('ruleNote').textContent);
  const pick = (id, html) => [...K.$(id).querySelectorAll('button')].find((b) => b.textContent === html).click();
  for (const m of ['ffa', 'tdm', 'gungame', 'infection', 'sandbox', 'snd', 'survival', 'zombies']) { L.mode = m; K.$('matchOpts').classList.add('hidden'); F.ui.showScreen('menu'); K.$('matchRulesBtn').click(); o[m] = [note()];
    if (m === 'ffa' || m === 'tdm') { pick('scoreLimSel', 'No limit'); o[m].push(note()); pick('timeLimSel', 'No limit'); o[m].push(note()); pick('timeLimSel', '10 min'); o[m].push(note()); } }
  K.$('matchOpts').classList.add('hidden'); Object.assign(L, JSON.parse(keep));
  window.__NET_OPTS = { nobroker: true }; F.openMp(); K.$('mpHost').click(); const set = (id, v) => { K.$(id).value = v; K.$(id).dispatchEvent(new Event('change', { bubbles: true })); }, lob = () => (K.$('mpRuleNote').classList.contains('hidden') ? '' : K.$('mpRuleNote').textContent);
  set('mpMode', 'zombies'); o.lobby = [lob()]; set('mpMode', 'snd'); o.lobby.push(lob()); set('mpMode', 'tdm'); o.lobby.push(lob()); set('mpScore', '0'); set('mpTime', '0'); o.lobby.push(lob()); K.$('mpBack').click(); K.$('mpBack').click(); return o;
}, (r) => { const no = 'With no limits the match only ends when you quit, and quitting gives no XP.', w = 'f the host leaves, the new host starts again from ';
  return ['ffa', 'tdm'].every((m) => JSON.stringify(r[m]) === JSON.stringify(['', '', no, ''])) && r.gungame[0] + r.infection[0] + r.sandbox[0] === '' && r.snd[0] === 'Multiplayer: i' + w + 'round 1. The score stays.'
    && r.survival[0] === 'Multiplayer: i' + w + 'wave 1.' && r.zombies[0] === r.survival[0] && JSON.stringify(r.lobby) === JSON.stringify(['I' + w + 'wave 1.', 'I' + w + 'round 1. The score stays.', '', no]); });

// ---- more

await browser.close();
check('no page errors', !errors.length, errors.slice(0, 3));
console.log(fail.length ? 'FAILED: ' + fail.join(', ') : 'ALL OK choices');
process.exitCode = fail.length ? 1 : 0;
