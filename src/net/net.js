// Multiplayer session (Phase 7). Host-authoritative: the host's game runs the match, bots and rules; clients run
// their own movement and shooting locally (no input lag), claim their hits (shooter-favoured lag compensation), and
// render everyone else from 30 Hz snapshots interpolated 100 ms in the past. Explosives, pickups, doors, barrels,
// drops, deaths and respawns are decided by the host.
import { G } from '../core/state.js';
import { input } from '../core/input.js';
import { WEAPONS, PHYS, UNIFORMS, ACCENTS, TEAMS, SKINS, skinLook, OPERATORS, operatorLook, NET_LIMITS, ALONE_WAIT } from '../core/config.js';
import { makeUnit, isEnemy, noise, damage, nameOf, setName } from '../entities/units.js';
import { swipe, restyleSoldier, makeSoldier, setSoldierGun, startDeath, disposeSoldier, animateSoldier, setFlash } from '../entities/soldier.js';
import { spawnPlayer, giveWeapons, onPlayerDeath, refillAmmo, pickupAmmo, takeWeapon, pickupSlot } from '../entities/player.js';
import { throwGrenade } from '../entities/grenades.js';
import { fireRocket } from '../entities/projectiles.js';
import { damageBarrel, killBarrel, dropWeapon, drops, removeDrop } from '../entities/worldprops.js';
import { pickups } from '../entities/pickups.js';
import { toggleDoor } from '../world/doors.js';
import { tracer, enemyFlash } from '../engine/fx.js';
import { play } from '../engine/audio.js';
import * as hud from '../ui/hud.js';
import { award, awardKill } from '../game/progression.js';
import { pickSpawn, endMatch, makeWay, tellPower } from '../game/match.js';
import { showPing } from '../ui/ping.js';
import { hostRoom, joinRoom, manualInvite, manualReply, routeOf } from './transport.js';
import { succOrder, phoneBotCap, shiftTimers, killParties } from './rules.js';
import * as chat from '../ui/chat.js';
import { vehSnap, vehApplySnap, vehInterp, vehLocal, vehHostApply, vehHostMsg, vehOk, vehRequest } from './netveh.js';
import { vehicles, exitVehicle } from '../entities/vehicles.js';
import { selfDamage, hitOk, spawnOk, shotFrom, newLife, hostGave, seen, tookGun, dropOk, isIdx, own, strs, num, lobbyList, stateOk, hitPaced, heard, quietFor, railOk, spawnMsg, clayOk, rate, vehHitOk } from './guard.js';
import { placeClaymore, netClaymore, claymoreMsgs, noGear } from '../entities/gear.js';
import { onDeathCam, recordNetShot } from '../game/killcam.js';
import { checkStreak, netStreak, netSentryShot, remoteUseStreak, remoteOpenCrate, remoteChopperDamage, grantStreak, refillPlayer, streakMsgs } from '../entities/streaks.js';

// room size: 12 normally, 16 with the host's 'Experimental' option (star topology: the host uploads to everyone)
export function maxPlayers() { const c = S.host ? S.cfg : S.lobbyCfg; return c && c.big ? 16 : 12; }
const humanCount = () => 1 + S.remotes.filter((r) => r.unit).length;
export const MP_MODES = ['survival', 'zombies', 'ffa', 'tdm', 'gungame', 'ctf', 'dom', 'koth', 'snd', 'infection', 'range'];
export const COOP = (mode) => mode === 'survival' || mode === 'zombies' || mode === 'range';
export const BUILD = (typeof window !== 'undefined' && window.__BUILD) || 'dev build';
const VER = 2, SNAP_DT = 1 / 30, INTERP = 0.1; // VER: the wire format (hello refuses another); 2 = health / kills / deaths past 255 in snapshots (MP-15)
const WIDS = Object.keys(WEAPONS);
const r2 = (v) => Math.round(v * 100) / 100, r3 = (v) => Math.round(v * 1000) / 1000;
const clean = (s) => String(s || '').replace(/[^\w \-.]/g, '').trim().slice(0, 14).toUpperCase() || 'PLAYER';

// session; G.mp points at it while a multiplayer lobby or match is open
const S = {
  role: null, host: false, client: false, live: false, name: 'PLAYER', cb: null, ui: null, skin: null, ready: false, pgAcc: 0,
  remotes: [], nextSlot: 1, room: null, invite: null, link: null, cfg: null,
  // client side
  uid: 0, proxies: new Map(), offset: 0, haveClock: false, sendAcc: 0, pingAcc: 0, rtt: 0, seq: 0, mstr: '',
  // host side
  snapAcc: 0, shots: [], rosterKey: '', replay: false, dropKey: 0,
};
export const session = S;
const now = () => performance.now() / 1000;

// ---------------- lobby ----------------
export function init(cb) { S.cb = cb; }
export function setUi(ui) { S.ui = ui; }
function status(msg, kind) { if (S.ui) S.ui.status(msg, kind); }
function players() {
  if (S.host) return [{ name: S.name, slot: 0, ping: 0, host: true, ready: true, dev: myDevice() }].concat(S.remotes.filter((r) => r.hello).map((r) => ({ name: r.name, slot: r.slot, ping: Math.round(r.rtt * 1000), ready: r.ready, route: r.route, spec: r.spec || undefined, dev: r.dev || undefined })));
  return S.lobby || [];
}
function refreshUi() { if (S.ui) S.ui.players(players(), S.host ? S.cfg : S.lobbyCfg); }

const cleanSkin = (k) => { k = k || {}; const pick = (list, id) => (list.find((e) => e[0] === id) || list[0])[0]; return { uniform: pick(SKINS.uniform, k.uniform), pattern: pick(SKINS.pattern, k.pattern), helmet: pick(SKINS.helmet, k.helmet), op: OPERATORS.some((o) => o.id === k.op) ? k.op : 'rex' }; };
export function setSkin(k) { S.skin = cleanSkin(k); if (S.client && S.link) S.link.send({ t: 'skin', k: S.skin }); }
// Phone host mode (Brian, A3 2026-11-19): while in a multiplayer room or match, keep the screen on. A phone that dims and
// locks hides the page, which pauses the game and drops everyone's link. Wake Lock is in Chrome, Edge and Safari 16.4+;
// elsewhere this quietly does nothing. The browser lets go when the tab is hidden, so take it again on return.
let wake = null;
function awake(on) {
  if (!on) { if (wake) { wake.release().catch(() => {}); wake = null; } return; }
  if (wake || !navigator.wakeLock || document.visibilityState !== 'visible') return;
  navigator.wakeLock.request('screen').then((w) => { if (!S.role) { w.release().catch(() => {}); return; } wake = w; w.addEventListener('release', () => { if (wake === w) wake = null; }); }).catch(() => {});
}
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && S.role) awake(true); });
// MP-5: the match runs in requestAnimationFrame, so a hidden host tab freezes it for everyone: tell the joiners why
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (S.host && S.live) bcast({ t: 'hp', on: document.hidden ? 1 : 0 }); });
export function hostOpen(name, cfg, skin, wantCode, note) {
  leave(true);
  Object.assign(S, { role: 'host', host: true, client: false, name: clean(name), cfg, remotes: [], nextSlot: 1, skin: cleanSkin(skin || S.skin), kicked: new Set() }); // kicked: names removed from this room (MP-14)
  chat.reset();
  G.mp = S; awake(true);
  status('Opening room…');
  if ((window.__NET_OPTS || {}).nobroker) { status('Room ready (copy-paste codes only).' + (note ? ' ' + note : ''), 'ok'); refreshUi(); return; }
  S.room = hostRoom(addLink, (st, v) => {
    if (st === 'ready') { S.code = v; status('Room open. Share the code; your friend presses Join and types it.' + (note ? ' ' + note : ''), 'ok'); if (S.ui) S.ui.code(v); }
    else status(v + ' (The copy-paste codes still work.)', 'warn');
  }, wantCode);
  refreshUi();
}
export function hostCfg(cfg) { S.cfg = cfg; if (S.host) { bcast({ t: 'lobby', p: players(), cfg }); refreshUi(); } }
export async function hostInvite() {
  if (!S.host) return null;
  if (S.invite) S.invite.close();
  S.invite = await manualInvite();
  return S.invite.code;
}
export async function hostAccept(reply) {
  const inv = S.invite; if (!inv) throw new Error('Make an invite code first.');
  status('Connecting…');
  const L = await inv.accept(reply); S.invite = null; addLink(L);
}
function addLink(L) {
  if (!S.host || S.remotes.length >= maxPlayers() - 1) { L.send({ t: 'full', why: 'Room is full.' }); setTimeout(() => L.close(), 500); return; }
  const r = { link: L, slot: S.nextSlot++, name: 'PLAYER', rtt: 0, buf: [], unit: null, seq: 0, hello: false, ready: false, skin: cleanSkin(null), route: '', chatT: -9, team: 0, line: {}, calm: {}, at: Date.now() };
  if (L.pc) setTimeout(() => routeOf(L.pc).then((k) => { r.route = k; refreshUi(); bcast({ t: 'lobby', p: players(), cfg: S.cfg }); }), 1500);
  S.remotes.push(r);
  L.onmsg = (m) => hostMsg(r, m);
  L.onclose = () => dropRemote(r, 'left', true);
  r.pingT = setInterval(() => L.send({ t: 'pi', c: now() }), 1000);
}
function dropRemote(r, why, closed) { // closed: the link went without a goodbye
  const i = S.remotes.indexOf(r); if (i < 0) return;
  S.remotes.splice(i, 1); clearInterval(r.pingT);
  if (r.unit && S.live && why !== 'kicked') S.dropped[r.name] = { kills: r.unit.kills, deaths: r.unit.deaths, team: r.unit.team, assists: r.unit.assists, gg: r.unit.gg, round: G.match.hook && G.match.hook.roundNo ? G.match.hook.roundNo() : 0, out: !r.unit.alive && r.unit.respawnAt > 1e8 ? G.match.hook.roundNo() : 0 }; // MP-14: no score kept on a kick
  if (r.unit) removeRemoteUnit(r);
  if (r.hello) { const msg = `${r.name} ${why === 'left' ? 'left the game' : why === 'kicked' ? 'was removed by the host' : 'was disconnected'}`; hud.notice(msg); chat.add('', msg, 'sys'); bcast({ t: 'chat', n: '', m: msg, k: 'sys' }); }
  status(why === 'lost' ? `Lost the connection to ${r.name}. They can join again with the room code.` : `${r.name} left.`, 'warn');
  bcast({ t: 'lobby', p: players(), cfg: S.cfg });
  sendSuccession(); // DR-C2: someone who left can't be the one who takes over
  refreshUi();
  // Brian (2026-11-19): everyone else left mid-match, so end it now instead of playing on alone (bots don't count)
  if (r.hello && S.host && S.live && G.match && !G.match.ended && alone()) {
    if (closed || why === 'lost') { // choice 18B: a dropped line often comes back, so wait a moment (Leave and a kick still end it now)
      S.aloneAt = G.now + ALONE_WAIT; G.match.waiting = true;
      const msg = `Waiting ${ALONE_WAIT} seconds for ${r.name} to come back.`; hud.notice(msg); chat.add('', msg, 'sys');
    } else aloneOver();
  }
}
const alone = () => !S.remotes.some((o) => o.hello && !o.spec);
function aloneOver() { S.aloneAt = 0; G.match.waiting = false; hud.notice('Everyone else left, so the match is over.'); endMatch('time'); }
// Brian (2026-11-19): lobby shows who plays on a phone/tablet vs a computer. Touch-only screen = phone (touch laptops count as computers).
export function myDevice() { try { return matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches ? 'phone' : 'pc'; } catch { return input.touch ? 'phone' : 'pc'; } }
function bcast(o, except) { for (const r of S.remotes) if (r !== except && r.hello) r.link.send(o); }

