// Multiplayer session rules that need no browser (Duet find pass, 2026-12), node only: node tests/mpnode.mjs
// MP-2: host migration puts computers before phones in the succession list, and a phone that takes over gets the phone
// host bot cap.
import { succOrder, phoneBotCap } from '../src/net/rules.js';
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

console.log(JSON.stringify(out, null, 1)); console.log(fails.length ? 'FAILED: ' + fails.join(', ') : 'ALL OK mpnode');
process.exitCode = fails.length ? 1 : 0;
