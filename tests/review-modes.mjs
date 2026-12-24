// Deep review 2026-12, match and mode logic: one block per finding (DR-A1 to DR-A24, DR-F10). Each check fails on the
// code before its fix. One page for solo play, then one host + joiner room (manual codes, no broker).
// usage: node tests/review-modes.mjs [A16]        (one finding only; FPS_LOOPBACK=1 to connect over 127.0.0.1, see README)
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { open } from './harness.mjs';
const HERE = path.dirname(fileURLToPath(import.meta.url)), { chromium } = createRequire(import.meta.url)('playwright');
const THREE = fs.readFileSync(path.join(HERE, 'three.min.js'), 'utf8'), HTML = fs.readFileSync(path.join(HERE, '../dist-standalone/frontline_solo_ops.html'), 'utf8');
const fail = [], only = process.argv[2]; // only = one solo finding, e.g. A16
const t0 = Date.now(), check = (id, ok, info) => { console.log(`${ok ? 'ok   ' : 'FAIL '}${id} (${((Date.now() - t0) / 1000).toFixed(0)} s)${ok ? '' : ' ' + JSON.stringify(info)}`); if (!ok) fail.push(id); };
const { browser, page, errors } = await open({ stub: true, w: 640, h: 360 });
const T = async (id, fn, good) => { if (only && !id.startsWith(`DR-${only} `)) return; let r; try { r = await page.evaluate(fn); } catch (e) { check(id, false, String(e.message).split('\n')[0]); return; } check(id, !!good(r), r); };
await page.evaluate(() => {
  const F = window.__frontline, D = document;
  const key = (code) => { for (const t of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(t, { code, bubbles: true })); };
  window.K = {
    key, $: (id) => D.getElementById(id), step: (n, ms) => window.__step(n, ms),
    // a match that has started, bots standing still
    go(o, frames = 68) { F.input.freeLook = true; F.deploy({ map: 'yard', skill: 1, count: 3, ...o }); window.__step(frames, 50); for (const b of F.G.bots) { b.brain.stunUntil = 1e9; b.protectUntil = 0; } F.G.player.protectUntil = 1e9; return F.G.player; },
    pauseThen(id, clicks = 1) { F.input.freeLook = true; F.G.player.lastHitAt = -10; key('Escape'); for (let i = 0; i < clicks; i++) D.getElementById(id).click(); },
    quit() { K.pauseThen('quit', 2); },
    fall(u) { u.protectUntil = 0; F.damage(u, 9999, null, { weapon: 'fall' }); },
    put: (u, p) => Object.assign(u, { x: p.x, y: p.y, z: p.z }),
  };
});

// A7: quitting from a vehicle left the vehicle panel up and the ammo and crosshair hidden for the whole next match
await T('DR-A7 the vehicle panel is gone in the next match', () => {
  const F = window.__frontline, G = F.G; G.profile.lobby.vehicles = true;
  const P = K.go({ mode: 'tdm', map: 'gorge' }), v = F.vehicles[0]; Object.assign(P, { x: v.x + 2, y: v.y, z: v.z }); K.step(1); K.key('KeyE'); K.step(3);
  const o = { drove: !!P.vehicle && K.$('hud').classList.contains('in-vehicle') };
  K.quit(); o.state = G.state; G.profile.lobby.vehicles = false; K.go({ mode: 'ffa' });
  return { ...o, stuck: K.$('hud').classList.contains('in-vehicle'), panel: !K.$('vehHud').classList.contains('hidden') };
}, (r) => r.drove && r.state === 'menu' && !r.stuck && !r.panel);

// A1: 99 meant "no respawn", but it is also just 99 s on the match clock
await T('DR-A1 the respawn countdown runs at 2:00 of a match too', () => {
  const G = window.__frontline.G, out = {}; G.profile.settings.killcam = false;
  for (const mode of ['ffa', 'survival', 'zombies']) for (const last of [false, true]) {
    if (mode === 'ffa' && last) continue;
    const P = K.go({ mode }); G.now = 120; G.match.nextSpawnAt = 1e9; if (last) G.match.lives = 1; K.fall(P);
    const seen = []; for (let i = 0; i < 3; i++) { K.step(20); seen.push(K.$('deathTimer').textContent); }
    out[mode + (last ? ' last life' : '')] = seen;
  }
  G.profile.settings.killcam = true; return out;
}, (r) => { const run = (l) => l.every((t) => /^Respawn in \d/.test(t)) && new Set(l).size === 3, out = (l) => l.every((t) => t === 'No lives left');
  return run(r.ffa) && run(r.survival) && run(r.zombies) && out(r['survival last life']) && out(r['zombies last life']); });