// host: remove a player from the room
export function kick(slot) {
  const r = S.remotes.find((x) => x.slot === slot); if (!S.host || !r) return;
  if (r.hello) S.kicked.add(r.base || r.name); // MP-14: the name they join with (r.name may be BOB2 after a duplicate); they stay out of this room (a new room starts a new list)
  r.link.send({ t: 'kicked' }); dropRemote(r, 'kicked'); setTimeout(() => r.link.close(), 300);
}
// joiner: ready toggle (the host starts once everyone is ready). The button shows what the HOST has (the lobby list),
// and the watchdog below re-sends until the host agrees (Brian 2026-11-19: Ready / Not ready looked out of sync).
export function setReady(on) { S.ready = !!on; S.readyT = Date.now(); if (S.client && S.link) S.link.send({ t: 'ready', on: S.ready }); }
export function hostSaysReady() { const me = S.client && (S.lobby || []).find((p) => p.slot === S.slot); return me ? !!me.ready : null; }
// ---- watchdog (Brian 2026-11-19: phone/computer lobby out of sync, the joiner missing from the match) ----
// A phone that locks or switches apps can leave a WebRTC link half-dead: nothing arrives, but the browser can take 30 s+
// to call it closed, so the host kept a "ghost" (stale ready state, a start it never got). Both sides ping every second,
// so 12 s of silence (15 s in a match) means gone: close it. A joiner that loses the host in the lobby rejoins the room
// code by itself. The host also re-sends a start that a joiner didn't confirm.
let visT = Date.now();
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { visT = Date.now(); });
const SILENT = () => (S.live ? 15000 : 12000);
function watchdog() {
  const t = Date.now();
  if (typeof document !== 'undefined' && document.hidden) return; // our own timers are throttled: don't judge others
  const awake = t - visT > SILENT(); // just came back to the page: give the links a fresh window first
  if (S.host) {
    for (const r of S.remotes.slice()) {
      if (awake && t - r.link.heard > SILENT()) { dropRemote(r, 'lost'); r.link.close(); continue; }
      if (awake && !r.hello && t - r.at > NET_LIMITS.helloSecs * 1000) { dropRemote(r, 'left'); r.link.close(); continue; } // DR-D7: never said who it is: free the seat
      if (S.live && r.hello && r.ack && r.unit && !r.go && t - (r.startT || t) > 4000 && (r.resends || 0) < 4) { r.resends = (r.resends || 0) + 1; r.startT = t; resendStart(r); }
    }
  } else if (S.client && S.link) {
    if (awake && t - S.link.heard > SILENT()) { S.link.close(); return; }
    const h = hostSaysReady();
    if (h !== null && h !== !!S.ready && t - (S.readyT || 0) > 2000) { S.readyT = t; S.link.send({ t: 'ready', on: !!S.ready }); }
  }
}
if (typeof setInterval !== 'undefined') setInterval(watchdog, 1000);
// ---- votes (host counts): /votekick NAME, /surrender (team modes; co-op: end the run), /yes, /no ----
// Majority of the eligible people decides (kick: everyone but the target; surrender: the caller's team). 30 s to vote.
function sys(msg) { chat.add('', msg, 'sys'); bcast({ t: 'chat', n: '', m: msg, k: 'sys' }); hud.notice(msg); }
// DR-C14, DR-D12: a surrender is for the people in the match (not someone back in the lobby, or a host who only watches)
function voters(v) { const all = [{ name: S.name, team: G.player ? G.player.team : 0, in: !G.spectating }].concat(S.remotes.filter((r) => r.hello && !r.spec).map((r) => ({ name: r.name, team: r.unit ? r.unit.team : 0, in: !!r.unit })));
  return all.filter((p) => (v.kind === 'kick' ? p.name !== v.target : p.in && (!G.match || !G.match.teams || p.team === v.team))).map((p) => p.name); }
function tallyVote() {
  const v = S.vote; if (!v) return; const el = voters(v), yes = el.filter((n) => v.yes.has(n)).length, no = el.filter((n) => v.no.has(n)).length, need = Math.floor(el.length / 2) + 1;
  if (yes >= need) {
    S.vote = null; sys(`Vote passed (${yes}/${el.length})`);
    if (v.kind === 'kick') { const r = S.remotes.find((x) => x.name === v.target); if (r) kick(r.slot); }
    else if (S.live && G.match && !G.match.ended) { const m = G.match; if (m.teams) { const o = 1 - v.team; m.teamScores[o] = Math.max(m.teamScores[o], m.teamScores[v.team] + 1); } endMatch('time'); }
  } else if (no > el.length - need || now() > v.until) { S.vote = null; sys(`Vote failed (${yes} yes, ${no} no)`); }
}
function voteCmd(name, team, msg) {
  const c = /^\/(votekick|surrender|yes|no)\b\s*(.*)$/i.exec(msg); if (!c) return false;
  if (S.vote && now() > S.vote.until) { S.vote = null; } // an old vote that expired while nobody was in a match
  const k = c[1].toLowerCase(), say = (t) => { if (name === S.name) chat.add('', t, 'sys'); else { const r = S.remotes.find((x) => x.name === name); if (r) r.link.send({ t: 'chat', n: '', m: t, k: 'sys' }); } };
  if (k === 'yes' || k === 'no') { if (!S.vote) { say('No vote running.'); return true; } (k === 'yes' ? S.vote.yes : S.vote.no).add(name); (k === 'yes' ? S.vote.no : S.vote.yes).delete(name); tallyVote(); return true; }
  if (S.vote) { say('A vote is already running: /yes or /no'); return true; }
  if (k === 'votekick') {
    const target = clean(c[2] || ''), r = S.remotes.find((x) => x.name.toLowerCase() === target.toLowerCase());
    if (!r) { say(target ? `No player called ${target}` : 'Usage: /votekick NAME'); return true; }
    if (r.name === name) { say('You can’t vote to kick yourself.'); return true; }
    S.vote = { kind: 'kick', target: r.name, yes: new Set([name]), no: new Set(), until: now() + 30 };
    sys(`${name} started a vote to kick ${r.name}: type /yes or /no (30 s)`);
  } else {
    if (!S.live || !G.match || !voters({ kind: 'surrender', team }).includes(name)) { say('Surrender works during a match.'); return true; }
    if (G.match.hook && !G.match.teams && !COOP(G.match.mode)) { say('No surrendering in free-for-all modes.'); return true; }
    if (!G.match.teams && !COOP(G.match.mode)) { say('No surrendering in free-for-all modes.'); return true; }
    S.vote = { kind: 'surrender', team, yes: new Set([name]), no: new Set(), until: now() + 30 };
    sys(`${name} wants to ${G.match.teams ? 'surrender' : 'end the run'}: ${G.match.teams ? 'their team types' : 'type'} /yes or /no (30 s)`);
  }
  tallyVote(); return true;
}
// chat: everyone sees every message (lobby and in match). The host relays and rate-limits.
export function sendChat(text, team) {
  const m = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 120); if (!m || !S.role) return;
  if (S.host) {
    const k = /^\/kick\s+(.+)$/i.exec(m); if (k) { const r = S.remotes.find((x) => x.name === clean(k[1])); if (r) kick(r.slot); else chat.add('', 'No player called ' + clean(k[1]), 'sys'); return; }
    if (voteCmd(S.name, G.player ? G.player.team : 0, m)) return;
    const tm = G.player ? G.player.team : 0;
    chat.add(S.name, m, 'me', !!team); for (const r of S.remotes) if (r.hello && (!team || (r.unit && r.unit.team === tm))) r.link.send({ t: 'chat', n: S.name, m, tm, tt: team ? 1 : 0 });
  } else if (S.link) { chat.add(S.name, m, 'me', !!team); S.link.send({ t: 'chat', m, tt: team ? 1 : 0 }); }
}
export async function joinCode(name, code, skin, spec) {
  leave(true);
  Object.assign(S, { role: 'client', host: false, client: true, name: clean(name), skin: cleanSkin(skin || S.skin), ready: false, spectate: !!spec, slot: undefined, lobby: [], joined: { code, skin, spec: !!spec } }); chat.reset();
  G.mp = S; awake(true);
  status('Joining room ' + code.toUpperCase() + '…');
  // second look, point 4: once the host answers, say so; the route can take up to 20 s to open
  const tok = S.tok, p = joinRoom(code, (step) => { if (step === 'found' && S.tok === tok && !S.link) status('Found the room, connecting… this can take up to 20 s.'); }); S.pending = p;
  let L; try { L = await p; } catch (e) { if (p.cancel) p.cancel(); if (S.tok === tok) status(e.message, 'warn'); throw e; } // MP-4: destroy the PeerJS peer of a failed join. DR-C19: no word about a join we already left
  if (S.tok !== tok) { L.close(); throw new Error('Cancelled.'); } // MP-3: left meanwhile (Quit, Back): don't slip back in
  attach(L);
}
// lost the host while waiting in the lobby: rejoin the same room code (a few tries), keeping the Ready choice
function rejoin(tries) {
  const j = S.joined, wasReady = S.ready, name = S.name; if (!j || S.live) return;
  status(`Lost the host. Reconnecting… (${tries}/5)`, 'warn');
  setTimeout(() => {
    if (!S.client || S.link || S.joined !== j) return; // left, or already back
    const run = joinCode(name, j.code, j.skin, j.spec), tok = S.tok;
    run.then(() => { if (wasReady) setReady(true); refreshUi(); })
      .catch(() => { if (!S.client || S.tok !== tok) return; // DR-C19: we're in another room by now
         if (tries < 5) { S.joined = j; rejoin(tries + 1); } else { status('Lost the host. Leave this room, then join again.', 'warn'); refreshUi(); } });
  }, 1500);
}
// lost the host mid-match (MP-1): rejoin the same room code; the host lets us back in with our score (lateJoin). If the
// broker says the room is gone, the host really left: hand over by the succession list. Can't reach anyone after
// LIVE_REJOIN.tries: end the match with a message instead of sitting on a frozen map.
const LIVE_REJOIN = { tries: 8, wait: 1500 };
function liveRejoin(code, tries, saved, sc = S.succ) { // sc: carried along, since each try's leave(true) clears S.succ (MP-3)
  const name = S.name, skin = S.skin, spec = S.spectate, cb = S.cb;
  S.reconnecting = true; // the match keeps showing, but this page doesn't run the host's rules meanwhile (match.js)
  S.liveCtx = { retry: () => liveRejoin(code, tries + 1, saved, sc), last: tries >= LIVE_REJOIN.tries }; // MP-6: 'Room is full' while our old copy still holds the seat: try again
  status(`Lost the connection to the host. Reconnecting… (${tries}/${LIVE_REJOIN.tries})`, 'warn');
  if (tries === 1) hud.banner('Connection lost', 'Reconnecting…', 'wave');
  setTimeout(() => {
    if (!S.client || S.link || !S.reconnecting) return; // quit meanwhile, or already back
    const run = joinCode(name, code, skin, spec), tok = S.tok;
    run.then(() => refreshUi()).catch((e) => {
      if (!S.client || !S.reconnecting || S.tok !== tok) return; // DR-C19
      if (e && e.type === 'peer-unavailable' && sc && sc.code && G.match) { S.succ = sc; S.reconnecting = false; if (migrate(saved)) return; }
      if (tries < LIVE_REJOIN.tries) { liveRejoin(code, tries + 1, saved, sc); return; }
      S.reconnecting = false; S.live = false; clearProxies(); cb.abort('Lost the connection to the host.'); refreshUi();
    });
  }, LIVE_REJOIN.wait);
}
export async function joinManual(name, invite, skin, spec) {
  leave(true);
  Object.assign(S, { role: 'client', host: false, client: true, name: clean(name), skin: cleanSkin(skin || S.skin), ready: false, spectate: !!spec, slot: undefined, lobby: [], joined: null }); chat.reset();
  G.mp = S; awake(true); // MP-17: keep a phone's screen on, as room-code joins do
  const tok = S.tok, r = await manualReply(invite);
  if (S.tok !== tok) { r.close(); throw new Error('Cancelled.'); } // MP-3: left meanwhile (Back): this reply code is dead
  S.reply = r;
  r.link.then((L) => { if (S.tok === tok) attach(L); else L.close(); }).catch((e) => status(e.message, 'warn'));
  status('Send this reply code to the host. It connects when they paste it.');
  return r.code;
}
function attach(L) {
  S.link = L; S.lobby = [];
  L.onmsg = clientMsg;
  L.onclose = () => {
    if (S.link !== L) return; // an old link we already left (re-join, Back): not news
    const was = S.live; status(S.why || 'Disconnected from the host.', 'warn'); S.link = null; // MP-6: keep the host's reason (room full, closed)
    if (!was && S.reconnecting && S.liveCtx && S.liveCtx.full) { // MP-6: mid-match reconnect refused as full (our old copy still counts): keep trying
      const c = S.liveCtx; S.liveCtx = null;
      if (!c.last) c.retry(); else { S.reconnecting = false; clearProxies(); S.cb.abort('Lost the connection to the host.'); }
      refreshUi(); return;
    }
    // MP-1 (Duet find pass, 2026-12): a link that drops mid-match is often OUR side (phone Wi-Fi, an app switch, the
    // host's watchdog dropping a silent phone), not the host leaving; a host that quits sends 'closed' first (clientMsg).
    // So try the same room again first; only when the broker says that room is gone does the next player take over.
    const room = (S.joined && S.joined.code) || (S.succ && S.succ.cur);
    if (was && room) { const saved = scoreSnap(); S.live = false; liveRejoin(room, 1, saved); refreshUi(); return; }
    if (was && S.succ && S.succ.code && migrate()) return;
    if (was) { S.live = false; S.cb.abort('Connection to the host was lost.'); }
    else if (S.client && S.joined) rejoin(1);
    refreshUi();
  };
  L.send({ t: 'hello', name: S.name, v: VER, k: S.skin, b: BUILD, spec: !!S.spectate, dev: myDevice(), ack: 1 });
  status(S.spectate ? 'Connected as a spectator (watching only). Waiting for the host to start…' : 'Connected. Waiting for the host to start…', 'ok');
}

