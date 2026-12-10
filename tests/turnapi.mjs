// The relay login function api/turn.js, run in node with a fake request/response and a stubbed fetch (the real
// Cloudflare API is never called). node tests/turnapi.mjs
//  - MP-10 (Duet find pass, 2026-12): GET only; logins only for the game's own pages (same-origin fetch, or an Origin /
//    Referer on the game's own site); other sites and bare scripts (curl) get 403; logins last about 1 hour
//  - MP-16: the answer has one STUN (3478), TURN UDP 3478 and TURNS 443 only (Firefox warns at 5+ addresses), the same
//    rule as the game's own trim (src/net/ice.js)
//  - MP-10 cap (Brian 2026-12-10, "cap it at the free limit"): with CF_ACCOUNT_ID + CF_ANALYTICS_TOKEN set, no login
//    once the last 31 days of relay traffic reach 800 GB, none when the usage check fails (fail closed), the check is
//    reused for 5 minutes; without them the relay works as before
import handler, { fromGame, CAP_BYTES, WINDOW_DAYS, resetRelayUsage } from '../api/turn.js';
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
{ calls = []; const r = await ask('GET', GAME); check('cap: without the usage key the relay works as before', r.code === 200 && calls.length === 1 && r.head['X-Relay'] === 'on, cap not set up', [r.code, r.head['X-Relay']]); }
{ // the cap, with a fake Cloudflare usage answer
  const realFetch = globalThis.fetch; let used = 0, usageAnswer = null, gql = [];
  globalThis.fetch = async (url, o) => {
    if (/graphql/.test(url)) { gql.push({ url, auth: o.headers.Authorization, query: JSON.parse(o.body).query });
      if (usageAnswer) return usageAnswer();
      return { ok: true, status: 200, json: async () => ({ data: { viewer: { accounts: [{ callsTurnUsageAdaptiveGroups: [{ sum: { egressBytes: used } }] }] } }, errors: null }) }; }
    return realFetch(url, o);
  };
  process.env.CF_ACCOUNT_ID = '0123456789abcdef0123456789abcdef'; process.env.CF_ANALYTICS_TOKEN = 'test-analytics-token';
  const run = async (name, setup, want) => { resetRelayUsage(); calls = []; gql = []; usageAnswer = null; setup(); const r = await ask('GET', GAME);
    check(name, r.code === want.code && calls.length === want.logins && r.head['X-Relay'] === want.note, [r.code, calls.length, r.head['X-Relay']]); return r; };
  await run('cap: well under the limit gets a login', () => { used = 10e9; }, { code: 200, logins: 1, note: 'on' });
  { const q = gql[0] && gql[0].query, from = new Date(Date.now() - (WINDOW_DAYS - 1) * 864e5).toISOString().slice(0, 10), to = new Date().toISOString().slice(0, 10);
    check('cap: asks for this account, the last 31 days, relay bytes sent', gql.length === 1 && q.includes('accountTag: "0123456789abcdef0123456789abcdef"') && q.includes(`date_geq: "${from}"`) && q.includes(`date_leq: "${to}"`) && q.includes('callsTurnUsageAdaptiveGroups') && q.includes('egressBytes') && gql[0].auth === 'Bearer test-analytics-token', q); }
  check('cap: 800 GB, under the free 1,000 GB', CAP_BYTES === 800e9 && WINDOW_DAYS >= 31, [CAP_BYTES, WINDOW_DAYS]);
  await run('cap: just under 800 GB still gets a login', () => { used = CAP_BYTES - 1; }, { code: 200, logins: 1, note: 'on' });
  await run('cap: at 800 GB no login (204, game stays direct)', () => { used = CAP_BYTES; }, { code: 204, logins: 0, note: 'off, free limit reached' });
  await run('cap: over the limit no login', () => { used = 2000e9; }, { code: 204, logins: 0, note: 'off, free limit reached' });
  await run('cap: usage service error (HTTP 500) fails closed', () => { usageAnswer = () => ({ ok: false, status: 500, json: async () => ({}) }); }, { code: 204, logins: 0, note: 'off, usage check failed' });
  await run('cap: GraphQL errors fail closed', () => { usageAnswer = () => ({ ok: true, status: 200, json: async () => ({ data: null, errors: [{ message: 'not authorized' }] }) }); }, { code: 204, logins: 0, note: 'off, usage check failed' });
  await run('cap: usage service unreachable fails closed', () => { usageAnswer = () => { throw new Error('timeout'); }; }, { code: 204, logins: 0, note: 'off, usage check failed' });
  await run('cap: an answer without the usage list fails closed', () => { usageAnswer = () => ({ ok: true, status: 200, json: async () => ({ data: { viewer: { accounts: [] } } }) }); }, { code: 204, logins: 0, note: 'off, usage check failed' });
  await run('cap: no usage yet this month gets a login', () => { usageAnswer = () => ({ ok: true, status: 200, json: async () => ({ data: { viewer: { accounts: [{ callsTurnUsageAdaptiveGroups: [] }] } } }) }); }, { code: 200, logins: 1, note: 'on' });
  await run('cap: only one of the two settings set fails closed', () => { delete process.env.CF_ANALYTICS_TOKEN; }, { code: 204, logins: 0, note: 'off, usage check failed' });
  process.env.CF_ANALYTICS_TOKEN = 'test-analytics-token';
  await run('cap: a malformed account ID fails closed (and is never sent)', () => { process.env.CF_ACCOUNT_ID = 'x"}) { evil }'; }, { code: 204, logins: 0, note: 'off, usage check failed' });
  check('cap: the malformed account ID was not sent', gql.length === 0, gql.length);
  process.env.CF_ACCOUNT_ID = '0123456789abcdef0123456789abcdef';
  { resetRelayUsage(); used = 1e9; gql = []; calls = []; await ask('GET', GAME); await ask('GET', GAME); await ask('GET', GAME);
    check('cap: the usage check is reused for 5 minutes (one call for 3 logins)', gql.length === 1 && calls.length === 3, [gql.length, calls.length]); }
  { resetRelayUsage(); gql = []; await run('cap: a 403 page gets no usage check', () => {}, { code: 200, logins: 1, note: 'on' }); gql = []; resetRelayUsage(); const r = await ask('GET', {}); check('cap: other sites are refused before any usage check', r.code === 403 && gql.length === 0, [r.code, gql.length]); }
  delete process.env.CF_ACCOUNT_ID; delete process.env.CF_ANALYTICS_TOKEN; resetRelayUsage(); globalThis.fetch = realFetch;
}
{ delete process.env.TURN_KEY_ID; calls = []; const r = await ask('GET', GAME); check('relay not set up: 204', r.code === 204 && calls.length === 0, r.code); }

console.log(JSON.stringify(out, null, 1));
console.log(fails.length ? 'FAIL ' + fails.join(', ') : 'ALL OK turnapi');
process.exit(fails.length ? 1 : 0);
