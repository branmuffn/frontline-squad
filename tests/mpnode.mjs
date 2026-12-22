// Multiplayer session rules that need no browser (Duet find pass, 2026-12), node only: node tests/mpnode.mjs
// MP-2: host migration puts computers before phones in the succession list, and a phone that takes over gets the phone
// host bot cap.
// MP-5: when the host's clock jumps (its tab was hidden), a joiner's own timers move with it and keep their time left.
// MP-15: snapshots carry health, kills and deaths past 255 (they stopped at 255 on joiners).
import { succOrder, phoneBotCap, shiftTimers, CLOCK_KEYS } from '../src/net/rules.js';
import { encodeSn, decode } from '../src/net/codec.js';
import fs from 'fs';
const fails = [], out = {};
const check = (n, ok, info) => { out[n] = ok ? 'ok' : 'FAIL ' + JSON.stringify(info); if (!ok) fails.push(n); };

// MP-2: succession order
{
  const o = succOrder([{ name: 'PHONE1', slot: 1, dev: 'phone' }, { name: 'PC2', slot: 2, dev: 'pc' }, { name: 'OLD', slot: 3, dev: '' }, { name: 'PHONE4', slot: 4, dev: 'phone' }]);
  check('MP-2: computers take over before phones, then by join order', o.join() === 'PC2,OLD,PHONE1,PHONE4', o);
  const p = succOrder([{ name: 'B', slot: 5, dev: 'phone' }, { name: 'A', slot: 2, dev: 'phone' }]);
  check('MP-2: only phones left: the first to join is first in line', p.join() === 'A,B', p);
  const list = [{ name: 'X', slot: 2, dev: 'pc' }, { name: 'Y', slot: 1, dev: 'phone' }]; succOrder(list);
  check('MP-2: the remotes list itself is not reordered', list[0].name === 'X', list);
}
// MP-2: phone host bot cap (the same rule as opening a room on a phone)
{
  check('MP-2: 9 FFA bots become 3 on a phone host', phoneBotCap({ mode: 'ffa', count: 9 }) === 3, phoneBotCap({ mode: 'ffa', count: 9 }));
  check('MP-2: 6 v 6 TDM becomes 3 v 3', phoneBotCap({ mode: 'tdm', count: 6 }) === 3, phoneBotCap({ mode: 'tdm', count: 6 }));
  check('MP-2: a count under the cap is kept', phoneBotCap({ mode: 'tdm', count: 2 }) === null, phoneBotCap({ mode: 'tdm', count: 2 }));
  check('MP-2: co-op modes have no cap', phoneBotCap({ mode: 'zombies', count: 9 }) === null, phoneBotCap({ mode: 'zombies', count: 9 }));
}

