// Names and numbers the player reads never show "undefined", "null" or "NaN". Node only, no browser (a small fake page,
// tests/fakedom.mjs): node tests/names.mjs
// Brian 2026-12-15: in a bot match on a phone a kill feed line read "RAVEN USP .45 HS undefined" (the victim had no name).
//  - KF-1 every unit gets a real name (makeUnit), and a roster update without a name keeps the old one (setName)
//  - KF-2 the kill feed and the death screen never print a missing name
//  - KF-3 bot callsigns never run out (the 15th bot used to get undefined)
//  - KF-4 joiners: the host's kill message names both sides, so a killer who just left shows by name (it used to read
//    as a suicide) and a victim not in the roster yet still gets a line
// Sweep of other player-facing text built from names or numbers:
//  - SW-1 Domination / King of the Hill with "No limit" read "First to Infinity"
//  - SW-2 Gun Game on a joiner: the leader's tier read "NaN" until the host sent it; the end screen crashed on an empty board
//  - SW-3 Survival on a joiner: "Next wave in -312" (the host never sent the next wave time)
//  - SW-4 fmtTime of a missing time read "NaN:NaN"; the scoreboard's Ping column could read "NaN ms"
//  - SW-5 a bad ping reply from a joiner made the host's round-trip time NaN; FFA end screen crashed with nobody left;
//    the start-up error line could read "(undefined)"
import { dom } from './fakedom.mjs';
import fs from 'fs';
const SRC = new URL('../src/', import.meta.url);
const read = (f) => fs.readFileSync(new URL(f, SRC), 'utf8');
const fails = [], out = {};
const check = (n, ok, info) => { out[n] = ok ? 'ok' : 'FAIL ' + JSON.stringify(info); if (!ok) fails.push(n); };
const BAD = /undefined|null|NaN|Infinity/;
const load = async (f) => { try { return await import(new URL(f, SRC)); } catch (e) { console.log('import', f, e.message); return {}; } };
const U = await load('entities/units.js'), H = await load('ui/hud.js'), M = await load('game/match.js'), MO = await load('game/modes.js');
const OB = await load('game/objectives.js'), R = await load('net/rules.js'), UT = await load('core/util.js'), ST = await load('core/state.js'), CF = await load('core/config.js');
const G = ST.G;
const fn = (o, k) => (o && typeof o[k] === 'function' ? o[k] : null);
const tryRun = (f) => { try { return { v: f() }; } catch (e) { return { err: e.message }; } };

