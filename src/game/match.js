import { initNavWorker } from '../world/navworker.js';
import { objectivePoints } from './objectives.js';
import { dropWeapon, drops } from '../entities/worldprops.js';
import { G } from '../core/state.js';
import { MAX_UNITS, POWER, WEAPONS, loadoutGuns, SLOT_MODES, ALL_GUNS } from '../core/config.js';
import { rankFor } from './progression.js';
import { LIMITS, MODES, BOT_NAMES, UNIFORMS, ACCENTS, TEAMS, DIFFICULTY, botSkill, skillBand, skillFor, botRulesDefault } from '../core/config.js';
import { rand, pick, shuffle, chance } from '../core/util.js';
import { clearInput, exitLock } from '../core/input.js';
import { loadMap } from '../world/maps/index.js';
import { buildNav, aheadNav } from '../world/nav.js';
import { blocked, supportHeight, losClear } from '../world/physics.js';
import { createPlayer, spawnPlayer, onPlayerDeath, refillAmmo } from '../entities/player.js';
import { createBot, disposeBot, resetBotForSpawn } from '../entities/ai.js';
import { trimLooks } from '../entities/soldier.js';
import { clearGrenades } from '../entities/grenades.js';
import { clearRockets } from '../entities/projectiles.js';
import { clearBullets } from '../entities/ballistics.js';
import { resetWorldProps, clearDrops } from '../entities/worldprops.js';
import { resetPickups } from '../entities/pickups.js';
import { resetStreaks, clearPlaced } from '../entities/streaks.js';
import { clearFx } from '../engine/fx.js';
import { play, startAmbience, stopAmbience } from '../engine/audio.js';
import { resetMatchXp, award, finishMatch } from './progression.js';
import * as hud from '../ui/hud.js';
import { showEnd } from '../ui/menus.js';
import { onDeathCam, resetKillcam, startFinale } from './killcam.js';
import { resetGear, claymores, removeClaymore } from '../entities/gear.js';
import { resetVehicles, exitVehicle } from '../entities/vehicles.js';
function resetVehiclesHard() { const keep = G.profile.lobby.vehicles; G.profile.lobby.vehicles = false; resetVehicles(); G.profile.lobby.vehicles = keep; }
import { HOOKS } from './modes.js';

let deployBeep = 0;

function pickWeapon() {
  if (G.match.rules && G.match.rules.knife) return 'knife';
  const r = Math.random() * (G.match.bots.snipers ? 1 : 0.9); // no bolt-action snipers when the rule is off
  return r < 0.28 ? 'm4' : r < 0.46 ? 'ak47' : r < 0.62 ? 'mp5' : r < 0.71 ? 'm870' : r < 0.77 ? 'spas12' : r < 0.84 ? 'm249' : r < 0.9 ? 'mk14' : r < 0.96 ? 'l96' : 'barrett';
}

// The bots' walking grid for the map that is loaded. The loadout screen before a match has it made ahead (menus.js), so
// Deploy itself is quick; keep() says whether that screen is still open.
export const prepareNav = (keep) => aheadNav(keep, () => initNavWorker(G.world.nav));