export function leave(silent) {
  if (S.live && S.cb) { S.live = false; }
  const linked = !!S.link; if (linked) { S.link.send({ t: 'bye' }); const l = S.link; S.link = null; setTimeout(() => l.close(), 200); }
  for (const r of S.remotes) { r.link.send({ t: 'closed' }); clearInterval(r.pingT); const l = r.link; setTimeout(() => l.close(), 200); }
  S.remotes = []; S.vote = null;
  if (S.room) { S.room.close(); S.room = null; }
  if (S.invite) { S.invite.close(); S.invite = null; }
  if (S.pending && S.pending.cancel) S.pending.cancel();
  S.pending = null; S.tok = (S.tok || 0) + 1; // MP-3: a join still on its way when we leave is dropped when it arrives (joinCode)
  if (S.reply) { if (!linked) S.reply.close(); S.reply = null; } // linked: closed above, once the 'bye' is out
  clearProxies();
  Object.assign(S, { role: null, host: false, client: false, live: false, joined: null, succ: null, code: null, hostPaused: false, why: '' }); // MP-3: no old succession list or room code in the next room
  if (!silent) { S.reconnecting = false; S.liveCtx = null; } // a real Quit / Back ends a reconnect (joinCode's own leave(true) doesn't)
  awake(false);
  if (G.mp === S) G.mp = null;
  if (!silent) status('');
}