// A2: the HUD wrote the infinity sign over the round clock on every frame
await T('DR-A2 Search & Destroy shows the round clock and the bomb countdown', () => {
  const F = window.__frontline, G = F.G; K.go({ mode: 'snd', count: 4 });
  const see = () => { const l = new Set(); for (let i = 0; i < 60; i++) { K.step(1); l.add(K.$('scT').textContent); } return [...l]; };
  const o = { round: see() }, P = G.player; // plant: hold E on a site
  let site = null; for (const u of G.bots) if (u.team === P.team) { const g = G.match.hook.botGoal(u); if (g) site = g; }
  K.put(P, site); F.input.keys[G.profile.settings.keys.interact] = true; K.step(200); F.input.keys[G.profile.settings.keys.interact] = false;
  o.planted = !!G.match.hook.netState()[4]; o.bomb = see(); K.go({ mode: 'ffa', limits: { ffa: { time: 0 } } }); o.noLimit = see(); return o;
}, (r) => r.round.every((t) => +t > 80 && +t <= 100) && r.planted && r.bomb.every((t) => +t > 25 && +t <= 35) && r.noLimit.join() === '∞');

// A3: the Use key did nothing anywhere in Search & Destroy but plant and defuse
await T('DR-A3 Use picks up guns and opens care packages in Search & Destroy', () => {
  const F = window.__frontline, G = F.G, st = F.streakState, P = K.go({ mode: 'snd', count: 4 }), o = {};
  F.worldprops.dropWeapon('rpg', P.x, P.y, P.z, null, true); K.step(3); o.prompt = K.$('prompt').textContent; K.key('KeyE'); K.step(2); o.gun = P.weapons.includes('rpg');
  st.ready.push('care'); P.pitch = -1.2; K.step(2); K.key('KeyF'); K.step(80, 50); o.dropped = st.crates.length; if (st.crates[0]) K.put(P, st.crates[0]); K.step(2); K.key('KeyE'); K.step(2); o.left = st.crates.length;
  // on a site E still belongs to the bomb: a gun lying there stays on the floor
  let site = null; for (const u of G.bots) if (u.team === P.team) { const g = G.match.hook.botGoal(u); if (g) site = g; }
  K.put(P, site); F.worldprops.dropWeapon('m249', P.x, P.y, P.z, null, true); K.step(3); o.plantHint = K.$('prompt').textContent; K.key('KeyE'); K.step(2); o.tookOnSite = P.weapons.includes('m249'); return o;
}, (r) => /RPG/.test(r.prompt) && r.gun && r.dropped === 1 && r.left === 0 && /plant/.test(r.plantHint) && !r.tookOnSite);

// A4: Pause, Redeploy kept the enemy flag in your hands at a spawn next to your own base
await T('DR-A4 Redeploy leaves a carried flag behind', () => {
  const G = window.__frontline.G, P = K.go({ mode: 'ctf', map: 'outpost' }), H = G.match.hook;
  const f = H.netState()[1], at = { x: f[2], y: f[3], z: f[4] }; for (const b of G.bots) b.alive = false; // nobody near the flag
  K.put(P, at); K.step(3); const o = { had: H.isCarrier(P) };
  K.pauseThen('redeploy'); K.step(30); const n = H.netState()[1];
  return { ...o, state: G.state, still: H.isCarrier(P), flag: n[0], moved: Math.hypot(n[2] - at.x, n[4] - at.z), away: Math.hypot(P.x - at.x, P.z - at.z), score: G.match.teamScores.join() };
}, (r) => r.had && r.state === 'playing' && !r.still && r.flag === 2 && r.moved < 2 && r.away > 10 && r.score === '0,0');

// A6: Redeploy skipped the mode's spawn step, so an infected player lost their speed until the next death
await T('DR-A6 an infected player keeps their speed after Redeploy', () => {
  const F = window.__frontline, G = F.G, P = K.go({ mode: 'infection', count: 5 });
  for (const b of G.bots) b.protectUntil = 1e9;
  if (P.team !== 1) { P.protectUntil = 0; F.damage(P, 999, G.units.find((u) => u.team === 1), { weapon: 'knife', melee: true }); K.step(260); }
  const before = P.speedMul; K.pauseThen('redeploy'); K.step(3); return { team: P.team, state: G.state, before, after: P.speedMul };
}, (r) => r.team === 1 && r.state === 'playing' && r.before === 1.25 && r.after === 1.25);

