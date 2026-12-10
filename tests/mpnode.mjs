// Multiplayer session rules that need no browser (Duet find pass, 2026-12), node only: node tests/mpnode.mjs
// MP-2: host migration puts computers before phones in the succession list, and a phone that takes over gets the phone
// host bot cap.
// MP-5: when the host's clock jumps (its tab was hidden), a joiner's own timers move with it and keep their time left.
import { succOrder, phoneBotCap, shiftTimers, CLOCK_KEYS } from '../src/net/rules.js';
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
  const P = { reloadStart: 129, reloadEnd: 131.5, nextFire: 130.2, cookStart: -1, meleeStart: -1, switchStart: -10, health: 100, x: 12, kills: 7, respawnAt: 140 };
  const was = 130, now = 110; shiftTimers(P, now - was);
  check('MP-5: a running reload keeps its time left', Math.abs((P.reloadEnd - now) - 1.5) < 1e-9 && Math.abs((P.reloadStart - now) + 1) < 1e-9, P);
  check('MP-5: a fire cooldown keeps its time left', Math.abs((P.nextFire - now) - 0.2) < 1e-9, P);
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

console.log(JSON.stringify(out, null, 1)); console.log(fails.length ? 'FAILED: ' + fails.join(', ') : 'ALL OK mpnode');
process.exitCode = fails.length ? 1 : 0;