// ---------------- match start / end ----------------
const joined = () => S.remotes.filter((r) => r.hello);
export const notReady = () => joined().filter((r) => !r.ready && !r.spec).map((r) => r.name);
export const canStart = () => S.host && joined().length > 0 && !notReady().length && MP_MODES.includes(S.cfg.mode);
// teams are dealt when the match starts: TDM alternates by join order (host first), so sides stay even
function dealTeams(mode) {
  joined().filter((r) => !r.spec).sort((a, b) => a.slot - b.slot).forEach((r, i) => { r.team = COOP(mode) || mode === 'infection' ? 0 : ['tdm', 'ctf', 'dom', 'koth', 'snd'].includes(mode) ? (S.cfg.sameTeam ? 0 : (i + 1) % 2) : 100 + r.slot; });
}
export function lookFor(team, slot, mode, skin) {
  const k = skin ? skinLook(skin) : null;
  if (mode === 'tdm') { const t = team === 0 ? { uniform: 0x5f6a52, accent: TEAMS[0].hex, helmet: 0x4a5340 } : { uniform: 0x3a3f44, accent: TEAMS[1].hex, helmet: 0x26292b }; if (k) Object.assign(t, operatorLook(skin.op), { helmet: k.helmet }); return t; }
  if (COOP(mode)) return k ? { ...k, accent: TEAMS[0].hex } : { uniform: 0x5f6a52, accent: TEAMS[0].hex, helmet: 0x4a5340 };
  // the other team modes (Brian 12-22, choice 6 B): your own look, in the team's colour as in Team Deathmatch
  if (['ctf', 'dom', 'koth', 'snd'].includes(mode)) return k ? { ...k, accent: TEAMS[team === 1 ? 1 : 0].hex } : lookFor(team, slot, 'tdm');
  const base = { uniform: UNIFORMS[(slot + 3) % UNIFORMS.length], accent: ACCENTS[(slot + 2) % ACCENTS.length], helmet: 0x3b4034 };
  return k ? { ...k, accent: base.accent } : base;
}
// a player arriving while a match runs (or coming back after a drop: same name keeps their score)
// ---- host migration (room-code games): if the host leaves mid-match, the first joiner in line re-hosts under a derived
// code and everyone reconnects; the match continues (mode, time left, team scores, everyone's kills/deaths), all respawn.
const nextCode = (c) => { c = c || 'ROOMX'; const i = 'ABCDEFGHJKLMNPQRSTUVWXYZ'.indexOf(c[4]); return c.slice(0, 4) + (i < 0 ? 'A' : 'BCDEFGHJKLMNPQRSTUVWXYZA'[i]); };
function sendSuccession() {
  if (!S.host || !S.live || !S.code) return;
  const order = succOrder(S.remotes.filter((r) => r.hello && !r.spec && r.unit)); // MP-2: computers first, phones only if no computer is left. DR-C2: only people in the match
  bcast({ t: 'succ', code: nextCode(S.code), cur: S.code, order, cfg: S.liveCfg }); // cur: the room to try first (MP-1)
}
// everyone's kills/deaths, taken before a rejoin attempt clears the other players off the map (MP-1)
function scoreSnap() {
  const s = {}; for (const u of G.units) if (u.isPlayer || u.human) s[u.isPlayer ? S.name : u.name] = { kills: u.kills, deaths: u.deaths, team: u.team, assists: u.assists, gg: u.gg };
  return s;
}
function migrate(saved) {
  const sc = S.succ, m = G.match; if (!sc || !m || !sc.order.length) return false; // DR-C15: nobody left to take over (only watchers)
  const keep = { time: m.time, ts: m.teamScores && m.teamScores.slice(), scores: saved || scoreSnap() };
  const me = S.name, first = sc.order[0] === me, cfg = { ...sc.cfg, hostWatch: false }, skin = S.skin, spec = S.spectate; // the new host was playing: they keep playing
  hud.banner('Host left', first ? 'You are taking over the match…' : `${sc.order[0]} is taking over…`);
  S.live = false; clearProxies();
  if (first) {
    // MP-2: a phone that has to take over (no computer left in line) gets the phone host bot cap, as when it opens a room
    const cap = input.touch || myDevice() === 'phone' ? phoneBotCap(cfg) : null; if (cap !== null) cfg.count = cap;
    // DR-C5: the room keeps the settings the old host's lobby showed; the live match's own (a warm-up's, say) are only for this match
    const lob = { ...(S.lobbyCfg || cfg), hostWatch: false }, lcap = cap !== null ? phoneBotCap(lob) : null; if (lcap !== null) lob.count = lcap;
    hostOpen(me, lob, skin, sc.code);
    S.liveCfg = cfg; S.aloneAt = 0; S.dropped = keep.scores; S.live = true; S.shots = []; S.rosterKey = ''; S.snapAcc = 0;
    const mine = keep.scores[me];
    S.cb.deploy(mine && mine.team < 2 ? { ...cfg, hostTeam: mine.team } : cfg); // DR-C4: the new host stays on their side (only this deploy: not in S.liveCfg)
    const P = G.player; if (mine) { P.kills = mine.kills; P.deaths = mine.deaths; P.assists = mine.assists || 0; if (cfg.mode === 'gungame' && mine.gg) { P.gg = mine.gg; giveWeapons(G.match.hook.weapons(P)); } } // DR-C7: their Gun Game tier too
    G.match.time = keep.time; if (keep.ts) G.match.teamScores = keep.ts; G.state = 'playing';
    chat.add('', 'You are now the host. Others are reconnecting…', 'sys');
    if (cap !== null) chat.add('', `Phone host: bots set to ${cap}${G.match.teams ? ' a side' : ''} to keep it smooth.`, 'sys');
  } else {
    // MP-1: not reaching the new host used to leave a frozen map with no message; now the match ends and says why
    S.reconnecting = true;
    let tries = 0; const go = () => {
      if (S.link || !S.reconnecting) return;
      if (tries++ > 8) { S.reconnecting = false; if (S.client) { clearProxies(); S.cb.abort('Couldn’t reach the new host.'); refreshUi(); } return; }
      S.liveCtx = { retry: () => setTimeout(go, 1500), last: false }; // MP-6: 'Room is full' from the new host: try again (go caps the tries)
      const run = joinCode(me, sc.code, skin, spec), tok = S.tok; run.catch(() => { if (S.tok === tok) setTimeout(go, 1500); }); // DR-C19. MP-3: a spectator comes back as a spectator
    };
    setTimeout(go, 1800);
  }
  return true;
}
const outNow = (u) => (!u.alive && u.respawnAt > 1e8 ? 1 : 0); // out until the next round
function lateJoin(r) {
  const cfg = S.liveCfg, mode = cfg.mode;
  if (r.spec) { sendSpecStart(r, cfg); sendRoster(true); catchUp(r); sendSuccession(); /* DR-C20: a late watcher follows a host change too */ chat.add('', `${r.name} is spectating`, 'sys'); return; }
  const back = S.dropped[r.name];
  if (COOP(mode)) r.team = 0; else if (mode === 'infection') r.team = back && back.team === 1 ? 1 : 0; /* DR-C8: a reconnect is no cure */ else if (['tdm', 'ctf', 'dom', 'koth', 'snd'].includes(mode)) { const n = [0, 1].map((t) => G.units.filter((u) => u.team === t && (u.isPlayer || u.remote)).length); r.team = back && back.team < 2 ? back.team : cfg.sameTeam ? 0 : n[0] <= n[1] ? 0 : 1; } else r.team = 100 + r.slot;
  S.aloneAt = 0; G.match.waiting = false; // choice 18B: somebody is here again
  const [u] = makeRemoteUnits(mode, [r]);
  if (back) { u.kills = back.kills; u.deaths = back.deaths; u.assists = back.assists || 0; u.gg = back.gg || 0; delete S.dropped[r.name]; }
  if (mode === 'infection' && r.team === 1) restyleSoldier(u.soldier, 'infected', u.look.accent);
  spawnRemote(u, S.cb.pickSpawn(u), false);
  // choice 21B: one life a round (Search & Destroy): a newcomer watches until the next round. Not somebody back in the same
  // round (alive: they play on; dead: below), nor when their side has nobody else, nor before the round has begun.
  const H = G.match.hook, rounds = !!(H && H.holdRespawn), same = rounds && back && (back.round === undefined || back.round === H.roundNo());
  if (rounds && !same && G.state !== 'deploy' && G.units.some((q) => q !== u && q.team === u.team)) { u.alive = false; u.health = 0; u.respawnAt = 1e9; u.y = -50; u.soldier.root.visible = false; }
  makeWay(rounds); // choice 20B
  Object.assign(r, { go: false, startT: Date.now(), resends: 0 });
  r.link.send({ t: 'start', cfg, uid: u.id, team: u.team, sp: spawnOf(u), seq: r.seq, hostName: S.name, late: true, out: outNow(u) });
  sendRoster(true); catchUp(r);
  if (back && back.out && back.out === G.match.hook.roundNo()) { // DR-C9: one life per round, also after a reconnect: out until the next one
    u.alive = false; u.health = 0; u.respawnAt = 1e9; u.soldier.root.visible = false;
    r.link.send({ t: 'kill', k: 0, v: u.id, w: '', ra: 1e9 });
  }
  if (mode === 'gungame' && u.gg) S.toRemote(u, { t: 'mode', gg: u.gg }); // DR-C7: back on their tier, with its gun
  sendSuccession();
  const msg = `${r.name} ${back ? 'rejoined (score kept)' : 'joined the match'}`; hud.notice(msg); chat.add('', msg, 'sys'); bcast({ t: 'chat', n: '', m: msg, k: 'sys' }, r);
}
// warm-up: free-for-all on the lobby's map while people gather (no score, no XP, no ready needed); late joiners drop
// straight in. The host ends it from the pause menu, which starts the real match once everyone is ready.
export function hostWarmup() {
  if (!S.host || S.live || !joined().length) return false;
  return launch({ ...S.cfg, mode: 'ffa', count: 0, vehicles: false, warmup: true, limits: { ffa: { score: 0, time: 0 } }, streakKills: { ...((G.profile.streaks || {}).kills || {}) } });
}
export function hostStart() {
  if (!canStart()) return false;
  return launch({ ...S.cfg, streakKills: { ...((G.profile.streaks || {}).kills || {}) } }); // the host's killstreak kill counts apply to everyone
}
function launch(cfg) {
  dealTeams(cfg.mode);
  if (S.vote && S.vote.kind === 'surrender') S.vote = null; // DR-C14: it was about the last match
  S.liveCfg = cfg; S.dropped = {}; S.aloneAt = 0;
  S.live = true; S.shots = []; S.rosterKey = ''; S.snapAcc = 0;
  S.cb.deploy(cfg);         // startMatch → makeRemoteUnits + spawnRemote
  if (cfg.hostWatch) hostWatch();
  for (const r of S.remotes) Object.assign(r, { go: false, startT: Date.now(), resends: 0 });
  for (const r of S.remotes) if (r.unit) r.link.send({ t: 'start', cfg, uid: r.unit.id, team: r.unit.team, sp: spawnOf(r.unit), seq: r.seq, hostName: S.name });
  for (const r of joined()) if (r.spec) sendSpecStart(r, cfg); // spectators watch from the start (they used to be left in the lobby)
  sendRoster(true); sendSuccession();
  return true;
}
// Brian (2026-11-19): the host can just run the match and watch (e.g. two phones play fairly while a computer hosts).
// Their own soldier leaves the match: not in G.units, so bots, scores, teams and snapshots never see it; the camera
// follows the players like a joiner who pressed Watch.
function hostWatch() {
  const P = G.player; if (!P) return;
  G.units = G.units.filter((u) => u !== P);
  P.alive = false; P.x = 0; P.y = -50; P.z = 0;
  G.spectating = { i: 0, fp: false };
  hud.notice(input.touch ? 'You are hosting and watching · tap: next player' : 'You are hosting and watching · click: next player · V: their eyes / chase cam');
}
const spawnOf = (u) => ({ x: u.x, y: u.y, z: u.z, yaw: u.yaw });
const sendSpecStart = (r, cfg, late) => (r.out = false, r.link.send({ t: 'start', cfg, uid: 0, team: -1, spec: true, sp: { x: 0, y: 0, z: 0, yaw: 0 }, seq: 0, hostName: S.name, late }));
// A joiner still in the lobby while the host plays (its start went missing) asks again; it drops straight in, like a
// late joiner. Only players the host still counts as in the match (a unit, or watching): one who quit stays out.
function resendStart(r) {
  if (!S.live || !r.hello) return;
  if (r.spec) { if (!r.out) { sendSpecStart(r, S.liveCfg, true); sendRoster(true); } return; } // the roster too: a start clears it, and nobody was to be seen
  if (!r.unit) return;
  r.link.send({ t: 'start', cfg: S.liveCfg, uid: r.unit.id, team: r.unit.team, sp: spawnOf(r.unit), seq: r.seq, hostName: S.name, late: true, out: outNow(r.unit) });
  sendRoster(true);
}
// called by startMatch on the host: one unit per connected player (bots count is adjusted by match.js)
export function remoteTeams() { return joined().filter((r) => !r.spec).map((r) => r.team); }
export function makeRemoteUnits(mode, only) {
  const out = [];
  for (const r of only || S.remotes) {
    if (!r.hello || r.spec) continue;
    const team = r.team, look = lookFor(team, r.slot, mode, r.skin);
    const u = makeUnit({ name: r.name, team, remote: true, human: true, maxHealth: 100, health: 100 });
    u.look = look; u.weapon = 'm4'; u.rec = r; u.gg = 0;
    u.soldier = makeSoldier({ ...look, accent: hud.armband(team, look.accent), weapon: 'm4', style: 'soldier' }); u.soldier.root.visible = false;
    r.unit = u; r.buf = []; G.units.push(u); out.push(u);
  }
  return out;
}
export function spawnRemote(u, sp, notify = true) {
  Object.assign(u, { x: sp.x, y: sp.y, z: sp.z, yaw: sp.yaw, vx: 0, vz: 0, vy: 0, alive: true, health: u.maxHealth, grounded: true, crouch: false, crouchT: 0, prone: false, h: PHYS.standH, protectUntil: G.now + 2.2, streak: 0 });
  u.damagers.clear();
  const s = u.soldier; s.deathT = -1; s.root.visible = true; s.root.position.set(sp.x, sp.y, sp.z); s.pose.rotation.set(0, 0, 0);
  const r = u.rec; r.seq++; r.buf = []; newLife(u); // MP-11: grenades / rockets counted per life
  if (notify) r.link.send({ t: 'spawn', ...spawnOf(u), seq: r.seq });
}
function removeRemoteUnit(r) {
  const u = r.unit; r.unit = null;
  u.alive = false; exitVehicle(u); // a carried CTF flag goes home and the vehicle seat frees up (they key off alive)
  disposeSoldier(u.soldier);
  const i = G.units.indexOf(u); if (i >= 0) G.units.splice(i, 1);
}
// Host ends (endMatch hook) or quits: tell everyone
export function hostEnded(reason) {
  if (!S.host || !S.live) return;
  if (S.lastKill) S.onKill(...S.lastKill); // DR-C6: the kill that ends the match goes out before the end, and the end carries the final kills and deaths
  const f = G.match && G.match.finalEvent;
  bcast({ t: 'end', reason, m: matchFields(), sc: G.units.map((u) => [u.id, u.kills, u.deaths]), as: assistList(), fk: f && f.killer && f.victim ? { k: f.killer.id, v: f.victim.id, t: r3(f.at), w: f.weapon, h: f.headshot ? 1 : 0, l: f.label || '' } : null });
  S.live = false;
}
export function hostAbort(warm) { if (S.host && S.live) { bcast({ t: 'abort', w: warm ? 1 : 0 }); S.live = false; for (const r of S.remotes) if (r.unit) removeRemoteUnit(r); } }
export function clientQuit() { if (S.client && S.live) { S.link && S.link.send({ t: 'quit' }); S.live = false; clearProxies(); } }
S.cleanup = () => { for (const r of S.remotes) if (r.unit) removeRemoteUnit(r); clearProxies(); };