// A8: "Buy back" sold you the gun with the ammo it had when you swapped it away (0 / 0)
await T('DR-A8 a gun bought back in Zombies comes with ammo', () => {
  const G = window.__frontline.G, P = K.go({ mode: 'zombies' }); G.match.points = 20000; G.match.nextSpawnAt = 1e9;
  const buy = (name) => { for (const p of G.world.pickups) { K.put(P, p); K.step(1); const t = K.$('prompt').textContent; if (t.includes(name)) { K.key('KeyE'); K.step(2); return t; } } return ''; };
  buy('MP5'); const full = { ...P.ammo.mp5 }; P.ammo.mp5 = { mag: 0, res: 0 };
  P.slot = P.weapons.indexOf('mp5'); buy('M870'); const gone = !P.weapons.includes('mp5'), prompt = buy('MP5');
  return { full, gone, prompt, now: P.ammo.mp5, has: P.weapons.includes('mp5') };
}, (r) => r.gone && /Buy back/.test(r.prompt) && r.has && r.full.mag > 0 && r.now.mag === r.full.mag && r.now.res === r.full.res);

// A9: the end after the last life ran on a wall-clock timer: under the Pause menu, and a frame after the respawn
await T('DR-A9 the last life ends on the match clock, not under the Pause menu', async () => {
  const G = window.__frontline.G, P = K.go({ mode: 'survival' }), o = {}; G.match.lives = 1; K.fall(P); K.step(30);
  K.pauseThen('pauseTitle'); await new Promise((r) => setTimeout(r, 1900)); o.paused = [G.state, K.$('pause').classList.contains('hidden')];
  K.$('resume').click(); K.step(2); o.resumed = G.state; o.back = 0;
  for (let i = 0; i < 120 && G.state === 'dead'; i++) { K.step(1); if (P.alive) o.back++; }
  o.end = G.state; o.reason = K.$('endTitle').textContent; return o;
}, (r) => r.paused[0] === 'paused' && !r.paused[1] && r.resumed === 'dead' && r.back === 0 && ['ended', 'finale'].includes(r.end));

// A10: round 1 opened without a word on what to do
await T('DR-A10 round 1 of Search & Destroy says attack or defend', () => {
  const G = window.__frontline.G; K.go({ mode: 'snd', count: 4 }, 0); const l = new Set();
  for (let i = 0; i < 400; i++) { K.step(1); const t = K.$('bannerTitle').textContent + ': ' + K.$('bannerSub').textContent; if (K.$('banner').classList.contains('show')) l.add(t); }
  return { attack: /you attack/.test(G.match.hook.score().sub), l: [...l] };
}, (r) => r.l.length === 1 && (r.attack ? /^Round 1: Attack/ : /^Round 1: Defend/).test(r.l[0]));

// A11 + B23: sentries, claymores, smoke and grenades of one round stood in the next, and survivors lost their kill count
await T('DR-A11 a new Search & Destroy round starts clean, and a survivor keeps their streak', () => {
  const F = window.__frontline, G = F.G, st = F.streakState, P = K.go({ mode: 'snd', count: 4 }); P.streak = 4;
  st.ready.push('sentry'); K.key('KeyF'); K.key('KeyV'); K.step(2);
  const sen = st.sentries[0], o = { before: [st.sentries.length, F.claymores ? F.claymores.length : P.equipLeft === 0 ? 1 : 0] }, count = (f) => { let n = 0; G.scene.traverse((q) => { if (f(q)) n++; }); return n; };
  st.ready.push('mortar'); const bot = G.bots.find((b) => b.team === P.team), dead = G.bots.find((b) => b.team === P.team && b !== bot); if (bot) bot.streak = 2;
  if (dead) { dead.streak = 5; K.fall(dead); } for (const b of G.bots) if (b.team !== P.team) K.fall(b);
  const cl = P.equipLeft; let n = 0; while (!/you defend|you attack/.test(G.match.hook.score().sub) || G.match.hook.netState()[0] < 2) { K.step(1); if (++n > 600) break; if (n === 200) F.throwGrenade(P, P.x, P.y + 1, P.z, 0, 1, 0, 3, 'smoke'); if (n === 235) F.throwGrenade(P, P.x, P.y + 1, P.z, 0, 1, 0, 9, 'frag'); }
  return { ...o, cl, round: G.match.hook.netState()[0], sentries: st.sentries.length, mesh: count((q) => q === sen.mesh), claymores: F.claymores && F.claymores.length, smokes: F.smokes && F.smokes.length, grenades: F.grenades.length, ready: st.ready.join(), deaths: P.deaths, streak: P.streak, bots: [bot && bot.streak, dead && dead.streak], alive: G.units.every((u) => u.alive) };
}, (r) => r.before.join() === '1,1' && r.round === 2 && !r.sentries && !r.mesh && r.claymores === 0 && r.smokes === 0 && r.grenades === 0 && r.ready === 'mortar' && r.streak === 4 && r.bots.join() === '2,0');

