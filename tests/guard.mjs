// Host-side checks on joiner messages, in node (no browser): src/net/guard.js. node tests/guard.mjs
//  - MP-11 (Duet find pass, 2026-12): 'self' can't heal or be text; 'hit' no more than the weapon can do; grenades and
//    rockets counted per life, near the thrower, not faster than they can be thrown / fired; 'vdm' one bullet's worth at
//    the gun's rate; 'sh' always the sender's own unit; 'drop' only the old gun, once, after a floor pickup; Zombies
//    half price only for guns the host gave (source check of modes.js)
//  - MP-12: joiner ids and indexes are range-checked (whole numbers inside the list) and names must be the table's own
//    keys, so "__proto__" can't reach Array.prototype / Object.prototype (door, barrel, Zombies buy, hit, state)
// The same bad messages sent from a real joiner page: tests/mpguard.mjs (browser).
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { WEAPONS, GRENADE } from '../src/core/config.js';
import * as N from '../src/net/guard.js';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const fails = [], out = {};
const check = (n, ok, info) => { out[n] = ok ? 'ok' : 'FAIL ' + JSON.stringify(info); if (!ok) fails.push(n); };
const unit = (o) => { const u = { id: 7, x: 10, y: 0, z: 20, alive: true, weapon: 'm4', vehicle: null, ...o }; N.newLife(u); return u; };

// 'self'
check('MP-11 self: a real fall counts', N.selfDamage(12.5) === 12.5 && N.selfDamage(5000) === 999);
check('MP-11 self: negative (a heal), zero, text, NaN, Infinity ignored', [-500, 0, '50', NaN, Infinity, null, undefined, {}].every((a) => N.selfDamage(a) === null));

// 'hit'
check('MP-11 hit: an M4 headshot is fine', N.hitOk('m4', 28 * 2.1, 'tdm') && N.hitOk('m4', 20, 'tdm'));
check('MP-11 hit: 1000 with an M4 is refused', !N.hitOk('m4', 1000, 'tdm') && !N.hitOk('m4', 28 * 2.1 + 1, 'tdm'));
check('MP-11 hit: knife backstab 200 ok, 999 only in Infection', N.hitOk('knife', 200, 'tdm') && !N.hitOk('knife', 999, 'tdm') && N.hitOk('knife', 999, 'infection'));
check('MP-11 hit: every gun\'s own best hit passes', Object.keys(WEAPONS).every((id) => WEAPONS[id].melee || N.hitOk(id, Math.round(WEAPONS[id].damage * Math.max(1, WEAPONS[id].headMul || 1) * 100) / 100, 'tdm')));
check('MP-11 hit: unknown weapon, text or negative refused', !N.hitOk('nuke', 10, 'tdm') && !N.hitOk('__proto__', 10, 'tdm') && !N.hitOk('m4', '20', 'tdm') && !N.hitOk('m4', -5, 'tdm'));