// ---------------- hooks called from game code (G.mp.*) ----------------
const unitById = (id) => { if (S.host) return G.units.find((u) => u.id === id) || null; if (id === S.uid) return G.player; return S.proxies.get(id) || null; };
// client: every damage call lands here; only our own non-explosive hits on others are claimed with the host
S.clientDamage = (victim, amount, attacker, info) => {
  if (!S.live || !victim.alive) return 0;
  if (victim === G.player && !attacker && info.weapon === 'fall') { S.link.send({ t: 'self', a: r2(amount), w: 'fall' }); return amount; }
  if (attacker !== G.player || !victim.proxy || info.explosive || !isEnemy(attacker, victim)) return 0;
  if (victim.protectUntil > G.now) return 0;
  (S.claims = S.claims || new Map()).set(victim.id, { ...info, at: G.now });
  if (G.match.mode === 'range') hud.dmgNumber(victim, amount, info);
  S.link.send({ t: 'hit', id: victim.hid, a: r2(amount), w: info.weapon, z: info.zone, h: !!info.headshot, m: !!info.melee, d: r2(info.dist || 0) });
  hud.hitMarker(info.headshot ? 'head' : 'hit');
  play(info.headshot ? 'headshot' : 'hit', null, { important: true });
  G.match.stats.damage += amount;
  if (victim.soldier) { victim.soldier.flinch = Math.min(1, victim.soldier.flinch + 0.5); victim.flashUntil = G.realTime + 0.09; }
  return amount;
};
// host: a remote player took damage / landed an explosive hit
S.hurt = (victim, dmg, info, attacker) => {
  if (victim.remote && victim.rec) victim.rec.link.send({ t: 'hurt', a: r2(dmg), sx: r2(info.sx ?? (attacker ? attacker.x : victim.x)), sz: r2(info.sz ?? (attacker ? attacker.z : victim.z)), hp: Math.ceil(victim.health) });
  if (attacker && attacker.remote && attacker.rec && attacker !== victim && info.explosive) attacker.rec.link.send({ t: 'hm', k: victim.health <= 0 ? 'kill' : 'hit' });
};
S.onKill = (credited, victim, info) => {
  S.lastKill = null;
  bcast({ t: 'kill', k: credited ? credited.id : 0, v: victim.id, kn: credited ? (credited.isPlayer ? S.name : nameOf(credited)) : undefined, vn: victim.isPlayer ? S.name : nameOf(victim), w: info.weapon, h: !!info.headshot, ra: r2(victim.respawnAt || 0) });
};
S.shot = (u, wid, mx, my, mz, ex, ey, ez) => {
  if (!S.live || S.replay) return;
  const rec = [u.id, WIDS.indexOf(wid), r2(mx), r2(my), r2(mz), r2(ex), r2(ey), r2(ez)];
  if (S.host) S.shots.push(rec); else if (S.link) S.link.sendFast({ t: 'sh', s: rec });
};
// host & client: grenades / rockets spawned locally are mirrored on the others
S.spawnEv = (kind, owner, a, gk) => {
  if (!S.live || S.replay || !owner) return;
  const msg = { t: kind, o: owner.id, a: a.map(r3), k: gk || undefined };
  if (S.host) bcast(msg, owner.remote ? owner.rec : null); else if (owner === G.player) S.link.send(msg);
};
S.door = (i) => { if (S.client && S.live) S.link.send({ t: 'door', i }); };
S.barrel = (c, dmg) => { if (S.client && S.live) S.link.send({ t: 'brl', i: (G.world.barrelCols || []).indexOf(c), a: r2(dmg) }); };
const dropMsg = (d) => ({ t: 'dr+', k: d.key, id: d.id, p: [r2(d.x), r2(d.y), r2(d.z)] });
// DR-C11: these are announced once, when they appear. Someone who comes in mid-match gets the ones already there.
function catchUp(r) {
  const H = G.match.hook, items = [...drops.filter((d) => d.key).map(dropMsg), ...claymoreMsgs(), ...streakMsgs(), ...(H && H.netItems ? H.netItems() : [])];
  for (const m of items) r.link.send(m);
  if (document.hidden) r.link.send({ t: 'hp', on: 1 }); // DR-C16: the match is frozen (MP-5): tell the newcomer too
}
S.dropAdded = (d) => { if (S.host && S.live && !S.replay) { d.key = ++S.dropKey; bcast({ ...dropMsg(d), up: d.power ? 1 : undefined }); } }; // DR-C23: up: a power weapon that has just come up (joiners get the notice)
S.dropRemoved = (d) => { if (S.host && S.live && d.key) bcast({ t: 'dr-', k: d.key }); };
S.take = (d) => { S.link.send({ t: 'take', k: d.key }); };
// pings: the host shows/relays them to the sender's team (everyone in co-op); FFA pings stay with the sender
S.ping = (p) => { if (S.client && S.link) S.link.send({ t: 'png', ...p }); else if (S.host) relayPing({ ...p, n: S.name }, G.player ? G.player.team : 0, null); };
function relayPing(p, team, from) {
  const m = G.match, same = (t) => (m && (m.teams || COOP(m.mode))) && t === team;
  if (from && same(G.player ? G.player.team : -1)) showPing(p);
  for (const r of S.remotes) if (r !== from && r.hello && r.unit && same(r.unit.team)) r.link.send({ t: 'png', ...p });
}
S.bcast = (msg) => { if (S.host) bcast(msg); };
S.toRemote = (u, msg) => { if (u.rec) { hostGave(u, msg); u.rec.link.send(msg); } }; // top-ups count toward what they may throw (MP-11)
S.banner = (a, b, s) => { if (S.host && S.live) bcast({ t: 'bn', a, b, s }); };
S.bcast = (o) => bcast(o);
S.send = (o) => { if (S.link) S.link.send(o); };

// ---------------- host: messages from a client ----------------
function hostMsg(r, m) {
  const u = r.unit;
  if (m.t !== 'st' && m.t !== 'sh') heard(r.line, now()); // DR-D6: the ordered channel (positions and tracers go another way)
  if (!r.hello && !['hello', 'pi', 'po', 'bye'].includes(m.t)) return; // DR-D7: hello is the first thing the game sends; until then nobody in the room can see (or kick) this one
  switch (m.t) {
    case 'hello':
      if (r.hello) return; // DR-D4: once per connection (a rejoin is a new one); each repeat used to add another soldier
      if (m.v !== VER) { r.link.send({ t: 'full', why: 'Version mismatch: both players need the same game file.' }); setTimeout(() => r.link.close(), 500); return; }
      if (S.kicked && S.kicked.has(clean(m.name))) { r.link.send({ t: 'full', why: 'You were removed from this room.' }); setTimeout(() => r.link.close(), 500); return; } // MP-14
      r.name = r.base = clean(m.name); r.dev = m.dev === 'phone' || m.dev === 'pc' ? m.dev : ''; r.hello = true; r.skin = cleanSkin(m.k); r.spec = !!m.spec; r.ack = !!m.ack; if (r.spec) r.ready = true;
      if (m.b && m.b !== BUILD) { const w = `${clean(m.name)} is on ${m.b}, you are on ${BUILD}. Everyone should reload the same link.`; status(w, 'warn'); r.link.send({ t: 'chat', n: '', m: w, k: 'sys' }); }
      // MP-1/MP-13: a player coming back after a drop may find their old link still here (the watchdog waits 15 s). If
      // that one has been silent 3 s+, it's the same person: drop it first, so they return with their score, not as NAME2,
      // and in their old slot (FFA colours, place in the succession list).
      { const old = S.remotes.find((x) => x !== r && x.hello && x.name === r.name); if (old && Date.now() - old.link.heard > 3000) { dropRemote(old, 'lost'); old.link.close(); r.slot = old.slot; } }
      { let n = 2; const base = r.name; while ([S.name, ...S.remotes.filter((x) => x !== r && x.hello).map((x) => x.name)].includes(r.name)) r.name = (base.slice(0, 12) + n++); }
      r.link.send({ t: 'welcome', slot: r.slot });
      status(`${r.name} ${r.spec ? 'is spectating' : 'joined'}.`, 'ok'); play('pickup');
      if (S.live) lateJoin(r); // a match is running: straight in
      bcast({ t: 'lobby', p: players(), cfg: S.cfg }); refreshUi(); return;
    case 'pi': r.link.send({ t: 'po', c: m.c }); return;
    case 'po': if (!Number.isFinite(m.c)) return; r.rtt = r.rtt ? r.rtt * 0.7 + (now() - m.c) * 0.3 : now() - m.c; return;
    case 'bye': dropRemote(r, 'left'); return;
    case 'ready': if (!rate(r.calm, now(), 4, 12)) return; /* each one goes to the whole room; a lost one comes again (watchdog) */ r.ready = !!m.on; bcast({ t: 'lobby', p: players(), cfg: S.cfg }); refreshUi(); return;
    case 'skin': r.skin = cleanSkin(m.k); return;
    case 'chat': {
      const t = now(); if (t - r.chatT < 0.4) return; r.chatT = t;
      const msg = String(m.m || '').replace(/\s+/g, ' ').trim().slice(0, 120); if (!msg) return;
      if (voteCmd(r.name, u ? u.team : 0, msg)) return;
      const team = !!m.tt && !!u && !!(G.match && G.match.teams), mate = u && G.player && u.team === G.player.team && G.match && G.match.teams;
      if (!team || mate) chat.add(r.name, msg, mate ? 'ally' : '', team);
      for (const o of S.remotes) if (o !== r && o.hello && (!team || (o.unit && o.unit.team === u.team))) o.link.send({ t: 'chat', n: r.name, m: msg, tm: u ? u.team : 0, tt: team ? 1 : 0 });
      return;
    }
    case 'quit': if (u) { removeRemoteUnit(r); sendSuccession(); hud.notice(`${r.name} left the match`); } else if (r.spec) r.out = true; return;
    case 'need': if (!rate(r.calm, now(), 4, 12, 6)) return; /* asked every 2 s at most; the answer is long and goes to everyone */ resendStart(r); if (S.live && (r.unit || (r.spec && !r.out))) catchUp(r); return;
    case 'go': r.go = true; return; // the joiner confirms it got its start
  }
  if (!S.live || !u) return;
  if (m.t === 'sh' || m.t === 'hit' || m.t === 'gr' || m.t === 'rk') u.protectUntil = 0; // DR-B3: a joiner's attack ends their spawn protection here too
  switch (m.t) {
    case 'st': if (m.q === r.seq && stateOk(m)) { if (!isIdx(m.w, WIDS)) m.w = -1; r.buf.push(m); if (r.buf.length > 20) r.buf.shift(); seen(u, WIDS[m.w]); } break; // MP-12: weapon index range-checked (-1 = default gun)
    case 'hit': {
      const v = unitById(m.id), w = own(WEAPONS, m.w) ? WEAPONS[m.w] : null; // MP-12: never an inherited name
      const road = m.w === 'roadkill' && u.vehicle && u.seat === 0; // run over by a joiner's jeep
      if (!v || !v.alive || !u.alive || !(w || road) || !(m.a > 0) || m.a > 1000) break;
      if (!road && !hitOk(m.w, m.a, G.match.mode)) break; // MP-11: no more than that weapon can do in one hit
      if (Math.hypot(v.x - u.x, v.z - u.z) > (road ? 7 : (w.range || 3) + 8)) break;
      if (!railOk(u, m.w, G.match.rules && G.match.rules.infAmmo) || !hitPaced(u, m.w, now(), quietFor(r.line, now()))) break; // DR-D6: no faster than the gun, with room for a bunch after a lag spike
      damage(v, m.a, u, { weapon: m.w, zone: m.z, headshot: m.h, melee: m.m, dist: m.d, sx: u.x, sz: u.z, claim: true });
      break;
    }
    case 'self': { const a = selfDamage(m.a); if (u.alive && a !== null) damage(u, a, null, { weapon: 'fall', claim: true }); break; } // MP-11: no heals
    case 'sh': { const s = shotFrom(u, m.s); if (s) replayShot(s, r); break; } // MP-11: only the sender's own shots
    case 'gr': case 'rk': if (!noGear(u) && spawnOk(u, m, now(), !!(G.match.rules && G.match.rules.infAmmo))) { m = spawnMsg(m); m.o = u.id; replaySpawn(m, u); bcast(m, r); } break; // MP-11: counted, paced, near the sender, in its name
    case 'door': { const d = isIdx(m.i, G.world.doors) ? G.world.doors[m.i] : null; if (d && u.alive && Math.hypot(d.x - u.x, d.z - u.z) < 5 && rate(r.calm, now(), 4, 12)) toggleDoor(d); break; } // MP-12: range-checked. In reach (1.9 m, and some for lag), like E itself
    case 'brl': { const c = isIdx(m.i, G.world.barrelCols) ? G.world.barrelCols[m.i] : null; const t = now(), a = c && u.alive ? vehHitOk(u, m.a, t, NET_LIMITS.vehBurst + quietFor(r.line, t)) : 0; if (a > 0) damageBarrel(c, a, u); break; } // MP-12. One bullet's worth at the gun's rate, as on a vehicle
    case 'take': {
      const d = drops.find((x) => x.key === m.k);
      if (!d || !u.alive || Math.hypot(d.x - u.x, d.z - u.z) > 2.5) { r.link.send({ t: 'deny', msg: '' }); break; }
      if (d.power && G.match.powerTaken) G.match.powerTaken(d);
      removeDrop(d); r.link.send({ t: 'give', id: d.id, ammo: d.ammo, drop: 1 }); hostGave(u, { t: 'give', id: d.id }); tookGun(u, now());
      break;
    }
    case 'drop': { const am = dropOk(u, m.id, m.ammo, now()); if (am !== null) dropWeapon(m.id, u.x, u.y + 0.02, u.z, am); break; } // MP-11: their old gun, once
    case 'use': remoteUseStreak(u, m); break;
    case 'clay': if (u.alive && !noGear(u) && clayOk(u, m.p)) placeClaymore(u, m.p[0], m.p[1], m.p[2], m.p[3]); break;
    case 'gear': u.vest = m.v; u.belt = m.b; if (Array.isArray(m.pk)) u.picks = m.pk.filter((x) => typeof x === 'string').slice(0, 3); break;
    case 'open': remoteOpenCrate(u, m.k); break;
    case 'chd': remoteChopperDamage(u, m); break;
    case 'ven': case 'vex': case 'vsw': case 'vdm': vehHostMsg(r, m); break;
    case 'png': if (u && [m.x, m.y, m.z].every(Number.isFinite) && now() - (r.markT || 0) > 0.3) { r.markT = now(); relayPing({ x: m.x, y: m.y, z: m.z, k: ['enemy', 'here', 'danger'].includes(m.k) ? m.k : 'here', n: r.name }, u.team, r); } break;
    case 'hmsg': { const H = G.match.hook; if (H && H.netHostMsg) H.netHostMsg(u, m); break; }
    case 'buy': { const H = G.match.hook; if (H && H.netBuy) H.netBuy(u, m.s, strs(m.have)); break; } // MP-12: a list of names, nothing else
  }
}