// MP-5: timer shift on a clock jump. The joiner was at G.now 130 (its clock ran on for 20 s while the host's stood
// still); the host's snapshots put it back at 110. A reload with 1.5 s left must still have 1.5 s left.
{
  const P = { reloadStart: 129, reloadEnd: 131.5, nextFire: { l96: 130.2, usp: 0 }, cookStart: -1, meleeStart: -1, switchStart: -10, health: 100, x: 12, kills: 7, respawnAt: 140 };
  const was = 130, now = 110; shiftTimers(P, now - was);
  check('MP-5: a running reload keeps its time left', Math.abs((P.reloadEnd - now) - 1.5) < 1e-9 && Math.abs((P.reloadStart - now) + 1) < 1e-9, P);
  check('MP-5: a fire cooldown keeps its time left', Math.abs((P.nextFire.l96 - now) - 0.2) < 1e-9 && P.nextFire.usp === 0, P);
  check('MP-5: off markers (-1, -10) stay off', P.cookStart === -1 && P.meleeStart === -1 && P.switchStart === -10, P);
  check('MP-5: other numbers are left alone (health, position, kills, the host-clock respawn time)', P.health === 100 && P.x === 12 && P.kills === 7 && P.respawnAt === 140, P);
  const Q = { cookStart: 5 }; shiftTimers(Q, -20);
  check('MP-5: a grenade being cooked stays cooked (never turns into the -1 off marker)', Q.cookStart >= 0, Q);
  // every timer key is a real timestamp the player code sets from G.now
  const src = fs.readFileSync(new URL('../src/entities/player.js', import.meta.url), 'utf8') + fs.readFileSync(new URL('../src/net/net.js', import.meta.url), 'utf8');
  const missing = CLOCK_KEYS.filter((k) => !new RegExp(`\\b${k}\\s*[:=]\\s*G\\.now`).test(src));
  check('MP-5: every shifted key is a timestamp the player code sets from G.now', missing.length === 0, missing);
  const net = fs.readFileSync(new URL('../src/net/net.js', import.meta.url), 'utf8');
  check('MP-5: the joiner shifts its timers when its clock offset jumps (onSnap)', /Math\.abs\(off - S\.offset\) > 0\.5\) \{\s*if \(S\.haveClock\) shiftTimers\(G\.player, off - S\.offset\)/.test(net), '');
  check('MP-5: the host tells joiners when its tab is hidden or back', /visibilitychange[^\n]*S\.host && S\.live\) bcast\(\{ t: 'hp', on: document\.hidden/.test(net), '');
}

// MP-15: snapshot round trip with big numbers. A unit is [id, x, y, z, yaw, pitch, crouch, speed, flags, hp, kills,
// deaths, weapon, in vehicle]; vehicles, shots and the JSON tail come after the units, so they show the layout is sound.
{
  const u = [[7, 12.5, 1.2, -30.25, 1, 0.1, 0.5, 4, 1 | 8, 1500, 300, 256, 3, 0], [9, 0, 0, 0, 0, 0, 0, 0, 1, 100, 2, 255, 0, 1], [11, 1, 1, 1, 0, 0, 0, 0, 0, 0, 70000, 0, 255, 0]];
  const vh = [[2, 1, 10, 0.5, -4, 0.3, 0, 0, 5, 0, 0, 0, 0, 900, 7, 0]], sh = [[7, 3, 1, 1.5, 2, 20, 1.4, 30]];
  const back = decode(encodeSn({ n: 123.5, u, vh, sh, m: { time: 61.5, ts: [3, 4] }, pk: '101' }));
  const a = back.u[0], b = back.u[1], c = back.u[2];
  check('MP-15: health above 255 survives (a 1500 HP zombie)', a[9] === 1500, a);
  check('MP-15: kills above 255 survive', a[10] === 300, a);
  check('MP-15: deaths above 255 survive', a[11] === 256, a);
  check('MP-15: small numbers and the other unit fields are unchanged', b[0] === 9 && b[9] === 100 && b[10] === 2 && b[11] === 255 && b[13] === 1 && a[8] === 9 && a[12] === 3 && Math.abs(a[1] - 12.5) < 0.03 && Math.abs(a[3] + 30.25) < 0.03, [a, b]);
  check('MP-15: values past 16 bits are capped, not wrapped', c[10] === 65535, c);
  // 2026-12-10: ordinary numbers still cost one byte each; only a value past 255 adds its high byte (a flat 16-bit made
  // every snapshot ~10% bigger, and the host uploads one to each joiner 30 times a second)
  const size = (us) => encodeSn({ n: 1, u: us, vh: [], sh: [] }).byteLength, small = [9, 1, 1, 1, 0, 0, 0, 0, 0, 100, 5, 3, 1, 0];
  const s1 = size([small]), s2 = size([small, small]), sBig = size([small, [...small.slice(0, 9), 1500, 300, 5, 1, 0]]);
  check('MP-15: a unit with small numbers is 20 bytes, two big ones add 2', s2 - s1 === 20 && sBig - s1 === 22, { s1, s2, sBig });
  check('MP-15: vehicles, shots and the tail still decode after the units', back.vh && back.vh[0][13] === 900 && back.vh[0][14] === 7 && back.sh && back.sh[0][0] === 7 && back.m && back.m.time === 61.5 && back.pk === '101', back);
  const net = fs.readFileSync(new URL('../src/net/net.js', import.meta.url), 'utf8');
  check('MP-15: the wire version is bumped, so an older build gets "Version mismatch" instead of garbled snapshots', /const VER = 2\b/.test(net), '');
}

// MP-6 follow-up (review): a mid-match reconnect refused with 'Room is full' (our old copy still holds the seat) tries
// again instead of stopping with nothing left to retry; other refusals end the match with the host's reason
{
  const net = fs.readFileSync(new URL('../src/net/net.js', import.meta.url), 'utf8');
  check('MP-6: liveRejoin and migrate leave a retry for a "Room is full" answer', /S\.liveCtx = \{ retry: \(\) => liveRejoin\(/.test(net) && /S\.liveCtx = \{ retry: \(\) => setTimeout\(go/.test(net), '');
  check('MP-6: the close handler retries after "Room is full" while reconnecting', /S\.reconnecting && S\.liveCtx && S\.liveCtx\.full\) \{[^\n]*\n\s*const c = S\.liveCtx;[^\n]*\n\s*if \(!c\.last\) c\.retry\(\)/.test(net), '');
  check('MP-6: "full" or "closed" while reconnecting never leaves a frozen match', /case 'full':\n[^\n]*Room is full\.'\) \{ S\.liveCtx\.full = true; return; \}[^\n]*\n\s*if \(S\.reconnecting\) \{[^\n]*S\.cb\.abort\(m\.why\)/.test(net) && /case 'closed':[^\n]*\n\s*if \(S\.reconnecting\) \{[^\n]*S\.cb\.abort\(S\.why\)/.test(net), '');
}

// MP-14 follow-up (review): the kick list holds the name a player joins with, not the shown BOB2, so a renamed
// duplicate who was kicked is also refused when they join again as BOB
{
  const net = fs.readFileSync(new URL('../src/net/net.js', import.meta.url), 'utf8');
  check('MP-14: hello keeps the asked-for name', /r\.name = r\.base = clean\(m\.name\)/.test(net), '');
  check('MP-14: kick stores the asked-for name, hello checks the same', /S\.kicked\.add\(r\.base \|\| r\.name\)/.test(net) && /S\.kicked\.has\(clean\(m\.name\)\)/.test(net), '');
}

console.log(JSON.stringify(out, null, 1)); console.log(fails.length ? 'FAILED: ' + fails.join(', ') : 'ALL OK mpnode');
process.exitCode = fails.length ? 1 : 0;
