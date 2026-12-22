// Host-side checks on what joiners send (Duet find pass, 2026-12: MP-11). The host owns everything with consequences
// (CLAUDE.md), so a joiner's message is a request: these say whether it's believable. Pure functions on plain data, so
// node can test them (tests/guard.mjs); net.js, netveh.js and modes.js call them. `t` is the host's clock in seconds.
import { WEAPONS, GRENADE, NET_LIMITS } from '../core/config.js';

const weapon = (id) => (typeof id === 'string' && Object.hasOwn(WEAPONS, id) ? WEAPONS[id] : null);
const fin = (a, n) => Array.isArray(a) && a.length >= n && a.slice(0, n).every(Number.isFinite);

// 'self' (fall damage the joiner took): a real amount, at most 999; anything else (text, NaN, negative = a heal) is null
export const selfDamage = (a) => (typeof a === 'number' && a > 0 && a < Infinity ? Math.min(999, a) : null);

// the most one hit with a weapon can do (one pellet; headshot multiplier; knife backstab; Infection knife kills)
export function hitMax(wid, mode) {
  const w = weapon(wid); if (!w) return 0;
  if (w.melee) return mode === 'infection' ? 999 : Math.max(w.damage, w.heavyDamage || 0, w.backstab || 0);
  return w.damage * Math.max(1, w.headMul || 1, w.legMul || 1) + 0.01; // + rounding (claims are sent to 2 decimals)
}

// token bucket: `perSec` on average, at most `burst` at once. b is a little state object kept by the caller.
export function rate(b, t, perSec, burst, cost = 1) {
  b.tk = Math.min(burst, (b.tk ?? burst) + Math.max(0, t - (b.t ?? t)) * perSec); b.t = t;
  if (b.tk < cost) return false;
  b.tk -= cost; return true;
}

// Per life: what a joiner may throw / fire. It starts with GRENADE.perLife (+1 for the Grenadier belt) and one load of
// launcher ammo; every top-up the host sends (ammo pickup, care-package refill, wave resupply, a gun handed over) adds to
// it. Infinite-ammo rules (Sandbox) skip the counting; the rate and distance checks still apply.
export function newLife(u) { u.ng = { g: 0, gMax: GRENADE.perLife + 1, r: 0, loads: 1, seen: new Set(), b: {}, drop: 0, clay: 0 }; return u.ng; }
const ng = (u) => u.ng || newLife(u);
export function hostGave(u, msg) {
  const s = ng(u);
  if (msg.t === 'pk' && msg.k === 'ammo') { s.gMax += 1; s.loads++; }
  else if (msg.t === 'gift' && msg.r === 'refill') { s.gMax += 2; s.loads++; }
  else if (msg.t === 'resupply') { s.gMax += Math.min(3, +msg.g || 2); s.loads++; }
  else if (msg.t === 'give') { s.loads++; if (msg.id) (u.given || (u.given = new Set())).add(msg.id); } // given: kept for the whole match (DR-D6)
}
const NADES = ['frag', 'flash', 'smoke', 'sticky'];
const full = (w) => w.mag + Math.ceil(w.reserve * 1.5); // a full launcher with the Bandolier belt
// 'gr' / 'rk' from a joiner: a = [x, y, z, vx|dx, vy|dy, vz|dz, fuse|speed, gl?]. True when the host should replay it.
export function spawnOk(u, m, t, inf) {
  const a = m.a, s = ng(u);
  if (!fin(a, 7)) return false;
  if (Math.hypot(a[0] - u.x, a[2] - u.z) > 4 || Math.abs(a[1] - u.y) > 4) return false; // starts at the thrower's hand / muzzle
  if (m.t === 'gr') {
    if (m.k !== undefined && !NADES.includes(m.k)) return false;
    if (Math.hypot(a[3], a[4], a[5]) > 40 || a[6] < 0 || a[6] > GRENADE.fuse + 1) return false;
    if (!rate(s.b.g || (s.b.g = {}), t, 1.5, 2)) return false;
    if (!inf && s.g >= s.gMax) return false;
    s.g++; return true;
  }
  if (m.t !== 'rk') return false;
  const kind = a[7] ? 'gl' : 'rpg';
  if (u.weapon !== kind || !(a[6] > 0 && a[6] <= 60)) return false; // the launcher in their hands (from their state stream)
  if (!rate(s.b[kind] || (s.b[kind] = {}), t, 1 / WEAPONS[kind].rate * 1.3, 2)) return false; // per launcher: own cooldowns
  if (!inf && s.r >= s.loads * full(WEAPONS[kind])) return false;
  s.r++; return true;
}