// ---------------- client: messages from the host ----------------
function clientMsg(m) {
  switch (m.t) {
    case 'welcome': S.slot = m.slot; return;
    case 'full':
      if (S.reconnecting && S.liveCtx && m.why === 'Room is full.') { S.liveCtx.full = true; return; } // mid-match reconnect: our old copy may still hold the seat; onclose tries again
      if (S.reconnecting) { S.reconnecting = false; S.liveCtx = null; S.why = m.why; S.joined = null; status(m.why, 'warn'); clearProxies(); S.cb.abort(m.why); refreshUi(); return; } // refused for good (version, removed): end the match with the reason
      S.why = m.why; S.joined = null; status(m.why, 'warn'); return; // MP-6: a refusal, not a lost link: no reconnect
    case 'kicked': S.live = false; leave(true); S.cb.abort('The host removed you from the room.'); refreshUi(); return; // DR-C21: also from the lobby or the end screen: back to the first screen, with the reason
    case 'chat': chat.add(m.n, m.m, m.k === 'sys' ? 'sys' : G.match && G.match.teams && G.player && m.tm === G.player.team ? 'ally' : '', !!m.tt); return;
    case 'lobby': S.lobby = lobbyList(m.p); S.lobbyCfg = m.cfg;
      { const me = (S.lobby || []).find((p) => p.slot === S.slot); if (me && me.name) S.name = me.name; } // DR-C3: the host may have renamed us (BOB2); the take-over list uses that name
      refreshUi();
      // DR-C1: a running match answers our rejoin with welcome + start before the lobby list. Welcomed, but no start: it ended while we were away
      if (S.reconnecting && !S.live && S.slot !== undefined) { S.reconnecting = false; S.liveCtx = null; S.cb.abort('The match ended while you were reconnecting.'); }
      return;
    case 'pi': S.link.send({ t: 'po', c: m.c }); return;
    case 'po': if (!Number.isFinite(m.c)) return; S.rtt = S.rtt ? S.rtt * 0.7 + (now() - m.c) * 0.3 : now() - m.c; return;
    case 'closed': S.why = 'The host closed the room.'; S.joined = null; status(S.why, 'warn');
      if (S.reconnecting) { S.reconnecting = false; S.liveCtx = null; clearProxies(); S.cb.abort(S.why); refreshUi(); return; } // MP-6: closed while we were getting back in: say so, don't sit on a frozen map
      if (S.live && S.succ && S.succ.code) { const L = S.link; S.link = null; if (migrate()) return; S.link = L; } if (S.live) { S.live = false; S.cb.abort('The host closed the room.'); } return;
    case 'start': clientStart(m); return;
    case 'succ': S.succ = m; return;
    case 'abort': if (S.live) { S.live = false; clearProxies(); S.cb.abort(m.w ? 'Warm-up over: press Ready, the match starts when everyone is ready.' : 'The host ended the match.'); } return;
  }
  if (!S.live) {
    // match snapshots while we're still in the lobby: the host is playing with us in it, so our start never arrived
    if ((m.t === 'sn' || m.t === 'ro') && S.link && now() - (S.needT || -9) > 2) { S.needT = now(); S.link.send({ t: 'need' }); }
    return;
  }
  switch (m.t) {
    case 'sn': onSnap(m); break;
    case 'ro': syncRoster(m.u); break;
    case 'pg': for (const [id, ms] of m.p) { const u = id === S.uid ? G.player : S.proxies.get(id); if (u) u.ping = ms; } if (G.player) G.player.ping = Math.round(S.rtt * 1000); netAssists(m.as); break;
    case 'spawn': clientSpawn(m); break;
    case 'kill': onKillEv(m); break;
    case 'hurt': {
      const P = G.player; if (!P.alive) break;
      for (const k of ['a', 'hp', 'sx', 'sz']) m[k] = num(m[k]); // DR-D1
      P.health = m.hp; hud.damageFrom(m.sx, m.sz, m.a); play('hurt', null, { gain: 0.8 });
      G.shake = Math.min(0.05, (G.shake || 0) + m.a * 0.0009); P.lastHitAt = G.now;
      break;
    }
    case 'vok': vehOk(m); break;
    case 'cl': netClaymore(m, m.o ? unitById(m.o) : null); break;
    case 'stk': m.n = num(m.n); G.player.streak = m.n; G.player.bestStreak = Math.max(G.player.bestStreak || 0, m.n); checkStreak(m.n); break;
    case 'mor': if (document.hidden) break; // DR-F3 (falls through)
    case 'sen': case 'crate': case 'chp': case 'jam': netStreak(m, m.o ? unitById(m.o) : null); break;
    case 'gift': if (m.r === 'refill') refillPlayer(); else { grantStreak(m.r); hud.banner('Care package', m.r.toUpperCase()); } break;
    case 'hm': hud.hitMarker(m.k); play('hit', null, { important: true }); break;
    case 'gr': case 'rk': replaySpawn(m, unitById(m.o)); break;
    case 'dr+': if (drops.some((d) => d.key === m.k)) break; // told twice (a snapshot overtook our start, so we asked again: 'need')
      S.replay = true; dropWeapon(m.id, m.p[0], m.p[1], m.p[2]); drops[drops.length - 1].key = m.k; drops[drops.length - 1].until = Infinity; /* DR-C11: the host says when it's gone ('dr-'); a late joiner's clock still jumps to the host's */ S.replay = false;
      if (m.up) tellPower(m.id); break;
    case 'dr-': { const d = drops.find((x) => x.key === m.k); if (d) removeDrop(d); break; }
    case 'give': clientGive(m); break;
    case 'mode': { const H = G.match && G.match.hook; if (H && H.netMsg) H.netMsg(m); break; }
    case 'png': showPing(m); break;
    case 'deny': if (m.msg) { play('deny'); hud.notice(m.msg); } break;
    case 'hp': S.hostPaused = !!m.on; S.pauseHintT = 0; if (!m.on) hud.hint('Host is back', 'The match goes on.', 2); break; // MP-5 (clientUpdate shows the pause)
    case 'pk': if (m.k === 'ammo') { pickupAmmo(); hud.notice('Ammo resupplied'); } else hud.notice(`Medkit +${m.a} HP`); play('pickup'); break;
    case 'resupply': { const P = G.player; if (P.alive) { refillAmmo(); P.grenades = Math.max(P.grenades, Math.min(3, num(m.g) || 2)); /* DR-D10: the HUD draws one icon each; the host sends 2 or 3 */ hud.setAmmo(P); } break; }
    case 'bn': hud.banner(m.a, (m.b || '').replace('{use}', hud.keyName('interact'))); if (m.s) play(m.s, null, { important: true }); break;
    case 'pu': { const H = G.match.hook; if (H && H.netPowerup) H.netPowerup(m); break; }
    case 'end': {
      applyMatch(m.m);
      for (const [id, k, d] of m.sc || []) { const u = unitById(id); if (u) { u.kills = k; u.deaths = d; } } // DR-C6
      netAssists(m.as);
      S.live = false;
      const f = m.fk, k = f && unitById(f.k), v = f && unitById(f.v);
      G.match.finalEvent = k && v ? { killer: k, victim: v, at: f.t, weapon: f.w, headshot: !!f.h, label: f.l || '' } : null;
      endMatch(m.reason); break;
    }
  }
}
function clientStart(m) {
  S.reconnecting = false; S.hostPaused = false; S.liveCtx = null; // back in a match (MP-1)
  if (S.link) S.link.send({ t: 'go' });
  if (S.live && m.uid === S.uid && m.late) return; // a re-sent start we already have
  S.uid = m.uid; S.team = m.team; S.seq = m.seq; S.asSeen = m.late ? null : 0; S.haveClock = false; S.mstr = '';
  clearProxies();
  S.live = true;
  S.cb.deploy(m.cfg);               // startMatch sees G.mp.client: no bots, our team
  const P = G.player; P.name = S.name;
  if (m.spec) { G.spectating = { i: 0, fp: false }; P.alive = false; P.x = 0; P.y = -50; P.z = 0; G.state = 'playing'; hud.notice(input.touch ? 'Spectating · tap: next player' : 'Spectating · click: next player · right-click: previous · V: their eyes / chase cam'); return; }
  G.spectating = null;
  if (!S.ready && !m.cfg.warmup) setReady(true); // DR-C17: playing counts as ready for the rematch, also after a late join or a host change (a warm-up doesn't)
  if (m.out) { // choice 21B: joined in the middle of a round: watch, the host's 'spawn' brings us in
    Object.assign(P, { alive: false, x: 0, y: -50, z: 0 }); G.spectating = { i: 0, fp: false }; G.state = 'playing';
    hud.notice('You join in at the next round. Until then you watch.'); return;
  }
  spawnPlayer(m.sp.x, m.sp.y, m.sp.z, m.sp.yaw); hookSpawned();
  if (m.late) { G.state = 'playing'; hud.notice('Joined a match in progress'); } // no deploy countdown when joining late
}
const hookSpawned = () => { const H = G.match.hook; if (H && H.onSpawn) H.onSpawn(G.player); }; // DR-C8: the mode's own spawn rules, as on the host (an infected joiner lost the speed at every respawn)
function clientSpawn(m) {
  S.seq = m.seq; G.spectating = null;
  spawnPlayer(m.x, m.y, m.z, m.yaw); hookSpawned();
  if (G.state === 'dead') { G.state = 'playing'; hud.hideDeath(); }
}
function clientGive(m) {
  if (!own(WEAPONS, m.id)) return; // DR-D10: an unknown gun in your hands stopped the picture
  if (m.drop) { const a = m.ammo || {}; m.ammo = { mag: Math.max(0, num(a.mag)), res: Math.max(0, num(a.res)) }; }
  const P = G.player;
  if (m.drop) { // weapon taken from the floor: same rules as tryPickup
    const slot = pickupSlot(m.id), old = P.weapons[slot];
    if (old === m.id) { P.ammo[old].res = Math.max(P.ammo[old].res, m.ammo.res + m.ammo.mag); hud.setAmmo(P); }
    else { const oa = P.ammo[old]; takeWeapon(m.id, m.ammo); if (old && !WEAPONS[old].melee) S.link.send({ t: 'drop', id: old, ammo: oa }); }
    play('pickup'); return;
  }
  const H = G.match.hook; if (H && H.netGive) H.netGive(m);
}
function onKillEv(m) {
  const { k, v, killer, victim, suicide } = killParties(m, unitById);
  if (victim) hud.killfeed(suicide ? victim : killer, victim, m.w, m.h, suicide);
  if (!v) return;
  if (v === G.player) {
    const P = G.player;
    if (P.alive) { P.alive = false; P.health = 0; P.deaths++; P.streak = 0; }
    onPlayerDeath(); P.lastKiller = k; G.state = 'dead';
    P.respawnAt = m.ra < 0 ? G.now + 1.6 : m.ra; // host clock (ours is synced to it); the host sends the spawn
    hud.showDeath(k || killer, { weapon: m.w, headshot: m.h }, m.ra); // a killer who just left still shows by name
    if (m.ra > 1e8) hud.waitRound(); // Search & Destroy: out until the next round
    onDeathCam(P, k, { weapon: m.w, headshot: m.h });
  } else if (v.proxy && v.alive) proxyDie(v, k);
  if (k === G.player && v !== G.player) {
    hud.hitMarker('kill'); play('kill', null, { important: true, delay: 0.06 });
    const ci = S.claims && S.claims.get(v.id); // the claim we sent carries the medal details (scope, distance, zone, wallbang)
    awardKill(v, ci && G.now - ci.at < 3 ? { ...ci, weapon: m.w, headshot: m.h } : { weapon: m.w, headshot: m.h }, 0);
  }
}