export function startMatch(cfg) {
  const mode = MODES[cfg.mode];
  loadMap(cfg.map);
  resetKillcam();
  if (!G.world.nav) { buildNav(); initNavWorker(G.world.nav); }
  cleanupMatch();
  const skill = cfg.skill >= 1 ? +cfg.skill : skillFor(cfg.difficulty);
  G.match = {
    streakKills: cfg.streakKills || null, mode: cfg.mode, map: cfg.map, difficulty: skillBand(Math.round(skill)), skill, ai: botSkill(skill), bots: { ...botRulesDefault(), ...(cfg.bots || {}) }, count: cfg.count, def: mode,
    time: mode.time || 0, timed: !!mode.time, pickupsOn: cfg.pickups !== false, elapsed: 0, scoreLimit: cfg.mode === 'tdm' ? Math.max(3, cfg.count || 0) * 10 : mode.scoreLimit || 0, hook: HOOKS[cfg.mode] || null,
    teamScores: [0, 0], stats: { shots: 0, hits: 0, headHits: 0, damage: 0 }, killsTotal: 0,
    wave: 0, waveState: 'none', toSpawn: 0, nextSpawnAt: 0, nextWaveAt: 0, lives: mode.lives || 0, points: 0, ended: false,
    warmup: !!cfg.warmup,
    zdiff: ['easy', 'normal', 'hard', 'nightmare'].includes(cfg.zdiff) ? cfg.zdiff : 'normal',
    rules: cfg.mode === 'sandbox' ? { ...G.profile.lobby.sandbox } : null, loadout: null,
  };
  const m = G.match, lim = (cfg.limits && cfg.limits[cfg.mode]) || {}, LM = LIMITS[cfg.mode] || {};
  if (LM.time && lim.time != null && LM.time.includes(+lim.time)) { m.time = +lim.time * 60; m.timed = +lim.time > 0; }
  if (LM.score && lim.score != null && LM.score.includes(+lim.score) && +lim.score >= 0) m.scoreLimit = +lim.score || Infinity; // 0 = no limit
  m.sides = cfg.mode === 'tdm' || !!mode.teamSize; // two sides against each other: blue is yours, red the other (hud.sideOf)
  m.teams = m.sides || !!(m.rules && m.rules.teams);
  const waves = cfg.mode === 'survival' || (m.hook && m.hook.waves);
  m.slots = effectiveSlots(cfg.mode);
  if (m.rules) m.loadout = { guns: loadoutGuns(G.profile.loadout, m.slots) };
  G.gravMul = m.rules && m.rules.lowGrav ? 0.4 : 1;
  resetMatchXp();
  G.now = 0; G.noise.length = 0;
  const mpc = !!(G.mp && G.mp.live && G.mp.client), rt = G.mp && G.mp.live && G.mp.host ? G.mp.remoteTeams(cfg.mode) : [];
  const ht = m.teams && cfg.hostTeam === 1 ? 1 : 0; // DR-C4: after a host change the new host may be on team 1
  const P = createPlayer(mpc ? G.mp.team : ht);
  G.units = [P]; G.bots = [];
  const names = botNames(40); // more than any room holds (20 units), so names[i] is always a name
  if (mpc) { /* the host runs every bot */ } else if (!m.teams && !waves) {
    const nb = Math.min(cfg.count, Math.max(0, MAX_UNITS - 1 - rt.length)); // big rooms: bots make way for people
    for (let i = 0; i < nb; i++) addBot({ name: names[i], team: i + 1, weapon: pickWeapon(), uniform: UNIFORMS[i % UNIFORMS.length], accent: ACCENTS[i % ACCENTS.length] });
  } else if (m.teams) {
    const squads = m.sides;
    const me = G.mp && G.mp.live && G.mp.host && cfg.hostWatch ? -1 : ht; // the side your own soldier fills a place on
    let allies = squads ? cfg.count - (me === 0 ? 1 : 0) : Math.floor(cfg.count / 2), foes = squads ? cfg.count - (me === 1 ? 1 : 0) : cfg.count - allies; // a watching host leaves a gap for a bot
    allies = Math.max(0, allies - rt.filter((t) => t === 0).length); foes = Math.max(0, foes - rt.filter((t) => t === 1).length);
    for (let i = 0; i < allies; i++) addBot({ name: names[i], team: 0, weapon: pickWeapon(), uniform: pick([0x5f6a52, 0x857b5f, 0x6d6255]), accent: TEAMS[0].hex, helmet: 0x4a5340 });
    for (let i = 0; i < foes; i++) addBot({ name: names[allies + i], team: 1, weapon: pickWeapon(), uniform: pick([0x3a3f44, 0x46423c, 0x2f3438]), accent: TEAMS[1].hex, helmet: 0x26292b });
  }
  // round-based modes: everyone back to a spawn, full health (alive or not)
  m.powerOn = cfg.power !== false && ['ffa', 'tdm', 'ctf', 'dom', 'koth', 'snd'].includes(cfg.mode) && !(G.mp && G.mp.live && G.mp.client);
  m.powerSpots = []; m.powerI = 0;
  if (m.powerOn) for (const p of objectivePoints(2)) m.powerSpots.push({ x: p.x, y: p.y, z: p.z, next: 25, drop: null });
  m.powerTaken = (d) => { const s = m.powerSpots.find((q) => q.drop === d); if (s) { s.drop = null; s.next = G.now + 45; } };
  // DR-A11: what was set down or thrown in one round doesn't stand in the next (sides swap: your old sentry stood in the
  // enemy spawn). Removing them tells joiners; their own smoke, grenades and shells they clear themselves (snd.netApply).
  m.clearRound = (own) => { if (!own) while (claymores.length) removeClaymore(claymores[0], false); clearPlaced(own); clearGrenades(); };
  m.resetRound = () => {
    m.clearRound(); if (G.mp && G.mp.live && G.mp.host) makeWay(); // before everyone gets a spawn
    for (const u of G.units) {
      const streak = u.alive ? u.streak : 0; // a new round isn't a new life: whoever survived keeps their kill count (DR-A11)
      if (u.isPlayer) { if (G.state === 'dead') u.respawnAt = G.now; else { const s = pickSpawn(u); spawnPlayer(s.x, s.y, s.z, s.yaw); hookSpawn(u); } }
      else if (u.remote) G.mp.spawnRemote(u, pickSpawn(u));
      else if (u.brain) { const s = pickSpawn(u); resetBotForSpawn(u, s.x, s.y, s.z, s.yaw); hookSpawn(u); }
      u.streak = streak;
    }
  };
  if (m.hook && m.hook.setup) m.hook.setup(m, cfg);
  if (m.warmup) setTimeout(() => { if (G.match === m && !m.ended) hud.banner('Warm-up', 'Free for all · no score, no XP · the host starts the real match', 'wave'); }, 2500);
  const remotes = rt.length ? G.mp.makeRemoteUnits(cfg.mode) : [];
  if (m.hook && m.hook.start) m.hook.start(m, cfg);
  resetPickups(); resetStreaks(); resetGear(); clearGrenades(); clearRockets(); clearFx(); resetWorldProps();
  const s = pickSpawn(P); spawnPlayer(s.x, s.y, s.z, s.yaw); hookSpawn(P);
  for (const u of remotes) G.mp.spawnRemote(u, pickSpawn(u), false);
  for (const b of G.bots) { const sp = pickSpawn(b); resetBotForSpawn(b, sp.x, sp.y, sp.z, sp.yaw); hookSpawn(b); }
  G.camera.fov = G.profile.settings.fov; G.camera.updateProjectionMatrix();
  G.state = 'deploy'; G.deployUntil = 3; deployBeep = 0;
  hud.startMatch();
  startAmbience(G.world.def.ambience);
  resetVehicles();
}

