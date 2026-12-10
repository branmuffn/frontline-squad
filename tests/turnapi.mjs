// The relay login function api/turn.js, run in node with a fake request/response and a stubbed fetch (the real
// Cloudflare API is never called). node tests/turnapi.mjs
//  - MP-10 (Duet find pass, 2026-12): GET only; logins only for the game's own pages (same-origin fetch, or an Origin /
//    Referer on the game's own site); other sites and bare scripts (curl) get 403; logins last about 1 hour
//  - MP-16: the answer has one STUN (3478), TURN UDP 3478 and TURNS 443 only (Firefox warns at 5+ addresses), the same
//    rule as the game's own trim (src/net/ice.js)
import handler, { fromGame } from '../api/turn.js';
import { trimRelay } from '../src/net/ice.js';
const fails = [], out = {};
const check = (n, ok, info) => { out[n] = ok ? 'ok' : 'FAIL ' + JSON.stringify(info); if (!ok) fails.push(n); };
const CF = { iceServers: [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.cloudflare.com:53'] },
  { urls: ['turn:turn.cloudflare.com:3478?transport=udp', 'turn:turn.cloudflare.com:3478?transport=tcp', 'turns:turn.cloudflare.com:5349?transport=tcp', 'turn:turn.cloudflare.com:53?transport=udp', 'turn:turn.cloudflare.com:80?transport=tcp', 'turns:turn.cloudflare.com:443?transport=tcp'], username: 'made-up-user', credential: 'made-up-pass' }] };
let calls = [];
globalThis.fetch = async (url, o) => { calls.push({ url, body: JSON.parse(o.body) }); return { ok: true, status: 201, json: async () => CF }; };
process.env.TURN_KEY_ID = 'test-key-id'; process.env.TURN_KEY_API_TOKEN = 'test-token';
async function ask(method, headers) {
  const res = { code: 0, body: null, head: {}, setHeader(k, v) { this.head[k] = v; }, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; }, end() { return this; } };
  await handler({ method, headers: { host: 'frontlinesquad.vercel.app', ...headers } }, res);
  return res;
}
const GAME = { 'sec-fetch-site': 'same-origin', referer: 'https://frontlinesquad.vercel.app/' }; // what the game's fetch sends

{ calls = []; const r = await ask('GET', GAME);
  check('MP-10: the game itself gets a login', r.code === 200 && Array.isArray(r.body.iceServers) && r.body.iceServers.length > 0, r.code);
  check('MP-10: logins last about 1 hour', calls.length === 1 && calls[0].body.ttl > 0 && calls[0].body.ttl <= 3600, calls.map((c) => c.body));
  check('MP-10: the game reuses a login for less than its life', r.body.expires > Date.now() && r.body.expires <= Date.now() + 3600e3, r.body.expires - Date.now());
  check('no store', r.head['Cache-Control'] === 'no-store', r.head);
}
for (const m of ['POST', 'PUT', 'DELETE', 'OPTIONS']) { calls = []; const r = await ask(m, GAME); check(`MP-10: ${m} refused (405)`, r.code === 405 && r.head.Allow === 'GET' && calls.length === 0, r.code); }
for (const [name, h] of [['curl (no headers)', {}], ['another site (Origin)', { origin: 'https://evil.example' }], ['another site (fetch metadata)', { 'sec-fetch-site': 'cross-site', referer: 'https://evil.example/' }],
  ['another site (Referer only)', { referer: 'https://evil.example/x' }], ['look-alike domain', { origin: 'https://frontlinesquad.vercel.app.evil.example' }], ['same-site but not same-origin', { 'sec-fetch-site': 'same-site' }]]) {
  calls = []; const r = await ask('GET', h); check(`MP-10: ${name} gets 403`, r.code === 403 && calls.length === 0, r.code);
}
for (const [name, h] of [['the game, with an Origin header', { origin: 'https://frontlinesquad.vercel.app' }], ['older Safari (Referer only)', { referer: 'https://frontlinesquad.vercel.app/' }],
  ['local dev', { origin: 'http://localhost:5173' }], ['a preview deployment (same origin)', { 'sec-fetch-site': 'same-origin' }]]) {
  calls = []; const r = await ask('GET', h); check(`MP-10: ${name} gets a login`, r.code === 200 && calls.length === 1, r.code);
}
check('MP-10: fromGame checks the Origin host exactly', fromGame({ headers: { origin: 'https://frontlinesquad.vercel.app' } }) && !fromGame({ headers: { origin: 'https://xfrontlinesquad.vercel.app' } }));
{ calls = []; const r = await ask('GET', GAME), urls = r.body.iceServers.flatMap((x) => [].concat(x.urls));
  check('MP-16: STUN 3478, TURN UDP 3478, TURNS 443 only', JSON.stringify(urls) === JSON.stringify(['stun:stun.cloudflare.com:3478', 'turn:turn.cloudflare.com:3478?transport=udp', 'turns:turn.cloudflare.com:443?transport=tcp']), urls);
  check('MP-16: same as the game\'s own trim', JSON.stringify(r.body.iceServers) === JSON.stringify(trimRelay(CF.iceServers)));
  check('MP-16: login kept on the TURN entry', r.body.iceServers.some((x) => x.username === 'made-up-user' && x.credential === 'made-up-pass'));
}
{ delete process.env.TURN_KEY_ID; calls = []; const r = await ask('GET', GAME); check('relay not set up: 204', r.code === 204 && calls.length === 0, r.code); }

console.log(JSON.stringify(out, null, 1));
console.log(fails.length ? 'FAIL ' + fails.join(', ') : 'ALL OK turnapi');
process.exit(fails.length ? 1 : 0);
