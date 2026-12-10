// Connection helpers with no browser (Duet find pass, 2026-12). node tests/ice.mjs
//  - MP-7: a manual invite code's 30 s wait starts at Accept (not when the code was made); on time-out the connection is
//    closed and the error is caught (no "Uncaught (in promise)"); a joiner's reply waits minutes for the host to paste it
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { within } from '../src/net/ice.js';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const fails = [], out = {};
const check = (n, ok, info) => { out[n] = ok ? 'ok' : 'FAIL ' + JSON.stringify(info); if (!ok) fails.push(n); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const unhandled = []; process.on('unhandledRejection', (e) => unhandled.push(String(e && e.message)));
const later = (ms, v) => new Promise((r) => setTimeout(() => r(v), ms));

// MP-7
{ // opens in time: resolves, the connection is not closed
  let closed = 0; const v = await within(later(20, 'L'), 200, 'late', () => closed++);
  check('MP-7: opens in time -> the link, not closed', v === 'L' && closed === 0, { v, closed });
}
{ // never opens: rejects with the message, closes the connection once
  let closed = 0, err = '';
  await within(new Promise(() => {}), 40, 'Couldn’t connect.', () => closed++).catch((e) => { err = e.message; });
  check('MP-7: no answer -> error and the connection is closed', err === 'Couldn’t connect.' && closed === 1, { err, closed });
}
{ // the clock starts when asked: the code sat 80 ms (longer than the wait), Accept at 80 ms, link up at 100 ms
  const up = later(100, 'L'); await sleep(80);
  const v = await within(up, 60, 'late', () => {}).catch((e) => e.message);
  check('MP-7: the wait starts at Accept, not when the code was made', v === 'L', v);
}
{ // transport.js uses it that way
  const src = fs.readFileSync(path.join(HERE, '../src/net/transport.js'), 'utf8');
  const raw = src.slice(src.indexOf('function rawPair'), src.indexOf('// Host side: make an invite code'));
  check('MP-7: no timer starts when a code is made', !/setTimeout\(/.test(raw) && /within\(up, ms/.test(raw), raw.slice(0, 200));
  check('MP-7: the host waits from Accept', /accept\(reply\)[\s\S]*?return opened\(ACCEPT_WAIT\)/.test(src) && /ACCEPT_WAIT = 30000/.test(src));
  check('MP-7: the joiner waits minutes for the host to paste the reply', /link: opened\(REPLY_WAIT\)/.test(src) && /REPLY_WAIT = 5 \* 60000/.test(src));
  check('MP-7: a time-out closes the connection', /within\(up, ms, [^)]*\(\) => \{ try \{ pc\.close\(\); \} catch \{\} \}\)/.test(raw));
}
await sleep(20);
check('MP-7: no uncaught promise errors', unhandled.length === 0, unhandled);

console.log(JSON.stringify(out, null, 1));
console.log(fails.length ? 'FAIL ' + fails.join(', ') : 'ALL OK ice');
process.exit(fails.length ? 1 : 0);