// A12: Counter-UAV from the Sandbox weapon menu waited for F, and F threw it away
await T('DR-A12 Counter-UAV from the Sandbox weapon menu jams at once', () => {
  const F = window.__frontline, G = F.G; K.go({ mode: 'sandbox' }); for (const b of G.bots) b.brain.uavUntil = 999;
  K.key('KeyB'); [...document.querySelectorAll('#armExtras button')].find((q) => /COUNTER/.test(q.textContent)).click(); F.input.freeLook = true; K.step(3);
  return { state: G.state, ready: F.streakState.ready.join(), jammed: G.bots.length > 0 && G.bots.every((b) => b.brain.uavUntil === 0), banner: K.$('bannerTitle').textContent };
}, (r) => r.state === 'playing' && r.ready === '' && r.jammed && r.banner === 'COUNTER-UAV');

// A16: a crate could name a reward you already held, and give nothing
await T('DR-A16 a care package never gives a reward you already hold', () => {
  const F = window.__frontline, st = F.streakState, P = K.go({ mode: 'sandbox', count: 0 }), got = [], real = Math.random;
  for (const roll of [0, 0.2, 0.4, 0.55, 0.7, 0.99]) {
    st.ready.length = 0; st.ready.push('care', 'mortar'); P.pitch = -1.2; K.step(2); K.key('KeyF'); K.step(80, 50); const c = st.crates[0]; K.put(P, c); st.uavUntil = 0; P.health = 40;
    Math.random = () => roll; try { K.key('KeyE'); } finally { Math.random = real; }
    got.push(st.ready.filter((x) => x !== 'mortar').join() || (st.uavUntil > 0 ? 'uav' : P.health === 100 ? 'refill' : 'nothing'));
  }
  return got;
}, (r) => r.length === 6 && !r.includes('nothing') && ['refill', 'sentry', 'air', 'uav'].every((x) => r.includes(x)));