// ---------------- shots and projectiles ----------------
function replayShot(s, from) {
  if (s[0] < 0) { if (S.client) netSentryShot(-s[0], s[2], s[3], s[4], s[5], s[6], s[7]); return; } // sentry burst
  const u = unitById(s[0]), wid = WIDS[s[1]], w = WEAPONS[wid];
  if (!u || !w || document.hidden) return; // DR-F3: nobody sees it now, and a hidden host's match stands still: don't show or forward a pile of old shots on return
  if (S.host) S.shots.push(s); // forward to the other clients in the next snapshot
  if (u === G.player) return;
  let [, , mx, my, mz, ex, ey, ez] = s;
  tracer(mx, my, mz, ex, ey, ez, 0xffb46a, w.velocity || 420);
  recordNetShot(u, w, mx, my, mz, ex, ey, ez);
  enemyFlash(mx, my, mz);
  play(w.sound, { x: mx, y: my, z: mz }, { occlude: true, gain: 0.9 });
  if (S.host) noise(u.x, my, u.z, w.noise, u);
  if (from) u.lastShotAt = G.now;
}
function replaySpawn(m, owner) {
  if (!owner || owner === G.player || (S.client && document.hidden)) return; // DR-F3: a joiner's copies are only for show; they would all go off together on return
  const a = m.a;
  S.replay = true;
  if (m.t === 'gr') { throwGrenade(owner, a[0], a[1], a[2], a[3], a[4], a[5], a[6], m.k || 'frag'); }
  else { fireRocket(owner, a[0], a[1], a[2], a[3], a[4], a[5], a[6], a[7] ? 'gl' : 'rpg'); play(a[7] ? 'gl' : WEAPONS.rpg.sound, { x: a[0], y: a[1], z: a[2] }, { occlude: true }); }
  S.replay = false;
}

// ---------------- per-frame ----------------
export function update(dt) {
  if (S.vote && S.host) tallyVote(); // expiry
  if (!S.live || !G.match) return;
  if (S.host) hostUpdate(dt); else clientUpdate(dt);
}
const wOf = (u) => u.isPlayer ? u.weapons[u.slot] : u.brain ? u.brain.weapon : u.weapon || 'm4';
function matchFields() {
  const m = G.match;
  return { time: r2(m.time), ts: m.teamScores, pts: m.points, wave: m.wave, round: m.round || 0, rem: m.remaining || 0, lives: m.lives, ws: m.waveState, nwa: r2(m.nextWaveAt || 0), rs: m.roundState, insta: r2(m.insta || 0), dbl: r2(m.doubleUntil || 0), kt: m.killsTotal, ggw: 0, ms: m.hook && m.hook.netState ? m.hook.netState() : undefined };
}
// DR-C10: assists are counted on the host; everyone gets the list once a second and with the end. A joiner earns its own XP
// when its number goes up (the first list after a start only sets it).
const assistList = () => G.units.filter((u) => u.assists).map((u) => [u.id, u.assists]);
function netAssists(list) {
  if (!Array.isArray(list)) return; // an older host
  for (const [id, n] of list) { const u = unitById(id); if (u) u.assists = n; }
  const P = G.player, n = P.assists || 0;
  if (S.asSeen !== null) for (let i = Math.min(n - S.asSeen, 12); i > 0; i--) award('assist', 'Assist');
  S.asSeen = n;
}
function hostUpdate(dt) {
  const m = G.match;
  if (S.aloneAt && G.now >= S.aloneAt && !m.ended && alone()) { aloneOver(); return; }
  for (const r of S.remotes) {
    const u = r.unit; if (!u) continue;
    if (u.alive) {
      const st = sample(r.buf, G.now - 0.05);
      if (st) {
        u.x = st.x; u.y = st.y; u.z = st.z; u.yaw = st.yaw; u.aimPitch = u.pitch = st.p; u.crouchT = st.c; u.moveSpeed = st.ms;
        u.crouch = !!(st.f & 2); u.prone = !!(st.f & 4); u.grounded = !!(st.f & 8); u.adsT = st.f & 32 ? 1 : 0; u.zoomIdx = st.f & 64 ? 1 : 0;
        u.h = u.prone ? (PHYS.proneH || 0.6) : u.crouch ? PHYS.crouchH : PHYS.standH;
        const w = WIDS[st.w] || 'm4'; if (w !== u.weapon) { u.weapon = w; setSoldierGun(u.soldier, w); }
        if (u.vehicle && st.v) vehHostApply(u, st.v, dt);
      }
      if (u.flashUntil > G.realTime) setFlash(u.soldier, 0.9); else if (u.protectUntil > G.now) setFlash(u.soldier, 0.35 + 0.25 * Math.sin(G.realTime * 18), 0x3a6aa8); else setFlash(u.soldier, 0);
    } else if (u.respawnAt > 0 && G.now >= u.respawnAt && !m.ended && G.state !== 'ended') spawnRemote(u, pickSpawn(u));
    animateSoldier(u.soldier, u, dt);
  }
  sendRoster(false);
  S.pgAcc += dt;
  if (S.pgAcc > 1) { // pings for the scoreboard
    S.pgAcc = 0; const p = [[G.player.id, 0]]; G.player.ping = 0;
    for (const r of S.remotes) if (r.unit) { r.unit.ping = Math.round(r.rtt * 1000); p.push([r.unit.id, r.unit.ping]); }
    bcast({ t: 'pg', p, as: assistList() });
  }
  S.snapAcc += dt;
  // above 8 players the host sends 20 snapshots a second instead of 30 (clients interpolate 120 ms instead of 100)
  const sdt = humanCount() > 8 ? 1 / 20 : SNAP_DT;
  if (S.snapAcc >= sdt) { S.snapAcc = Math.min(S.snapAcc - sdt, sdt); sendSnap(); }
}
function sendRoster(force) {
  const key = G.units.map((u) => `${u.id}:${u.team}:${u.soldier ? u.soldier.style : ''}`).join(',');
  if (!force && key === S.rosterKey) return;
  S.rosterKey = key;
  // DR-C25: the look goes along when somebody may not have it yet (a new unit, a new style, a newcomer = force), so the
  // rosters of a busy wave stay small
  const styleOf = (u) => (u.soldier ? u.soldier.style : G.match.mode === 'infection' && u.team === 1 ? 'infected' : 'soldier'); // the host has no soldier of their own: joiners must still see them infected
  const look = (u) => { const st = styleOf(u); if (!force && u.roStyle === st) return undefined; u.roStyle = st; return u.isPlayer ? lookFor(u.team, 0, G.match.mode, S.skin) : u.look || {}; };
  bcast({ t: 'ro', u: G.units.map((u) => ({ id: u.id, n: u.isPlayer ? S.name : nameOf(u), tm: u.team, l: look(u), w: wOf(u), hp: u.maxHealth, hu: u.isPlayer || u.remote ? 1 : 0, sy: styleOf(u) })) });
}
// vehicles in the snapshot: moving / crewed / changed ones every time, parked ones on keyframes only
function vehDelta(key) {
  const all = vehSnap(), out = []; S.lastVh = S.lastVh || {};
  for (const a of all) { const k = a.join(','); if (key || S.lastVh[a[0]] !== k || a[14] || a[15] || Math.abs(a[8]) > 0.05 || a[12] > 0.05) out.push(a); S.lastVh[a[0]] = k; }
  return out;
}
function wanted(V, u) {
  if (u === V || V.vehicle || !V.alive) return true;
  const dx = u.x - V.x, dz = u.z - V.z, d = Math.hypot(dx, dz);
  if (d < 30) return true;
  const fx = -Math.sin(V.yaw), fz = -Math.cos(V.yaw), c = (dx * fx + dz * fz) / (d || 1);
  return V.zoomIdx > 0 || V.adsT > 0.6 ? c > 0.5 : c > 0.2; // ~78 deg either side; scoped: a narrower cone but every distance
}
function sendSnap() {
  const us = [];
  for (const u of G.units) {
    const pitch = u.isPlayer ? u.pitch : u.aimPitch || 0;
    us.push([u.id, r2(u.x), r2(u.y), r2(u.z), r3(u.yaw), r3(pitch), r2(u.crouchT || 0), r2(u.moveSpeed || 0),
      (u.alive ? 1 : 0) | (u.crouch ? 2 : 0) | (u.prone ? 4 : 0) | (u.grounded ? 8 : 0) | (u.protectUntil > G.now ? 16 : 0) | ((u.isPlayer ? u.adsT > 0.6 : u.adsT > 0.6) ? 32 : 0) | ((u.zoomIdx || 0) > 0 ? 64 : 0) | (G.now - (u.lastSwipe || -9) < 0.12 ? 128 : 0),
      Math.max(0, Math.ceil(u.health)), u.kills, u.deaths, WIDS.indexOf(wOf(u)), u.vehicle ? 1 : 0]);
  }
  const w = G.world;
  const dr = (w.doors || []).map((d) => d.target), br = (w.barrelCols || []).map((c) => (c.dead ? 1 : 0)).join(''), pk = pickups.map((p) => (p.available ? 1 : 0)).join('');
  const key = (S.snapN = (S.snapN || 0) + 1) % 10 === 0, ws = dr.join(',') + '|' + br + '|' + pk, changed = key || ws !== S.lastWorld; S.lastWorld = ws; // world bits: on change + keyframes
  const mf = matchFields(), mk = JSON.stringify({ ...mf, time: 0 }), mSend = key || mk !== S.lastMf; S.lastMf = mk; // match state: on change + keyframes
  const snap = { t: 'sn', n: r3(G.now), u: us, m: mSend ? mf : undefined, dr: changed ? dr : undefined, br: changed ? br : undefined, pk: changed ? pk : undefined, vh: vehicles.length ? vehDelta(key) : undefined };
  // interest management: each player gets everyone near them, in their view cone (or anything while scoped) every
  // snapshot; units far away AND outside the view only every 3rd snapshot (10 Hz at 30 Hz); keyframes carry everyone
  const full = key || S.snapN % 3 === 0;
  for (const r of S.remotes) {
    if (!r.hello || (!r.unit && !(r.spec && !r.out))) continue;
    snap.sh = r.unit ? S.shots.filter((s) => s[0] !== r.unit.id) : S.shots;
    snap.u = full || !r.unit ? us : us.filter((a, i) => wanted(r.unit, G.units[i]));
    r.link.sendFast(snap);
  }
  S.shots = [];
}

