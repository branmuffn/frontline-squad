// Connection helpers with no browser (Duet find pass, 2026-12). node tests/ice.mjs
//  - MP-7: a manual invite code's 30 s wait starts at Accept (not when the code was made); on time-out the connection is
//    closed and the error is caught (no "Uncaught (in promise)"); a joiner's reply waits minutes for the host to paste it
//  - MP-9: a slow /api/turn answer only caps the wait: the answer still arrives and later connections use it; a failed
//    answer is asked again by the next room (not cached as "no relay"); 204 (not set up) is not asked again; PeerJS reads
//    the ICE servers per connection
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
// MP-9: fake browser bits for src/net/ice.js (a fresh copy of the module per case)
const store = new Map();
globalThis.sessionStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)) };
const TURN = { iceServers: [{ urls: ['turn:turn.example.test:3478?transport=udp'], username: 'u', credential: 'c' }] };
let asks = 0, answer = null;
globalThis.fetch = (url, o) => { asks++; const a = answer(); return a; };
const res = (status, body) => ({ status, json: async () => body });
let n = 0; const fresh = () => import('../src/net/ice.js?case=' + ++n);
const hasTurn = (list) => list.some((s) => [].concat(s.urls).some((u) => /^turns?:/.test(u)));
{ // slow first answer (300 ms), wait capped at 50 ms: the room goes ahead; the answer still lands; no second ask
  store.clear(); asks = 0; answer = () => later(300, res(200, { ...TURN, expires: Date.now() + 3600e3 }));
  const M = await fresh(); const t0 = Date.now();
  await M.loadRelay(false, 50); const waited = Date.now() - t0, first = M.relayServers().length;
  await sleep(320); const after = hasTurn(M.relayServers());
  await M.loadRelay(false, 50);
  check('MP-9: a slow relay only caps the wait', waited < 200 && first === 0, { waited, first });
  check('MP-9: the slow answer is used by later connections', after, M.relayServers());
  check('MP-9: a good answer is kept (asked once)', asks === 1, asks);
}
{ // the ask fails (server error, then network error): each next room asks again, and gets it in the end
  store.clear(); asks = 0; let k = 0; answer = () => (++k === 1 ? Promise.resolve(res(502, {})) : k === 2 ? Promise.reject(new Error('offline')) : Promise.resolve(res(200, TURN)));
  const M = await fresh();
  await M.loadRelay(false, 50); const a = M.relayServers().length;
  await M.loadRelay(false, 50); const b = M.relayServers().length;
  await M.loadRelay(false, 50);
  check('MP-9: a failed ask is not cached as "no relay"', a === 0 && b === 0 && asks === 3 && hasTurn(M.relayServers()), { a, b, asks });
}
{ // relay not set up (204): a real answer, not asked again
  store.clear(); asks = 0; answer = () => Promise.resolve(res(204, null));
  const M = await fresh(); await M.loadRelay(false, 50); await M.loadRelay(false, 50);
  check('MP-9: 204 (no relay set up) is asked once', asks === 1 && M.relayServers().length === 0, asks);
}
{ // a cached answer from earlier in the session is used without asking; an expired one is asked again
  store.clear(); asks = 0; answer = () => Promise.resolve(res(200, { ...TURN, expires: Date.now() + 3600e3 }));
  store.set('frontline_relay_v1', JSON.stringify({ ...TURN, expires: Date.now() + 600e3 }));
  let M = await fresh(); await M.loadRelay(false, 50);
  const cached = asks === 0 && hasTurn(M.relayServers());
  store.set('frontline_relay_v1', JSON.stringify({ ...TURN, expires: Date.now() - 1 }));
  M = await fresh(); await M.loadRelay(false, 50);
  check('MP-9: the session cache is used, and asked again once expired', cached && asks === 1, { cached, asks });
}
{ // offline file / tests (skip): never asks
  store.clear(); asks = 0; const M = await fresh(); await M.loadRelay(true, 50);
  check('MP-9: skipped (offline, tests): no ask', asks === 0, asks);
}
{ // transport.js: PeerJS's config reads the list per connection; manual codes read it when made
  const src = fs.readFileSync(path.join(HERE, '../src/net/transport.js'), 'utf8');
  check('MP-9: room connections read the ICE servers per connection', /config: \{ get iceServers\(\) \{ return iceServers\(\); \} \}/.test(src));
  check('MP-9: no 2.5 s abort on the relay ask', !/AbortSignal\.timeout\(2500\)/.test(src + fs.readFileSync(path.join(HERE, '../src/net/ice.js'), 'utf8')));
}
await sleep(20);
check('MP-7: no uncaught promise errors', unhandled.length === 0, unhandled);

console.log(JSON.stringify(out, null, 1));
console.log(fails.length ? 'FAIL ' + fails.join(', ') : 'ALL OK ice');
process.exit(fails.length ? 1 : 0);