// Overkill needs Sergeant outside Sandbox; anything else falls back to Classic
export function effectiveSlots(mode) {
  const want = G.profile.settings.slots;
  if (!SLOT_MODES[want]) return 'classic';
  if (want === 'overkill' && mode !== 'sandbox' && rankFor(G.profile.xp) < SLOT_MODES.overkill.rank) return 'classic';
  return want;
}

// a bot's guns follow the same slot rule as the player
function botGuns(primary) {
  const m = G.match;
  if (primary === 'knife' || primary === 'rpg') return [primary];
  if (m.slots === 'classic') return [primary, chance(0.3) ? 'deagle' : 'usp'];
  const pool = shuffle(ALL_GUNS.filter((g) => g !== primary));
  return [primary, ...pool.slice(0, SLOT_MODES[m.slots].guns - 1)];
}

// Bot callsigns, shuffled, never running out (Brian 2026-12-15, kill feed "RAVEN USP .45 HS undefined"): past the 14
// names in BOT_NAMES the list used to give undefined. Extra bots get the names again with a number (VIPER 2, ...).
export function botNames(n) {
  const base = shuffle(BOT_NAMES.slice()), out = [];
  for (let i = 0; i < n; i++) out.push(base[i % base.length] + (i >= base.length ? ' ' + (Math.floor(i / base.length) + 1) : ''));
  return out;
}
function addBot(o) {
  if (!o.guns) o.guns = botGuns(o.weapon);
  const b = createBot(o);
  G.bots.push(b); G.units.push(b);
  return b;
}