// grenades
{
  const u = unit(); const g = (t, o) => N.spawnOk(u, { t: 'gr', a: [u.x, 1.5, u.z, 10, 5, 0, 2.5], k: 'frag', ...o }, t, false);
  const got = [g(0), g(0.5), g(1.0), g(1.6)];
  check(`MP-11 gr: ${GRENADE.perLife}+1 grenades a life, then refused`, got.join() === 'true,true,true,false', got);
  N.hostGave(u, { t: 'pk', k: 'ammo' });
  check('MP-11 gr: an ammo pickup from the host gives one more', g(3) === true && g(4) === false);
  N.newLife(u); check('MP-11 gr: a new life starts again', g(10) === true);
  const v = unit();
  const spam = []; for (let i = 0; i < 10; i++) spam.push(N.spawnOk(v, { t: 'gr', a: [v.x, 1.5, v.z, 10, 5, 0, 2.5] }, 50, true));
  check('MP-11 gr: infinite ammo still can\'t throw 10 at once', spam.filter(Boolean).length === 2, spam);
  const far = unit(); check('MP-11 gr: far from the thrower refused', !N.spawnOk(far, { t: 'gr', a: [far.x + 30, 1.5, far.z, 10, 5, 0, 2.5] }, 0, false));
  check('MP-11 gr: junk refused (text, NaN, short, odd kind, crazy speed)', [{ a: 'x' }, { a: [1, 2] }, { a: [far.x, 1, far.z, NaN, 0, 0, 2] }, { a: [far.x, 1, far.z, 1, 0, 0, 2], k: 'nuke' }, { a: [far.x, 1, far.z, 900, 0, 0, 2] }].every((m) => !N.spawnOk(far, { t: 'gr', ...m }, 0, false)));
}
// rockets
{
  const u = unit({ weapon: 'rpg' }); const rk = (t) => N.spawnOk(u, { t: 'rk', a: [u.x, 1.5, u.z, 0, 0, 1, 55, 0] }, t, false);
  const full = WEAPONS.rpg.mag + Math.ceil(WEAPONS.rpg.reserve * 1.5); let ok = 0; for (let i = 0; i < 20; i++) if (rk(i * 4)) ok++;
  check(`MP-11 rk: one launcher's worth a life (${full})`, ok === full, ok);
  N.hostGave(u, { t: 'resupply', g: 2 }); check('MP-11 rk: a resupply from the host allows another load', rk(200) === true);
  const m4 = unit(); check('MP-11 rk: not holding a launcher: refused', !N.spawnOk(m4, { t: 'rk', a: [m4.x, 1.5, m4.z, 0, 0, 1, 55, 0] }, 0, false));
  const gl = unit({ weapon: 'gl' }); const fast = [0, 0.1, 0.2, 0.3].map((t) => N.spawnOk(gl, { t: 'rk', a: [gl.x, 1.5, gl.z, 0, 0, 1, 36, 1] }, t, true));
  check('MP-11 rk: not faster than the launcher fires', fast.filter(Boolean).length === 2, fast);
  check('MP-11 rk: a rocket at 1000 m/s refused', !N.spawnOk(unit({ weapon: 'rpg' }), { t: 'rk', a: [10, 1.5, 20, 0, 0, 1, 1000, 0] }, 0, false));
}
// 'vdm'
{
  const u = unit(); let total = 0; for (let i = 0; i < 100; i++) total += N.vehHitOk(u, 400, i * 0.001);
  check('MP-11 vdm: 100 messages of 400 at once do little (rate + one bullet\'s worth)', total <= 5 * 28 * 3, total);
  const w = unit({ weapon: 'm249' }); let got = 0; for (let t = 0; t < 1; t += WEAPONS.m249.rate) got += N.vehHitOk(w, 13, 5 + t) > 0 ? 1 : 0;
  check('MP-11 vdm: an LMG\'s real fire rate gets through', got >= Math.floor(1 / WEAPONS.m249.rate), got);
  const s = unit({ weapon: 'spas12' }); let p = 0; for (let i = 0; i < 8; i++) p += N.vehHitOk(s, 6, 9) > 0 ? 1 : 0;
  check('MP-11 vdm: a shotgun\'s pellets in one blast get through', p === 8, p);
  check('MP-11 vdm: text / negative ignored', N.vehHitOk(unit(), '400', 0) === 0 && N.vehHitOk(unit(), -50, 0) === 0);
}
// 'sh'
{
  const u = unit(); const s = N.shotFrom(u, [3, 0, 10.2, 1.5, 20.1, 50, 1, 60]);
  check('MP-11 sh: the shooter is always the sender\'s own unit', s && s[0] === 7 && s[1] === 0 && s.length === 8, s);
  check('MP-11 sh: shots starting far away, or junk, ignored', N.shotFrom(u, [7, 0, 90, 1, 90, 1, 1, 1]) === null && N.shotFrom(u, 'x') === null && N.shotFrom(u, [7, 0, NaN, 1, 1, 1, 1, 1]) === null);
}
// 'drop'
{
  const u = unit(); N.seen(u, 'm4');
  check('MP-11 drop: nothing taken from the floor: refused', N.dropOk(u, 'm4', { mag: 30, res: 90 }, 1) === null);
  N.tookGun(u, 10);
  const a = N.dropOk(u, 'm4', { mag: 30, res: 90 }, 10.2);
  check('MP-11 drop: the old gun after a pickup drops, once', a && a.mag === 30 && a.res === 90 && N.dropOk(u, 'm4', { mag: 30, res: 90 }, 10.3) === null, a);
  N.tookGun(u, 20); check('MP-11 drop: an RPG they never held: refused', N.dropOk(u, 'rpg', { mag: 1, res: 4 }, 20.1) === null);
  N.tookGun(u, 30); const big = N.dropOk(u, 'usp', { mag: 9999, res: -5 }, 30.1);
  check('MP-11 drop: ammo kept within what the gun carries', big && big.mag <= Math.ceil(WEAPONS.usp.mag * 1.5) && big.res === 0, big);
  N.tookGun(u, 40); check('MP-11 drop: a knife, or late (5 s+), refused', N.dropOk(u, 'knife', null, 40.1) === null && N.dropOk(u, 'm4', null, 46) === null);
  const r = unit(); N.seen(r, 'rpg'); N.tookGun(r, 1); check('MP-11 drop: an RPG they held this life drops', N.dropOk(r, 'rpg', { mag: 1, res: 2 }, 1.5) !== null);
}
// Zombies 'buy': the price comes from what the host gave, not the joiner's list
{
  const src = fs.readFileSync(path.join(HERE, '../src/game/modes.js'), 'utf8'), nb = src.slice(src.indexOf('  netBuy(u, idx, have) {'), src.indexOf('  // multiplayer client: the host'));
  check('MP-11 buy: half price from the host\'s own record', /cost = [^;]*got\.has\(s\.id\) \? Math\.round\(s\.cost \/ 2\)/.test(nb) && !/have\.includes\(s\.id\) \? Math\.round/.test(nb), nb.slice(0, 300));
  check('MP-11 buy: wall and box guns are recorded', /got\.add\(s\.id\)/.test(nb) && /zGot\(boxRoll\.u\)\.add\(boxRoll\.id\)/.test(src));
}
// net.js / netveh.js call the checks
{
  const net = fs.readFileSync(path.join(HERE, '../src/net/net.js'), 'utf8'), veh = fs.readFileSync(path.join(HERE, '../src/net/netveh.js'), 'utf8');
  check('MP-11 handlers use the checks', ['selfDamage(m.a)', 'hitOk(m.w, m.a', 'shotFrom(u, m.s)', 'spawnOk(u, m, now()', 'm.o = u.id; replaySpawn(m, u)', 'dropOk(u, m.id, m.ammo', 'newLife(u)', 'tookGun(u, now())', 'hostGave(u, msg)'].every((k) => net.includes(k)) && veh.includes('vehHitOk(u, m.a'));
}