// DR-D2: a joiner's driving data, sent with its position: [vid + 11 numbers] from the driver, [vid, gun yaw, gun pitch] from
// the gunner. One value that isn't a real number would stay in the vehicle for the rest of the match (and engine sound
// throws on it every frame, so the host's picture stopped). Honest values are far below the limit.
const near = (a, max) => a.every((v) => Number.isFinite(v) && Math.abs(v) < max);
export const driveOk = (a) => Array.isArray(a) && (a.length === 12 || a.length === 3) && near(a, 1e5);

// DR-D5: 'st' (a joiner's position, 30 times a second). Text or a missing number made every distance NaN, which no
// "too far? then refuse" check catches: that soldier couldn't be hit and could reach everything.
export const stateOk = (m) => Number.isFinite(m.n) && near([m.x, m.y, m.z], 1e4) && near([m.yaw, m.p, m.c, m.ms, m.f], 1e6);

// DR-D9: 'clay' (a joiner sets a claymore down): real numbers, at their feet, and no more than a life's worth
export function clayOk(u, p) { const s = ng(u); if (!fin(p, 4) || Math.hypot(p[0] - u.x, p[2] - u.z) >= 4 || s.clay >= NET_LIMITS.clays) return false; s.clay++; return true; }

// DR-D8: what the host passes on is built fresh from the checked fields, never the joiner's own message with its extras
export const spawnMsg = (m) => (m.t === 'gr' ? { t: 'gr', a: m.a.slice(0, 7), k: m.k } : { t: 'rk', a: [...m.a.slice(0, 7), m.a[7] ? 1 : 0] });

// 'hit' (a joiner's bullet / knife hit on someone): claimed damage within what that weapon can do
export const hitOk = (wid, a, mode) => typeof a === 'number' && a > 0 && a <= hitMax(wid, mode);

// DR-D6: hits had a size limit but no pace. The bucket holds seconds of firing, and each hit costs what it takes the gun:
// the time between two shots over the most hits one shot can make:
// its pellets, or everyone in line for the rail gun (up to 16, ballistics.js; every other bullet stops in the first body).
// Launchers never claim a hit (the host runs their blast). `quiet`: how long the line was silent just before (below).
export const hitCost = (wid) => { if (wid === 'roadkill') return NET_LIMITS.roadkill; const w = weapon(wid); return !w || w.projectile ? Infinity : w.rate / (w.pen === 'rail' ? 16 : w.pellets || 1); };
// Each gun has its own cooldown (player.js nextFire), so each has its own bucket. Another one holds all guns together: while
// one cools down another can fire, but every switch takes the draw time, so honest play never needs more than NET_LIMITS.guns
// guns' worth of time at once.
export function hitPaced(u, wid, t, quiet = 0) {
  const h = ng(u).b, c = hitCost(wid), g = NET_LIMITS.guns, k = 'h:' + wid; if (c === Infinity) return false;
  return rate(h[k] || (h[k] = {}), t, NET_LIMITS.hitAvg, NET_LIMITS.hitBurst + quiet, c) && rate(h.h || (h.h = {}), t, NET_LIMITS.hitAvg * g, (NET_LIMITS.hitBurst + quiet) * g, c);
}
// A joiner's ordered messages come at least once a second (pings). After a hiccup, theirs or the host's, everything held
// up arrives in one bunch: remember how long the silence was, for the 5 s after it. q is a little state object per link.
export function heard(q, t) { if (t - (q.t ?? t) > 1.5) { q.gap = Math.min(60, t - q.t); q.at = t; } q.t = t; }
export const quietFor = (q, t) => (q.gap && t - q.at < 5 ? q.gap : 0);
// The rail gun is never in a loadout: outside the range (which has a rack) you hold one only after the host handed you one
// from the floor, so this can't refuse an honest shot. Other guns aren't checked: the hit can arrive before the switch does.
export const railOk = (u, wid, rack) => wid !== 'rail' || !!rack || !!(u.given && u.given.has(wid));