// modes with lives: a redeploy costs one (it was a free full heal in Zombies)
export const redeployCosts = () => { const m = G.match; return !!m && (m.mode === 'survival' || !!(m.hook && m.hook.waves)); };
function hookSpawn(u) { const h = G.match && G.match.hook; if (h && h.onSpawn) h.onSpawn(u); }
// helpers modes use to add and remove wave enemies
G.spawnBot = (o) => { const b = addBot(o); const sp = pickSpawn(b); resetBotForSpawn(b, sp.x, sp.y, sp.z, sp.yaw); b.protectUntil = 0; return b; };
G.removeBot = (b) => { disposeBot(b); G.bots.splice(G.bots.indexOf(b), 1); G.units.splice(G.units.indexOf(b), 1); };

// Choice 20B: somebody joined a running match (host only): a bot makes way, so the sides keep the size picked in the
// lobby (they used to be added on top), and no mode goes past MAX_UNITS. One that is down goes first, then the one with
// the fewest kills. deadOnly: one life a round (Search & Destroy): nobody who is alive vanishes, the rest go before the
// next round. Wave enemies and the range's dummies never go.
export function makeWay(deadOnly) {
  const m = G.match; if (!m || m.mode === 'survival' || m.mode === 'range' || (m.hook && m.hook.waves)) return;
  const size = (t) => G.units.reduce((n, u) => n + (u.team === t ? 1 : 0), 0), sides = m.sides;
  const go = (fits) => {
    const b = G.bots.filter((u) => fits(u) && !(deadOnly && u.alive)).sort((p, q) => p.alive - q.alive || !!p.vehicle - !!q.vehicle || p.kills - q.kills)[0]; if (!b) return false;
    b.alive = false; exitVehicle(b); if (m.hook && m.hook.onRedeploy) m.hook.onRedeploy(b); // a flag they carry stays there
    G.removeBot(b); return true;
  };
  if (sides) for (const t of [0, 1]) while (size(t) > m.count && go((u) => u.team === t));
  while (G.units.length > MAX_UNITS && go((u) => sides || m.mode !== 'infection' || size(u.team) > 1));
}

export function cleanupMatch() {
  if (G.mp) G.mp.cleanup();
  resetKillcam();
  resetVehiclesHard();
  for (const h of Object.values(HOOKS)) if (h.cleanup) h.cleanup();
  for (const b of G.bots) disposeBot(b);
  G.bots = []; G.units = G.player ? [] : [];
  trimLooks(); // DR-F6: keep only the latest soldier looks between matches
  clearGrenades(); clearRockets(); clearBullets(); clearDrops();
  resetStreaks(); resetGear(); // DR-A20: sentries, choppers, mines and smoke hung frozen behind the menu, on any map you picked next
}