// F10: opening your own care package asked for a sound that audio.js doesn't have
await T('DR-F10 opening a care package makes a sound', async () => {
  const F = window.__frontline, st = F.streakState, P = K.go({ mode: 'sandbox', count: 0 }), real = Math.random; let n = 0;
  F.G.profile.settings.volume = 0.6; let pr = (window.AudioContext || window.webkitAudioContext).prototype; while (!Object.prototype.hasOwnProperty.call(pr, 'createOscillator')) pr = Object.getPrototypeOf(pr);
  st.ready.push('care'); P.pitch = -1.2; K.step(2); K.key('KeyF'); K.step(80, 50); K.put(P, st.crates[0]); await new Promise((r) => setTimeout(r, 1300)); // the 60-voice cap counts in real time
  const make = pr.createOscillator; pr.createOscillator = function (...a) { n++; return make.apply(this, a); }; Math.random = () => 0; try { K.key('KeyE'); } finally { Math.random = real; pr.createOscillator = make; }
  return { opened: !st.crates.length, tones: n };
}, (r) => r.opened && r.tones >= 2);
{ // and every sound the code asks for by name exists
  const src = path.join(HERE, '../src'), js = fs.readdirSync(src, { recursive: true }).filter((f) => String(f).endsWith('.js')).map((f) => fs.readFileSync(path.join(src, String(f)), 'utf8'));
  const a = fs.readFileSync(path.join(src, 'engine/audio.js'), 'utf8'), miss = [...new Set(js.flatMap((s) => [...s.matchAll(/\bplay\('(\w+)'/g)].map((m) => m[1])))].filter((k) => !new RegExp(`^\\s+${k}: \\(`, 'm').test(a) && !new RegExp(`\\b${k}: \\(d`).test(a));
  if (!only) check('DR-F10 no sound name without a sound', !miss.length, miss);
}

// A13: Match rules said "Kills to win" for modes that don't count kills
await T('DR-A13 Match rules name what the score limit counts', () => {
  const F = window.__frontline, o = {}; if (F.G.state !== 'menu') K.quit(); F.ui.showScreen('menu');
  for (const m of ['ffa', 'tdm', 'ctf', 'dom', 'koth', 'snd']) { document.querySelector(`#modeSel [data-v="${m}"]`).click(); if (K.$('matchOpts').classList.contains('hidden')) K.$('matchRulesBtn').click(); o[m] = K.$('scoreLimLabel').textContent; }
  document.querySelector('#modeSel [data-v="ffa"]').click(); K.$('matchOptsX').click(); return o;
}, (r) => r.ffa === 'Kills to win' && r.tdm === 'Team score to win' && r.ctf === 'Captures to win' && r.dom === 'Points to win' && r.koth === 'Hill seconds to win' && r.snd === 'Rounds to win');

// A14: "Most kills" stayed 0 forever for the three objective modes, and was shown for the Range, which keeps none
await T('DR-A14 the menu\'s best line moves for every mode that shows it', () => {
  const F = window.__frontline, G = F.G, o = {}, line = (m) => { document.querySelector(`#modeSel [data-v="${m}"]`).click(); return K.$('bestLine').textContent; };
  for (const [m, k] of [['dom', 17], ['koth', 8], ['snd', 5], ['ctf', 4]]) { const P = K.go({ mode: m }, 2); P.kills = k; F.endMatch('time'); for (let i = 0; i < 400 && G.state !== 'ended'; i++) K.step(1, 50); K.$('endMenu').click(); o[m] = line(m); }
  G.profile.best.flick = 12; G.profile.best.track = 340; o.range = line('range'); o.saved = JSON.parse(localStorage.getItem('frontline_solo_ops_v2')).best.dom; line('ffa'); return o;
}, (r) => /domination match: 17$/.test(r.dom) && / 8$/.test(r.koth) && / 5$/.test(r.snd) && / 4$/.test(r.ctf) && r.range === 'Best drills: 12 flick hits · 340 tracking damage' && r.saved === 17);

// A15: Gun Game: a full tie at the timer was a Victory, and the winner's HUD read tier 13 of 12
await T('DR-A15 Gun Game end screen tells the truth', () => {
  const F = window.__frontline, G = F.G, o = {}, end = () => { F.endMatch('time'); for (let i = 0; i < 400 && G.state !== 'ended'; i++) K.step(1, 50); return K.$('endTitle').textContent + ': ' + K.$('endDetail').textContent; };
  K.go({ mode: 'gungame' }, 70); o.tie = end();
  let P = K.go({ mode: 'gungame' }, 70); P.gg = 2; P.kills = 2; o.ahead = end();
  K.go({ mode: 'gungame' }, 70); G.bots[0].gg = 3; G.bots[0].kills = 3; o.behind = end().replace(G.bots[0].name, 'BOT');
  P = K.go({ mode: 'gungame' }, 70); P.gg = 11; F.damage(G.bots[0], 999, P, { weapon: 'knife', melee: true, dist: 1 }); o.tier = G.match.hook.score().a; for (let i = 0; i < 400 && G.state !== 'ended'; i++) K.step(1, 50); o.won = K.$('endTitle').textContent + ': ' + K.$('endDetail').textContent; return o;
}, (r) => /^Draw: Tied/.test(r.tie) && r.ahead === 'Victory: You were on the highest tier when time ran out.' && r.behind === 'Defeat: BOT was on tier 4 when time ran out.' && r.tier === '12' && r.won === 'Victory: You climbed the whole ladder.');

// A17: sticky grenades gave no "Grenade kill"
await T('DR-A17 a sticky grenade kill is a grenade kill', () => {
  const F = window.__frontline, G = F.G, o = {};
  for (const kind of ['frag', 'sticky', 'claymore']) { const P = K.go({ mode: 'ffa' }), v = G.bots[0]; F.damage(v, 999, P, { weapon: kind, explosive: true }); o[kind] = [P.kills, [...G.match.xp.keys()].includes('Grenade kill')]; }
  return o;
}, (r) => r.frag.join() === '1,true' && r.sticky.join() === '1,true' && r.claymore.join() === '1,false');

// A19: headshots, knife and grenade kills and medals went to Career at once, everything else only when a match ends
await T('DR-A19 a match you quit adds nothing to Career, a finished one adds everything once', () => {
  const F = window.__frontline, G = F.G, now = () => { const c = G.profile.career; return [c.kills, c.headshots, (c.medals || {}).headshot || 0, c.knifeKills, c.grenadeKills, c.matches]; };
  const three = () => { const P = K.go({ mode: 'ffa' }), [a, b, c] = G.bots; F.damage(a, 999, P, { weapon: 'm4', headshot: true, zone: 'head', dist: 10 }); F.damage(b, 999, P, { weapon: 'knife', melee: true, dist: 1 }); F.damage(c, 999, P, { weapon: 'frag', explosive: true }); };
  const a = now(); three(); K.quit(); const b = now(); three(); F.endMatch('time'); for (let i = 0; i < 400 && G.state !== 'ended'; i++) K.step(1, 50); const c = now();
  return { quit: b.map((v, i) => v - a[i]).join(), ended: c.map((v, i) => v - b[i]).join() };
}, (r) => r.quit === '0,0,0,0,0,0' && r.ended === '3,1,1,1,1,1');

// A18: just looking at Standard overwrote the guns saved for Overkill
await T('DR-A18 looking at another weapon set keeps the guns you saved', () => {
  const F = window.__frontline, pr = F.G.profile, lo = pr.loadout, keep = { ...lo }, o = {}, tap = (q) => document.querySelector(q).click(), saved = () => [lo.primary, lo.secondary, lo.third].join(' ');
  if (F.G.state !== 'menu') { if (F.G.state === 'ended') K.$('endMenu').click(); else K.quit(); } F.ui.showScreen('menu');
  const xp = pr.xp; pr.xp = 1e6; pr.settings.slots = 'overkill'; Object.assign(lo, { primary: 'deagle', secondary: 'barrett', third: 'm249' });
  K.$('openLoadout').click(); tap('#slotSel [data-v="classic"]'); o.shown = K.$('loSummary').textContent.split(' · ').slice(0, 2).length; tap('#slotSel [data-v="overkill"]'); o.looked = saved();
  // a pick in Standard changes that slot only; a pick in Overkill of a gun you carry swaps the two
  tap('#slotSel [data-v="classic"]'); tap('#loTabs [data-t="g0"]'); tap('#loRow [data-v="ak47"]'); o.pick = saved();
  tap('#slotSel [data-v="overkill"]'); tap('#loRow [data-v="m249"]'); o.swap = saved();
  K.$('loadoutDone').click(); pr.xp = xp; pr.settings.slots = 'classic'; Object.assign(lo, keep); return o;
}, (r) => r.looked === 'deagle barrett m249' && r.pick === 'ak47 barrett m249' && r.swap === 'm249 barrett ak47');

// A20: sentries, choppers, claymores and smoke stayed in the menu's 3D background after quitting
await T('DR-A20 no war gear left behind the menu after quitting', () => {
  const F = window.__frontline, G = F.G, st = F.streakState;
  const P = K.go({ mode: 'sandbox', count: 0 }); st.ready.push('sentry', 'chopper'); K.key('KeyF'); K.key('KeyF'); K.key('KeyV'); F.throwGrenade(P, P.x, P.y + 1, P.z, 0, 1, 0, 1, 'smoke'); K.step(120);
  const mine = [st.sentries[0].mesh, st.choppers[0].m.root, ...G.scene.children.filter((q) => q.type === 'Group' && q.children.length === 14 && q.children[0].isSprite)], out = mine.length; K.quit(); K.step(10);
  return { state: G.state, out, left: mine.filter((q) => q.parent).length, lists: [st.sentries.length, st.choppers.length, F.claymores ? F.claymores.length : -1, F.smokes ? F.smokes.length : -1].join() };
}, (r) => r.state === 'menu' && r.out === 3 && r.left === 0 && r.lists === '0,0,0,0');

// A21: the Custom Map tile was drawn once, before you built anything
await T('DR-A21 the Custom Map tile shows what you built', () => {
  const F = window.__frontline; if (F.G.state !== 'menu') K.quit(); F.ui.showScreen('menu'); const KEY = 'frontline_custom_map', old = localStorage.getItem(KEY);
  const c = document.querySelector('#mapSel [data-v="custom"] canvas').getContext('2d'), draw = c.fillRect; let n = 0; c.fillRect = function (...a) { n++; return draw.apply(this, a); };
  const shown = () => { n = 0; F.ui.showScreen('career'); F.ui.showScreen('menu'); return n; };
  localStorage.setItem(KEY, JSON.stringify({ name: 'MY MAP', objs: [] })); const empty = shown();
  localStorage.setItem(KEY, JSON.stringify({ name: 'MY MAP', objs: [{ t: 'box', x: 2, y: 0, z: 2, r: 0 }, { t: 'wall', x: 9, y: 0, z: 2, r: 0 }] })); const two = shown();
  if (old) localStorage.setItem(KEY, old); else localStorage.removeItem(KEY); delete c.fillRect; return { empty, two };
}, (r) => r.empty > 0 && r.two === r.empty + 2);

// A22: with one or two killstreaks equipped the HUD kept numbers for rewards you don't have
await T('DR-A22 the HUD shows only the killstreaks you picked', () => {
  const st = window.__frontline.G.profile.streaks, keep = st.picks, o = [], row = () => [0, 1, 2].filter((i) => !K.$('pip' + i).classList.contains('hidden')).map((i) => K.$('pip' + i).textContent).join();
  for (const p of [['chopper'], ['uav', 'air'], ['uav', 'mortar', 'sentry']]) { st.picks = p; K.go({ mode: 'ffa' }, 2); o.push(row()); }
  st.picks = keep; return o;
}, (r) => r.join('|') === '9|3,11|3,5,7');

// A23: a survivor's vest changed armour but not speed
await T('DR-A23 vests change a survivor\'s speed in Infection, the infected stay at 1.25', () => {
  const F = window.__frontline, G = F.G, lo = G.profile.loadout, keep = lo.vest, o = {};
  for (const v of ['light', 'standard', 'heavy']) { lo.vest = v; let P, n = 0; do P = K.go({ mode: 'infection', count: 5 }, 2); while (P.team === 1 && n++ < 30); o[v] = P.speedMul; if (v === 'heavy') { K.step(200); P.protectUntil = 0; F.damage(P, 999, G.units.find((u) => u.team === 1), { weapon: 'knife', melee: true }); K.step(260); o.infected = [P.team, P.alive, P.speedMul].join(); } }
  lo.vest = keep; return o;
}, (r) => r.light === 1.07 && r.standard === 1 && r.heavy === 0.93 && r.infected === '1,true,1.25');

// A24: the care package help promised armour (there is none) and always said E
await T('DR-A24 care package help names your Use key and no armour', () => {
  const F = window.__frontline, k = F.G.profile.settings.keys, o = [], text = () => { K.$('openStreaks').click(); const t = [...document.querySelectorAll('#streakCards p')].map((p) => p.textContent).find((s) => /crate/i.test(s)); K.$('streaksDone').click(); return t; };
  if (F.G.state !== 'menu') K.quit(); F.ui.showScreen('menu'); k.interact = 'KeyP'; o.push(text()); F.input.touch = true; o.push(text()); F.input.touch = false; k.interact = 'KeyE'; o.push(text()); return o;
}, (r) => /press P:/.test(r[0]) && /tap Use:/.test(r[1]) && /tap Streak/.test(r[1]) && /press E:/.test(r[2]) && !r.some((t) => /armou?r|[{}]/.test(t)));

// ---- end solo
await browser.close();

// ================= multiplayer: a host and a joiner =================
const mpb = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-features=WebRtcHideLocalIpsWithMdns', '--allow-loopback-in-peer-connection'] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), ev = (p, f, a) => p.evaluate(f, a);
async function mk(tag) {
  const p = await mpb.newPage({ viewport: { width: 320, height: 240 } });
  p.on('pageerror', (e) => errors.push(tag + ' ' + e.message));
  await p.route('**/three.min.js', (r) => r.fulfill({ contentType: 'application/javascript', body: THREE }));
  await p.route('http://game.local/', (r) => r.fulfill({ contentType: 'text/html', body: HTML }));
  await p.addInitScript(`window.__rafq=[];window.__t=0;window.requestAnimationFrame=function(f){window.__rafq.push(f);return window.__rafq.length;};
window.__step=function(n,dtms){dtms=dtms||16.6667;for(let i=0;i<n;i++){window.__t+=dtms;const q=window.__rafq;window.__rafq=[];for(const f of q)f(window.__t);}};
performance.now=function(){return window.__t;}; window.__NET_OPTS={nostun:true,nobroker:true,loopback:${process.env.FPS_LOOPBACK === '1'}};`);
  await p.goto('http://game.local/'); await p.waitForFunction(() => window.__frontline && window.__frontline.ready, null, { timeout: 30000, polling: 50 });
  await ev(p, () => { const r = window.__frontline.G.renderer; r.clear = () => {}; r.clearDepth = () => {}; r.render = (s, c) => { s.updateMatrixWorld(); if (c && !c.parent) c.updateMatrixWorld(); }; window.__frontline.input.freeLook = true; window.__seen = []; });
  return p;
}
// sameTeam false: the joiner plays against the host. run() steps both and writes down every banner the joiner sees.
async function room(mode, sameTeam) {
  const H = await mk('HOST'), C = await mk('JOINER'), cfg = { mode, map: 'yard', difficulty: 'normal', count: 3, sameTeam };
  await ev(H, (c) => window.__frontline.net.hostOpen('ALPHA', c), cfg);
  const reply = await ev(C, (c) => window.__frontline.net.joinManual('BRAVO', c), await ev(H, () => window.__frontline.net.hostInvite()));
  await ev(H, (r) => window.__frontline.net.hostAccept(r), reply);
  for (let i = 0; i < 60 && !(await ev(C, () => !!window.__frontline.net.session.link)); i++) await sleep(50);
  await ev(C, () => window.__frontline.net.setReady(true));
  for (let i = 0; i < 100 && !(await ev(H, () => window.__frontline.net.canStart())); i++) await sleep(50);
  await ev(H, (c) => { const n = window.__frontline.net; n.hostCfg(c); n.hostStart(); }, cfg);
  for (let i = 0; i < 40 && (await ev(C, () => window.__frontline.G.state)) !== 'deploy'; i++) await sleep(50);
  await ev(H, () => { window.__frontline.G.match.rules = { passive: true }; });
  const look = () => { window.__step(4); const b = document.getElementById('banner'), t = document.getElementById('bannerTitle').textContent + ': ' + document.getElementById('bannerSub').textContent; if (b.classList.contains('show') && window.__seen[window.__seen.length - 1] !== t) window.__seen.push(t); };
  const run = async (frames) => { for (let i = 0; i < frames; i += 4) { await ev(H, () => window.__step(4)); await ev(C, look); if (i % 20 === 0) await sleep(5); } };
  await run(240);
  return { H, C, run, seen: () => ev(C, () => window.__seen.splice(0)) };
}

if (!only) { // Search & Destroy, the joiner on the other side
  const { H, C, run, seen } = await room('snd', false), me = await ev(C, () => window.__frontline.G.player.team);
  const wipe = (team) => ev(H, (t) => { const F = window.__frontline; for (const u of F.G.units) if (u.team === t && u.alive) { u.protectUntil = 0; F.damage(u, 9999, null, { weapon: 'fall' }); } }, team);
  await ev(H, () => { const F = window.__frontline, P = F.G.player; F.streakState.ready.push('sentry'); for (const c of ['KeyF', 'KeyV']) window.dispatchEvent(new KeyboardEvent('keydown', { code: c })); P.streak = 3; });
  const set = () => { const F = window.__frontline; return [F.streakState.sentries.length, F.claymores ? F.claymores.length : -1]; };
  await run(60); const s1 = await ev(C, set);
  const l1 = await seen(); await wipe(me); await run(500); const l2 = await seen();
  check('DR-A10 a joiner is told its own side at every round start', me === 1 && l1.join() === 'Round 1: Defend A and B' && l2.filter((t) => /^Round/.test(t)).join() === 'Round 2: Attack: plant at A or B', { me, l1, l2 });
  const won = l2.filter((t) => /won/.test(t)); // the host's own words must stay on the host's screen
  check('DR-A25 a joiner who lost the round is not told "Your team won the round"', won.length === 1 && /^TASK FORCE won the round/.test(won[0]), won);
  const s2 = await ev(C, set), kept = await ev(H, () => window.__frontline.G.player.streak);
  check('DR-A11 a joiner sees the old round\'s sentry and claymore go', s1.join() === '1,1' && s2.join() === '0,0' && kept === 3, { s1, s2, kept });
  const lab = await ev(H, () => { window.__frontline.openMp(); const m = document.getElementById('mpMode'); m.value = 'snd'; m.dispatchEvent(new Event('change', { bubbles: true })); return document.getElementById('mpScoreLabel').textContent; });
  check('DR-A13 the multiplayer lobby says it too', lab === 'Rounds to win', lab);
  // ---- snd room
  await H.close(); await C.close();
}

if (!only) {
  const { H, C, run, seen } = await room('zombies', true); await seen();
  await ev(H, () => { const F = window.__frontline, P = F.G.player; P.protectUntil = 0; F.damage(P, 9999, null, { weapon: 'fall' }); }); await run(240); const l = await seen(), down = await ev(H, () => !!window.__frontline.G.player.downed);
  check('DR-A25 when the host goes down, joiners read the host\'s name, not "You\'re down!"', down && l.some((t) => /^ALPHA is down/.test(t)) && !l.some((t) => /You.re down|YOU is/.test(t)), { down, l });
  await H.close(); await C.close();
}

// ---- end
await mpb.close();
check('no page errors', !errors.length, errors.slice(0, 3));
console.log(fail.length ? 'FAILED: ' + fail.join(', ') : 'ALL OK review-modes');
process.exitCode = fail.length ? 1 : 0;