// interpolation buffer sample at time t (entries have .n)
function sample(buf, t) {
  if (!buf.length) return null;
  if (t <= buf[0].n) return buf[0];
  for (let i = buf.length - 1; i >= 0; i--) {
    const a = buf[i];
    if (a.n <= t) {
      const b = buf[i + 1]; if (!b) return a;
      const k = (t - a.n) / Math.max(1e-4, b.n - a.n);
      let dy = b.yaw - a.yaw; dy -= Math.round(dy / (Math.PI * 2)) * Math.PI * 2;
      return { ...b, x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k, yaw: a.yaw + dy * k, p: a.p + (b.p - a.p) * k, c: a.c + (b.c - a.c) * k, ms: a.ms + (b.ms - a.ms) * k };
    }
  }
  return buf[buf.length - 1];
}

// ---------------- client side ----------------
function clearProxies() {
  for (const u of S.proxies.values()) { disposeSoldier(u.soldier); const i = G.units.indexOf(u); if (i >= 0) G.units.splice(i, 1); }
  S.proxies.clear();
}
function syncRoster(list) {
  const seen = new Set();
  for (const o of list) {
    seen.add(o.id);
    if (o.id === S.uid || S.proxies.has(o.id)) { const p = S.proxies.get(o.id); if (p) { setName(p, o.n); p.team = o.tm; if (o.sy && p.soldier && p.soldier.style !== o.sy) restyleSoldier(p.soldier, o.sy, (o.l || {}).accent); } else if (o.id === S.uid && G.player) G.player.team = o.tm; continue; }
    const l = o.l || {}, st = o.sy || l.style || 'soldier'; // DR-C25: sy is their style right now
    const u = makeUnit({ name: o.n, team: o.tm, maxHealth: o.hp, health: o.hp, proxy: true, hid: o.id, human: !!o.hu });
    u.look = l; u.weapon = o.w; u.buf = [];
    u.soldier = makeSoldier({ ...l, accent: hud.armband(o.tm, l.accent), weapon: st === 'zombie' ? 'none' : o.w, style: st, noHelmet: l.noHelmet || st !== 'soldier' });
    u.soldier.root.visible = false;
    S.proxies.set(o.id, u); G.units.push(u);
  }
  for (const [id, u] of S.proxies) if (!seen.has(id)) { disposeSoldier(u.soldier); S.proxies.delete(id); const i = G.units.indexOf(u); if (i >= 0) G.units.splice(i, 1); }
}
function onSnap(m) {
  const lt = now(), off = m.n - lt;
  if (!S.haveClock || Math.abs(off - S.offset) > 0.5) {
    if (S.haveClock) shiftTimers(G.player, off - S.offset); // MP-5: the host's clock jumped (its tab was hidden): our timers keep their time left
    S.offset = off; S.haveClock = true;
  }
  else S.offset = off > S.offset ? S.offset + (off - S.offset) * 0.1 : S.offset + (off - S.offset) * 0.02; // late packets don't drag the clock back
  if (m.m) applyMatch(m.m);
  for (const a of m.u) {
    const [id, x, y, z, yaw, p, c, ms, f, hp, k, d, wi] = a;
    if (id === S.uid) { const P = G.player; if (P.alive && f & 1) P.health = num(hp); P.kills = num(k); P.deaths = num(d); continue; } // DR-D1: numbers only (the score boards print them)
    const u = S.proxies.get(id); if (!u) continue;
    if (f & 128 && G.now - (u.lastSwipe || -9) > 0.3) { u.lastSwipe = G.now; if (u.soldier) swipe(u.soldier); } // zombie claw swipe
    u.kills = num(k); u.deaths = num(d); u.health = num(hp); u.protectUntil = f & 16 ? G.now + 0.2 : 0; u.adsT = f & 32 ? 1 : 0; u.zoomIdx = f & 64 ? 1 : 0;
    u.buf.push({ n: m.n, x, y, z, yaw, p, c, ms, f, w: wi });
    if (u.buf.length > 30) u.buf.shift();
    if (!(f & 1) && u.alive) proxyDie(u, null);
  }
  if (m.sh) for (const s of m.sh) replayShot(s, null);
  if (m.vh) vehApplySnap(m.n, m.vh, unitById);
  const w = G.world;
  if (w.doors && m.dr) m.dr.forEach((t, i) => { const dd = w.doors[i]; if (dd && dd.target !== t) toggleDoor(dd, t > 0.5); });
  if (w.barrelCols && m.br) for (let i = 0; i < m.br.length; i++) { const c = w.barrelCols[i]; if (c && m.br[i] === '1' && !c.dead) killBarrel(c); }
  if (m.pk) for (let i = 0; i < m.pk.length && i < pickups.length; i++) { const on = m.pk[i] === '1', pk = pickups[i]; if (pk.available !== on) { pk.available = on; pk.g.visible = on; } }
}
function applyMatch(f) {
  const m = G.match; if (!m || !f) return;
  const ts = Array.isArray(f.ts) ? f.ts : []; // DR-D1: numbers only (the HUD and the score boards print them)
  if (f.ms && m.hook && m.hook.netApply) m.hook.netApply(f.ms, (id) => (id === S.uid ? G.player : S.proxies.get(id)), [num(ts[0]), num(ts[1])]); // last one: the new team scores (m.teamScores still has the old ones)
  m.time = num(f.time); m.teamScores = [num(ts[0]), num(ts[1])]; m.points = num(f.pts); m.wave = num(f.wave); m.round = num(f.round); m.remaining = num(f.rem); m.lives = Math.min(99, num(f.lives)); // DR-D10: the HUD draws one icon per life
  m.waveState = f.ws; if (Number.isFinite(f.nwa)) m.nextWaveAt = f.nwa; m.roundState = f.rs; m.insta = num(f.insta); m.doubleUntil = num(f.dbl); m.killsTotal = num(f.kt);
  const key = JSON.stringify([m.teamScores, m.points, m.wave, m.round, m.remaining, m.lives, m.insta > G.now, m.doubleUntil > G.now]);
  if (key !== S.mstr) { S.mstr = key; hud.scoreChanged(); }
}
function proxyDie(u, killer) {
  u.alive = false; u.health = 0;
  let front = true;
  if (killer) { const dx = killer.x - u.x, dz = killer.z - u.z; front = (-Math.sin(u.yaw) * dx - Math.cos(u.yaw) * dz) >= 0; }
  if (u.soldier.deathT < 0) startDeath(u.soldier, front);
  setFlash(u.soldier, 0);
}
function clientUpdate(dt) {
  const t = now();
  if (S.haveClock) G.now = t + S.offset;
  if (S.hostPaused && G.realTime > (S.pauseHintT || 0)) { S.pauseHintT = G.realTime + 2; hud.hint('Host paused', 'The host switched away from the game, so the match is frozen until they come back.', 3); } // MP-5
  const rt = G.now - (S.proxies.size + 1 > 8 ? 0.12 : INTERP); // big rooms: 20 Hz snapshots, a little more buffer
  for (const u of S.proxies.values()) {
    const st = sample(u.buf, rt);
    if (st) {
      const alive = !!(st.f & 1);
      if (alive && !u.alive) { // respawned
        u.alive = true; u.health = u.maxHealth; const s = u.soldier; s.deathT = -1; s.root.visible = true; s.pose.rotation.set(0, 0, 0);
      }
      if (!u.soldier.root.visible && alive) u.soldier.root.visible = true;
      if (u.alive) {
        u.x = st.x; u.y = st.y; u.z = st.z; u.yaw = st.yaw; u.aimPitch = st.p; u.crouchT = st.c; u.moveSpeed = st.ms;
        u.crouch = !!(st.f & 2); u.prone = !!(st.f & 4); u.grounded = !!(st.f & 8); u.adsT = st.f & 32 ? 1 : 0; u.zoomIdx = st.f & 64 ? 1 : 0;
        u.h = u.prone ? (PHYS.proneH || 0.6) : u.crouch ? PHYS.crouchH : PHYS.standH;
        const w = WIDS[st.w]; if (w && w !== u.weapon && u.soldier.style !== 'zombie') { u.weapon = w; setSoldierGun(u.soldier, w); }
      }
      // keep buffer short
      while (u.buf.length > 2 && u.buf[1].n < rt - 0.5) u.buf.shift();
    }
    if (u.flashUntil > G.realTime) setFlash(u.soldier, 0.9); else if (u.alive && u.protectUntil > G.now) setFlash(u.soldier, 0.35 + 0.25 * Math.sin(G.realTime * 18), 0x3a6aa8); else if (u.alive) setFlash(u.soldier, 0);
    animateSoldier(u.soldier, u, dt);
  }
  // our state to the host
  S.sendAcc += dt;
  const P = G.player;
  if (S.sendAcc >= SNAP_DT && P && P.alive) {
    S.sendAcc = Math.min(S.sendAcc - SNAP_DT, SNAP_DT);
    S.link.sendFast({ t: 'st', q: S.seq, n: r3(G.now), x: r2(P.x), y: r2(P.y), z: r2(P.z), yaw: r3(P.yaw), p: r3(P.pitch), c: r2(P.crouchT || 0), ms: r2(P.moveSpeed || 0),
      f: (P.crouch ? 2 : 0) | (P.prone ? 4 : 0) | (P.grounded ? 8 : 0) | (P.adsT > 0.6 ? 32 : 0) | ((P.zoomIdx || 0) > 0 ? 64 : 0), w: WIDS.indexOf(P.weapons[P.slot]), v: P.vehicle ? vehLocal() : undefined });
  }
  S.pingAcc += dt;
  if (S.pingAcc > 1) { S.pingAcc = 0; S.link.send({ t: 'pi', c: now() }); }
}
export const pingMs = () => Math.round((S.host ? Math.max(0, ...S.remotes.map((r) => r.rtt)) : S.rtt) * 1000);
Object.assign(S, { remoteTeams, makeRemoteUnits, spawnRemote, hostEnded, vehInterp, vehRequest, dropped: {} });