// Choose the safest spawn: far from enemies, out of their sight, near friends in team modes.
export function pickSpawn(u, opts = {}) {
  { const H = G.match && G.match.hook; const f = H && H.spawnFor && H.spawnFor(u); if (f) return f; }
  const sp = G.world.spawns, m = G.match;
  let list = sp.ffa;
  const tl = sp.teams[u.team]; // none for a spectator (team -1): free-for-all spots (a team mode used to crash its deploy)
  if (m.teams && !(m.hook && m.hook.ffaSpawns) && tl) list = G.now < 20 ? tl : tl.concat(sp.ffa);
  if ((m.mode === 'survival' || (m.hook && m.hook.waves)) && !u.isPlayer) list = sp.ffa.concat(sp.teams[0], sp.teams[1]);
  let best = null, bs = -1e9;
  for (const [x, z, sy] of list) {
    const y = supportHeight(x, z, 0.2, (sy || 0) + 0.5);
    if (blocked(x, z, 0.4, y, 1.8)) continue;
    let minD = 60, seen = 0, friends = 0, occ = 0;
    for (const o of G.units) {
      if (!o.alive || o === u) continue;
      const d = Math.hypot(o.x - x, o.z - z);
      if (d < 1.3) occ++; // someone already stands here (never spawn inside another soldier)
      if (o.team === u.team) { if (d < 16) friends++; continue; }
      minD = Math.min(minD, d);
      if (d < 50 && losClear(o.x, o.y + 1.6, o.z, x, y + 1.2, z)) seen++;
    }
    let s = Math.min(minD, 45) + rand(0, 7) - seen * 30 + Math.min(friends, 2) * 4;
    if ((m.mode === 'survival' || (m.hook && m.hook.waves)) && u.brain) { for (const p of G.units) if ((p.isPlayer || p.remote) && p.alive && Math.hypot(p.x - x, p.z - z) < 22) s -= 80; } // wave enemies never spawn on a human
    if (minD < 6) s -= 60;
    s -= occ * 200;
    if (s > bs) { bs = s; best = { x, y, z }; }
  }
  if (!best) best = { x: list[0][0], y: list[0][2] || 0, z: list[0][1] };
  // more people than spawn points: step out of the crowd to a free, walkable spot next to it
  const taken = (x, z) => G.units.some((o) => o !== u && o.alive && Math.hypot(o.x - x, o.z - z) < 1.3);
  if (taken(best.x, best.z)) {
    outer: for (const r of [1.4, 2.2, 3.0, 4.0]) for (let k = 0; k < 10; k++) {
      const a = k / 10 * Math.PI * 2 + r, x = best.x + Math.cos(a) * r, z = best.z + Math.sin(a) * r, y = supportHeight(x, z, 0.2, best.y + 0.6);
      if (Math.abs(y - best.y) < 0.6 && !blocked(x, z, 0.4, y, 1.8) && !taken(x, z)) { best = { x, y, z }; break outer; }
    }
  }
  best.yaw = Math.atan2(best.x, best.z);
  return best;
}