// ---- KF-1: makeUnit
{
  const a = U.makeUnit({ name: undefined, team: 1 }), b = U.makeUnit({ name: '' }), c = U.makeUnit({ name: null }), d = U.makeUnit({ name: 'RAVEN' });
  check('KF-1 makeUnit: name: undefined still gets a real name', typeof a.name === 'string' && a.name.trim() && !BAD.test(a.name), a.name);
  check('KF-1 makeUnit: a blank or null name gets a real name', [b.name, c.name].every((n) => typeof n === 'string' && n.trim() && !BAD.test(n)), [b.name, c.name]);
  check('KF-1 makeUnit: a real name is kept', d.name === 'RAVEN', d.name);
  const setName = fn(U, 'setName'), p = U.makeUnit({ name: 'GHOST' });
  if (setName) { setName(p, undefined); setName(p, ''); }
  check('KF-1 a roster entry without a name keeps the old one', !!setName && p.name === 'GHOST', p.name);
  if (setName) setName(p, 'GHOST2');
  check('KF-1 a roster rename still works', !!setName && p.name === 'GHOST2', p.name);
  check('KF-1 the joiner roster renames through setName', /setName\(p, o\.n\)/.test(read('net/net.js')) && !/p\.name = o\.n/.test(read('net/net.js')), 'net.js syncRoster');
}
// ---- KF-2: kill feed and death screen
G.match = { mode: 'ffa', teams: false, teamScores: [0, 0], scoreLimit: 20, hook: null, stats: { shots: 0, hits: 0, headHits: 0, damage: 0 } };
G.player = U.makeUnit({ name: 'YOU', isPlayer: true, team: 0 }); G.units = [G.player]; G.realTime = 0; G.now = 0;
{
  const killer = { name: 'RAVEN', team: 3 }, victim = { name: undefined, team: 4 };
  const r = tryRun(() => H.killfeed(killer, victim, 'usp', true, false)), line = dom.killfeed && dom.killfeed.children[0] ? dom.killfeed.children[0].innerHTML : '';
  check('KF-2 "RAVEN USP .45 HS undefined": the victim shows a real name', !r.err && /RAVEN/.test(line) && /HS/.test(line) && !BAD.test(line), r.err || line);
  const r2 = tryRun(() => H.killfeed({ name: null, team: 5 }, { name: 'GHOST', team: 6 }, 'm4', false, false)), l2 = dom.killfeed.children[0].innerHTML;
  check('KF-2 a killer with no name shows a real name', !r2.err && /GHOST/.test(l2) && !BAD.test(l2), r2.err || l2);
  const r3 = tryRun(() => H.killfeed({ name: undefined, team: 5 }, { name: undefined, team: 5 }, 'fall', false, true)), l3 = dom.killfeed.children[0].innerHTML;
  check('KF-2 a suicide / fall line never shows undefined', !r3.err && /self/.test(l3) && !BAD.test(l3), r3.err || l3);
  const r4 = tryRun(() => H.showDeath({ name: undefined, team: 1, alive: true, health: NaN }, { weapon: 'usp', headshot: true }, 3));
  const dt = (dom.deathTitle && dom.deathTitle.innerHTML) + ' | ' + (dom.deathSub && dom.deathSub.textContent);
  check('KF-2 the death screen ("Eliminated by ...") never shows undefined or NaN', !r4.err && /Eliminated by/.test(dt) && !BAD.test(dt), r4.err || dt);
}
// ---- KF-3: bot names
{
  const botNames = fn(M, 'botNames'), list = botNames ? botNames(40) : [];
  check('KF-3 40 bots all get real, different callsigns', list.length === 40 && list.every((n) => typeof n === 'string' && n.trim() && !BAD.test(n)) && new Set(list).size === 40, list);
  check('KF-3 the first 14 are the plain callsigns', list.slice(0, CF.BOT_NAMES.length).every((n) => CF.BOT_NAMES.includes(n)), list.slice(0, 14));
  check('KF-3 startMatch names bots from botNames (not the bare 14-name list)', /const names = botNames\(\d+\)/.test(read('game/match.js')), 'match.js startMatch');
}
// ---- KF-4: joiner kill messages
{
  const killParties = fn(R, 'killParties'), units = { 7: { id: 7, name: 'VIPER', team: 1 } }, find = (id) => units[id] || null;
  const gone = killParties ? killParties({ k: 9, v: 7, kn: 'BOB', vn: 'VIPER', w: 'frag' }, find) : {};
  check('KF-4 a killer who just left shows by name, not as a suicide', !!killParties && gone.suicide === false && gone.killer && gone.killer.name === 'BOB' && gone.k === null && gone.victim === units[7], gone);
  const early = killParties ? killParties({ k: 7, v: 12, kn: 'VIPER', vn: 'HAWK', w: 'm4' }, find) : {};
  check('KF-4 a victim not in the roster yet still gets a line with its name', !!killParties && early.victim && early.victim.name === 'HAWK' && early.v === null, early);
  const self = killParties ? killParties({ k: 0, v: 7, vn: 'VIPER', w: 'fall' }, find) : {};
  check('KF-4 a real suicide / fall is still a suicide', !!killParties && self.suicide === true && self.victim === units[7], self);
  const net = read('net/net.js');
  check('KF-4 the host\'s kill message carries both names', /t: 'kill', k: [^\n]*kn: [^\n]*vn: /.test(net), 'net.js onKill');
  check('KF-4 the joiner builds the feed line from killParties', /killParties\(m, unitById\)/.test(net), 'net.js onKillEv');
}
// ---- SW-1: Dom / KotH limit text
{
  G.match = { ...G.match, mode: 'dom', teams: true, scoreLimit: Infinity, teamScores: [3, 4] };
  const d = tryRun(() => OB.dom.score()), k = tryRun(() => OB.koth.score());
  check('SW-1 Domination with no limit says "No limit"', !d.err && /No limit/.test(d.v.sub) && !BAD.test(d.v.sub), d.err || d.v.sub);
  check('SW-1 King of the Hill with no limit says "No limit"', !k.err && /No limit/.test(k.v.sub) && !BAD.test(k.v.sub), k.err || k.v.sub);
  G.match.scoreLimit = 150; const d2 = tryRun(() => OB.dom.score());
  check('SW-1 a real limit still reads "First to 150"', !d2.err && /First to 150/.test(d2.v.sub), d2.err || d2.v.sub);
}
// ---- SW-2: Gun Game
{
  const gg = MO.HOOKS && MO.HOOKS.gungame; G.match = { ...G.match, mode: 'gungame', teams: false, ggWinner: null };
  G.player.gg = 2; const proxy = U.makeUnit({ name: 'RAVEN', team: 3 }); G.units = [G.player, proxy]; // proxy: no gg yet
  const s = tryRun(() => gg.score());
  check('SW-2 Gun Game HUD: a leader whose tier hasn\'t arrived shows tier 1, not NaN', !s.err && s.v.b === '1' && s.v.a === '3' && !BAD.test(JSON.stringify(s.v)), s.err || s.v);
  G.units = []; const e = tryRun(() => gg.result());
  check('SW-2 Gun Game end screen with an empty board does not crash', !e.err && e.v && !BAD.test(JSON.stringify(e.v)), e.err || e.v);
  G.units = [G.player, proxy]; G.player.gg = 0; proxy.kills = 3; const e2 = tryRun(() => gg.result());
  check('SW-2 Gun Game end text never shows NaN', !e2.err && !BAD.test(e2.v.detail), e2.err || e2.v);
}
// ---- SW-3: Survival break line on a joiner
{
  const waveBreakText = fn(H, 'waveBreakText');
  const t = waveBreakText ? waveBreakText({ nextWaveAt: 0, lives: 3 }, 312) : '';
  check('SW-3 a missing next-wave time never reads a negative or NaN countdown', !!waveBreakText && !/-\d|NaN/.test(t) && /Lives 3/.test(t), t);
  const t2 = waveBreakText ? waveBreakText({ nextWaveAt: 320.2, lives: 2 }, 312) : '';
  check('SW-3 a real countdown still shows', /Next wave in 9/.test(t2), t2);
  const net = read('net/net.js');
  check('SW-3 the host sends the next wave time and the joiner applies it', /nwa: r2\(m\.nextWaveAt/.test(net) && /m\.nextWaveAt = f\.nwa/.test(net), 'net.js matchFields / applyMatch');
}
// ---- SW-4: time and ping text
{
  check('SW-4 fmtTime(undefined) and fmtTime(NaN) read 00:00', UT.fmtTime(undefined) === '00:00' && UT.fmtTime(NaN) === '00:00' && UT.fmtTime(75) === '01:15', [UT.fmtTime(undefined), UT.fmtTime(NaN)]);
  G.match = { ...G.match, mode: 'ffa', teams: false, timed: true, time: 100 }; G.world = { def: { name: 'STEEL YARD' } };
  G.mp = { live: true }; const p = U.makeUnit({ name: 'BOB', team: 4, remote: true, human: true }); p.ping = NaN; G.units = [G.player, p]; G.player.gg = 0;
  const b = tryRun(() => H.toggleBoard(true)), html = dom.board ? dom.board.innerHTML : '';
  check('SW-4 scoreboard: a bad ping reads "–", not "NaN ms"', !b.err && /BOB/.test(html) && !BAD.test(html) && +dom.board.style['--rows'] >= 1, b.err || html.slice(-300));
  G.mp = null; H.toggleBoard(false);
}
// ---- SW-5: source checks (these live in modules that need PeerJS or a page to run)
{
  const net = read('net/net.js'), main = read('main.js'), match = read('game/match.js');
  check('SW-5 host and joiner ignore a ping reply whose time is not a number', (net.match(/case 'po': if \(!Number\.isFinite\(m\.c\)\) return;/g) || []).length === 2, 'net.js po');
  check('SW-5 FFA end screen with nobody left does not crash', /const top = ranks\[0\] \|\| P/.test(match), 'match.js endMatch');
  check('SW-5 the start-up error line never reads "(undefined)"', /\(err && err\.message\) \|\| String\(err\)/.test(main), 'main.js');
}

console.log(JSON.stringify(out, null, 1));
console.log(fails.length ? 'FAIL ' + fails.join(', ') : 'ALL OK names');
process.exit(fails.length ? 1 : 0);