// 'vdm' (a joiner's bullet hit on a vehicle): at most one bullet's worth (x3: tail rotor), no faster than the gun fires
// room: seconds of non-stop fire that may arrive in one bunch after a hiccup (netveh.js: NET_LIMITS.vehBurst + the silence)
export function vehHitOk(u, a, t, room = 0) {
  if (typeof a !== 'number' || !(a > 0)) return 0;
  const ws = [weapon(u.weapon) || WEAPONS.m4].concat(u.vehicle ? [WEAPONS.m2] : []); // in a vehicle: maybe the mounted gun
  const per = Math.max(...ws.map((w) => (w.pellets || 1) / w.rate)), pel = Math.max(...ws.map((w) => w.pellets || 1)), most = Math.max(...ws.map((w) => w.damage));
  const s = ng(u); if (!rate(s.b.v || (s.b.v = {}), t, per * 1.3 + 1, pel + 2 + per * room)) return 0;
  return Math.min(a, most * 3, 400);
}

// 'sh' (a joiner's shot, for tracers and the kill cam): 8 finite numbers starting near the sender. The joiner names
// itself by its own page's id, which means nothing here, so the host stamps the sender's unit (never another unit).
export function shotFrom(u, s) {
  if (!fin(s, 8) || Math.hypot(s[2] - u.x, s[4] - u.z) > 8) return null;
  return [u.id, ...s.slice(1, 8)];
}

// 'drop': the joiner's old gun falls when it takes one from the floor. Only right after the host handed one over
// (one drop per pickup), never a knife, a power weapon (RPG, launcher, rail) only if they were seen holding it this
// life, and the ammo within what that gun can carry. Returns the ammo to drop with, or null.
export function seen(u, wid) { if (weapon(wid)) ng(u).seen.add(wid); }
export function tookGun(u, t) { ng(u).drop = t; }
export function dropOk(u, id, ammo, t) {
  const s = ng(u), w = weapon(id);
  if (!w || w.melee || !s.drop || t - s.drop > 5) return null;
  if (w.power && !s.seen.has(id)) return null;
  s.drop = 0;
  const n = (v, max) => (Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : max);
  return ammo && typeof ammo === 'object' ? { mag: n(ammo.mag, Math.ceil(w.mag * 1.5)), res: n(ammo.res, Math.ceil(w.reserve * 1.5)) } : undefined;
}

// MP-12: ids and indexes from joiners. An index must be a whole number inside the list (so "__proto__", "length", -1
// or 1.5 find nothing), and a name must be the table's own key (Object.hasOwn), never something inherited.
export const isIdx = (i, list) => Number.isInteger(i) && i >= 0 && !!list && i < list.length;
export const own = (table, k) => typeof k === 'string' && !!table && Object.hasOwn(table, k);
// DR-D1: what the host sends a joiner is shown on the page and saved in Career, so it is made the right type once, where
// it arrives (net.js). An honest host sends real numbers (null for a clock that isn't running), so nothing changes for it.
export const num = (v) => (Number.isFinite(v) ? v : 0);
export const lobbyList = (p) => (Array.isArray(p) ? p.filter((x) => x && typeof x === 'object').map((x) => ({ ...x, ping: num(x.ping) })) : []);
export const strs = (a, n = 64) => (Array.isArray(a) ? a.filter((x) => typeof x === 'string').slice(0, n) : []);