// A delayed end, on the match clock (updateMatch checks it). DR-A9: it was a wall-clock timer, so pausing after your last
// death ended the match behind the Pause menu, and at 60 fps you came back to life for one frame first. It lives on the
// match, so it can't end the next one either (Esc -> Restart within the delay).
function endLater(m, reason, ms) { const at = G.now + ms / 1000; if (!m.endAt || at < m.endAt) { m.endAt = at; m.endWhy = reason; } }
export function onKill(credited, victim, info) {
  const m = G.match; if (!m || m.ended) return;
  m.killsTotal++;
  if (credited) m.finalEvent = { killer: credited, victim, at: G.now, weapon: info.weapon, headshot: !!info.headshot };
  if (credited && m.teams && !m.hook) m.teamScores[credited.team]++;
  const hookEnd = m.hook && m.hook.onKill ? m.hook.onKill(credited, victim, info) : null;
  if (victim.isPlayer) {
    onPlayerDeath();
    G.state = 'dead';
    if (m.mode === 'survival' || (m.hook && m.hook.waves)) {
      m.lives--;
      if (m.lives <= 0) { endLater(m, 'time', 1600); hud.showDeath(credited, info, -1); victim.respawnAt = G.now + 1.6; onDeathCam(victim, credited, info); return; }
    }
    victim.respawnAt = G.now + (m.mode === 'survival' ? 5 : 3);
    hud.showDeath(credited, info, victim.respawnAt);
    onDeathCam(victim, credited, info);
  } else if (victim.remote) { // another human player (multiplayer host)
    if (m.mode === 'survival' || (m.hook && m.hook.waves)) {
      m.lives--;
      if (m.lives <= 0) { endLater(m, 'time', 1600); victim.respawnAt = -1; }
      else victim.respawnAt = G.now + (m.mode === 'survival' ? 5 : 3);
    } else victim.respawnAt = G.now + 3;
  } else {
    victim.respawnAt = G.now + 3; // same delay as the player
    if (m.mode === 'survival') m.alive = Math.max(0, (m.alive || 0) - 1);
  }
  if (m.hook && m.hook.holdRespawn && m.hook.holdRespawn(victim)) { victim.respawnAt = 1e9; if (victim.isPlayer) hud.waitRound(); } // one life per round
  if (hookEnd === 'end') { endLater(m, 'limit', 300); hud.scoreChanged(); return; }
  if (m.mode === 'ffa' && credited && credited.kills >= m.scoreLimit) endMatch('limit');
  if (m.mode === 'tdm' && (m.teamScores[0] >= m.scoreLimit || m.teamScores[1] >= m.scoreLimit)) endMatch('limit');
  hud.scoreChanged();
}

// ---------- survival waves ----------
const WAVE_TYPES = (n) => {
  const r = Math.random();
  if (n >= 4 && r < 0.14) return 'heavy';
  if (n >= 3 && r < 0.26) return 'marksman';
  if (n >= 2 && r < 0.5) return 'rusher';
  return 'soldier';
};
function startWave(n) {
  const m = G.match;
  m.wave = n; m.waveState = 'fighting';
  m.toSpawn = Math.min(30, 4 + n * 2); m.waveTotal = m.toSpawn; m.nextSpawnAt = G.now + 0.5;
  hud.banner(`Wave ${n}`, n === 1 ? 'Hostiles inbound. Hold the line.' : `${m.waveTotal} hostiles inbound`, 'wave');
  play('wave', null, { important: true });
  hud.scoreChanged();
}
function spawnSurvivor() {
  const m = G.match, type = WAVE_TYPES(m.wave);
  const weapon = type === 'rusher' ? 'mp5' : type === 'heavy' ? 'm870' : type === 'marksman' ? (chance(0.5) || !m.bots.snipers ? 'mk14' : 'l96') : chance(0.3) ? 'mp5' : 'm4';
  const b = addBot({
    name: type === 'heavy' ? 'HEAVY' : type === 'marksman' ? 'MARKSMAN' : type === 'rusher' ? 'RUSHER' : 'HOSTILE', team: 1, weapon, type,
    uniform: type === 'heavy' ? 0x2c2f31 : type === 'marksman' ? 0x4d5a3a : pick([0x3a3f44, 0x46423c, 0x5a4f43]), accent: type === 'heavy' ? 0x1f2224 : 0x8a3a30,
    helmet: type === 'heavy' ? 0x1b1d1e : 0x30302c,
  });
  const sp = pickSpawn(b); resetBotForSpawn(b, sp.x, sp.y, sp.z, sp.yaw);
  b.protectUntil = 0;
  b.brain.target = G.player; b.brain.lastKnown = { x: G.player.x, y: G.player.y, z: G.player.z }; b.brain.lastSeen = G.now - 3;
  m.toSpawn--; m.alive = (m.alive || 0) + 1;
}