// MP-12
{
  const list = ['a', 'b', 'c'];
  check('MP-12 isIdx: 0..length-1 only', N.isIdx(0, list) && N.isIdx(2, list) && ![3, -1, 1.5, '1', '__proto__', 'length', null, undefined, NaN].some((i) => N.isIdx(i, list)));
  check('MP-12 isIdx: no list, nothing', !N.isIdx(0, undefined) && !N.isIdx(0, null));
  check('MP-12 the old lookup was the hole', !!list['__proto__'] && !N.isIdx('__proto__', list)); // [].__proto__ is Array.prototype (truthy)
  check('MP-12 own: own keys only', N.own(WEAPONS, 'm4') && !['__proto__', 'toString', 'constructor', 'hasOwnProperty', 5, null].some((k) => N.own(WEAPONS, k)));
  check('MP-12 strs: a list of names, nothing else', JSON.stringify(N.strs(['m4', 5, null, 'usp'])) === '["m4","usp"]' && N.strs('m4ak47').length === 0 && N.strs({ length: 3 }).length === 0 && N.strs(Array(500).fill('x')).length === 64);
  check('MP-11 hit with "__proto__" refused', !N.hitOk('__proto__', 5, 'tdm') && !N.hitOk('constructor', 5, 'tdm'));
  const u = unit(); N.tookGun(u, 1); check('MP-12 drop "__proto__" refused', N.dropOk(u, '__proto__', null, 1.1) === null);
  const net = fs.readFileSync(path.join(HERE, '../src/net/net.js'), 'utf8'), modes = fs.readFileSync(path.join(HERE, '../src/game/modes.js'), 'utf8');
  check('MP-12 handlers: door, barrel, buy, hit, state', ["isIdx(m.i, G.world.doors)", "isIdx(m.i, G.world.barrelCols)", "strs(m.have)", "own(WEAPONS, m.w)", "if (!isIdx(m.w, WIDS)) m.w = -1"].every((k) => net.includes(k))
    && !/G\.world\.doors\[m\.i\]; if/.test(net) && !/\(G\.world\.barrelCols \|\| \[\]\)\[m\.i\]/.test(net), '');
  check('MP-12 Zombies buy: station index range-checked', /const s = isIdx\(idx, stations\) \? stations\[idx\] : null/.test(modes));
}

// deep review 2026-12 (DR-D*): odd values in the 30-a-second messages, and the pace of hits. In real pages: tests/review-messages.mjs
{
  const d = [3, 10.5, 0, -20, 1, 0, 0, 12, 0.2, 0, 0, 0];
  check('DR-D2 driving: a driver\'s 12 numbers and a gunner\'s 3 pass', N.driveOk(d) && N.driveOk([3, 0.5, -0.1]));
  check('DR-D2 driving: text, missing, endless or huge numbers, a wrong length refused', [undefined, 'x', [], d.slice(0, 7), [...d, 1], ['x', 0, null], ...['x', null, NaN, Infinity, 1e300, {}].map((v) => d.map((n, i) => (i === 5 ? v : n)))].every((a) => !N.driveOk(a)));
  const st = { t: 'st', q: 1, n: 30.5, x: 1, y: 0, z: -3, yaw: 2, p: 0.1, c: 0, ms: 6, f: 8, w: 0 };
  check('DR-D5 position: a real one passes', N.stateOk(st));
  check('DR-D5 position: text, missing, endless or huge numbers refused', ['n', 'x', 'y', 'z', 'yaw', 'p', 'c', 'ms', 'f'].every((k) => ['a', null, undefined, NaN, Infinity, {}].every((v) => !N.stateOk({ ...st, [k]: v }))) && !N.stateOk({ ...st, x: 1e300 }));
}

console.log(JSON.stringify(out, null, 1));
console.log(fails.length ? 'FAIL ' + fails.join(', ') : 'ALL OK guard');
process.exit(fails.length ? 1 : 0);