function updateSurvival() {
  const m = G.match;
  if (m.waveState === 'none') { startWave(1); return; }
  // remove corpses after their fall animation
  let alive = 0; // counted here: no new array every frame (PF-4)
  for (let i = G.bots.length - 1; i >= 0; i--) {
    const b = G.bots[i];
    if (b.alive) alive++;
    else if (G.now > b.respawnAt + 0.8) { disposeBot(b); G.bots.splice(i, 1); G.units.splice(G.units.indexOf(b), 1); }
  }
  if (m.waveState === 'fighting') {
    const cap = Math.min(4 + Math.floor(m.wave / 2), 9);
    if (m.toSpawn > 0 && alive < cap && G.now >= m.nextSpawnAt) { spawnSurvivor(); m.nextSpawnAt = G.now + rand(0.8, 1.6); }
    if (m.toSpawn <= 0 && alive === 0) {
      m.waveState = 'intermission'; m.nextWaveAt = G.now + 10;
      award('wave', `Wave ${m.wave} cleared`, 150 * m.wave);
      if (m.wave % 5 === 0) { m.lives++; hud.notice('Reinforcements: +1 life'); }
      const p = G.player;
      if (p.alive) { p.health = p.maxHealth; refillAmmo(); p.grenades = Math.max(p.grenades, 2); hud.setAmmo(p); }
      for (const u of G.units) if (u.remote && u.alive) { u.health = u.maxHealth; G.mp.toRemote(u, { t: 'resupply', g: 2 }); }
      hud.banner(`Wave ${m.wave} cleared`, 'Resupplied. Next wave in 10 seconds.', 'streak');
      play('streak', null, { important: true });
    }
  } else if (m.waveState === 'intermission' && G.now >= m.nextWaveAt) startWave(m.wave + 1);
  m.remaining = m.toSpawn + alive;
}

export const tellPower = (id) => { hud.notice(`Power weapon up: ${WEAPONS[id].name}`); play('radio', null, { important: true }); };
export function updateMatch(dt) {
  const m = G.match; if (!m) return;
  if (G.state === 'deploy') {
    G.deployUntil -= dt;
    const n = Math.ceil(G.deployUntil);
    if (n !== deployBeep && n > 0) { deployBeep = n; play('beep', null, { important: true }); hud.center(String(n)); }
    if (G.deployUntil <= 0) { G.state = 'playing'; play('go', null, { important: true }); hud.center(m.mode === 'survival' ? 'Survive' : 'Go', 0.8); }
    return;
  }
  m.elapsed += dt; // DR-D11: before the joiners' way out: their Time played counts too
  // the host runs the rules (also while a joiner reconnects after a drop, MP-1: it must not end rounds on its own)
  if (G.mp && G.mp.client && (G.mp.live || G.mp.reconnecting)) { if (m.hook && m.hook.clientUpdate) m.hook.clientUpdate(dt); return; }
  if (m.endAt && G.now >= m.endAt) { endMatch(m.endWhy); return; } // before anyone respawns
  if (m.timed) {
    m.time -= dt;
    if (m.time <= 0) { m.time = 0; endMatch('time'); return; }
  } else if (m.mode === 'survival') updateSurvival();
  if (m.hook && m.hook.update && m.hook.update(dt) === 'end') { endMatch('limit'); return; }
  for (const s of m.powerSpots || []) if (!s.drop && G.now >= s.next) {
    const id = POWER[m.powerI++ % POWER.length]; dropWeapon(id, s.x, s.y + 0.02, s.z, null, true); s.drop = drops[drops.length - 1];
    tellPower(id);
  }
  if (m.mode !== 'survival' && !(m.hook && m.hook.waves)) {
    for (const b of G.bots) {
      if (!b.alive && b.respawnAt && G.now >= b.respawnAt) { const s = pickSpawn(b); resetBotForSpawn(b, s.x, s.y, s.z, s.yaw); hookSpawn(b); }
    }
  }
  const P = G.player;
  if (G.state === 'dead' && G.now >= P.respawnAt && !m.ended) {
    const s = pickSpawn(P); spawnPlayer(s.x, s.y, s.z, s.yaw); hookSpawn(P);
    G.state = 'playing'; hud.hideDeath(); hud.setStreaks(0, null);
  }
}

export function standings() {
  return [...G.units].filter((u) => G.match.mode !== 'survival' || u.isPlayer || u.human || u.alive)
    .sort((a, b) => b.kills - a.kills || a.deaths - b.deaths);
}

export function endMatch(reason) {
  const m = G.match; if (!m || m.ended) return;
  m.ended = true;
  if (G.mp && G.mp.host) G.mp.hostEnded(reason);
  clearInput();
  // the play that ended it, replayed for everyone first (any key skips); then the end screen
  // replay the play that decided it, but only if it just happened (a timer win replays nothing: it used to show old
  // footage that looked like the match had restarted)
  const fe = m.finalEvent, fresh = fe && G.now - fe.at < 5 && !(reason === 'time' && m.mode === 'infection');
  if (fresh && startFinale(fe)) { G.state = 'finale'; m.endReason = reason; hud.hideDeath(); hud.toggleBoard(false); return; }
  finishEnd(reason);
}
export function finishFinale() { const m = G.match; if (m && G.state === 'finale') finishEnd(m.endReason); }
function finishEnd(reason) {
  const m = G.match;
  G.state = 'ended';
  const P = G.player;
  let result, title, detail;
  if (G.spectating) G.units = G.units.filter((u) => u !== P); // DR-C12: a watcher isn't on the final board
  if (m.hook && m.hook.result) ({ result, title, detail } = m.hook.result());
  else if (m.mode === 'ffa') {
    const ranks = [...G.units].sort((a, b) => b.kills - a.kills || a.deaths - b.deaths);
    const top = ranks[0] || P, second = ranks[1]; // a watching host with no one left: no crash on an empty board
    if (top === P && (!second || P.kills > second.kills || P.deaths < second.deaths)) { result = 'victory'; title = 'Victory'; detail = 'Top of the leaderboard. Excellent work, operator.'; }
    else if (top.kills === P.kills && top.deaths === P.deaths) { result = 'draw'; title = 'Draw'; detail = 'Tied for first. Run it back.'; }
    else { result = 'defeat'; title = 'Defeat'; detail = `${top.name} topped the board with ${top.kills} eliminations.`; }
  } else if (m.mode === 'tdm') {
    const [a, b] = m.teamScores, mine = m.teamScores[P.team === 1 ? 1 : 0], theirs = m.teamScores[P.team === 1 ? 0 : 1];
    result = mine > theirs ? 'victory' : mine < theirs ? 'defeat' : 'draw';
    title = result === 'victory' ? 'Victory' : result === 'defeat' ? 'Defeat' : 'Draw';
    detail = `${TEAMS[0].name} ${a}  :  ${b} ${TEAMS[1].name}`;
  } else if (m.mode === 'sandbox') { // only its timer ends it: no winner, nothing counts
    result = 'draw'; title = 'Time\u2019s up'; detail = 'Sandbox match over. Nothing here counts toward XP or Career.';
  } else {
    result = 'survival'; title = 'Overrun';
    detail = `You held out until wave ${m.wave} with ${m.points.toLocaleString()} points.`;
  }
  if (G.spectating || m.warmup) { result = 'draw'; title = m.warmup ? 'Warm-up over' : 'Match over'; if (m.warmup) detail = 'Nothing here counts toward XP or Career.'; } // DR-C12, DR-C26
  const summary = finishMatch(result);
  hud.endMatch();
  stopAmbience();
  if (result !== 'draw') play(result === 'victory' ? 'victory' : 'defeat', null, { important: true }); // a draw has its own tune (showEnd's stinger); the defeat tune played over it
  exitLock();
  showEnd({ result, title, detail, reason, summary, mode: m.mode, standings: standings(), teamScores: m.teamScores, wave: m.wave, points: m.points, difficulty: DIFFICULTY[m.difficulty].label });
}

export function abandonMatch() {
  if (G.match) G.match.ended = true;
  G.state = 'menu';
  cleanupMatch();
  clearInput();
  stopAmbience();
  hud.endMatch();
}
