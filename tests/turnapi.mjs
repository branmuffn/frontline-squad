// The relay login function api/turn.js, run in node with a fake request/response and a stubbed fetch (the real
// Cloudflare API is never called). node tests/turnapi.mjs
//  - MP-10 (Duet find pass, 2026-12): GET only; logins only for the game's own pages (same-origin fetch, or an Origin /
//    Referer on the game's own site); other sites and bare scripts (curl) get 403; logins last about 1 hour
//  - MP-16: the answer has one STUN (3478), TURN UDP 3478 and TURNS 443 only (Firefox warns at 5+ addresses), the same
//    rule as the game's own trim (src/net/ice.js)
//  - MP-10 cap (Brian 2026-12-10, "cap it at the free limit"): with CF_ACCOUNT_ID + CF_ANALYTICS_TOKEN set, no login
//    once the last 31 days of relay traffic reach 800 GB, none when the usage check fails (fail closed), the check is
//    reused for 5 minutes; without them the relay works as before
//  - MP-10 follow-up (Brian 2026-12-15): at most 20 logins per visitor IP per hour (best effort per warm function; the
//    firm limit is the Vercel Firewall rule), 429 with Retry-After past that, refused requests don't count, an IPv6 /64
//    counts as one visitor, the memory stays bounded; a login outlasts the reuse window plus the longest timed match
import handler, { fromGame, CAP_BYTES, WINDOW_DAYS, resetRelayUsage } from '../api/turn.js';
import * as T from '../api/turn.js';
import { trimRelay } from '../src/net/ice.js';
import { LIMITS } from '../src/core/config.js';
import fs from 'fs';
const fails = [], out = {};
const check = (n, ok, info) => { out[n] = ok ? 'ok' : 'FAIL ' + JSON.stringify(info); if (!ok) fails.push(n); };
const CF = { iceServers: [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.cloudflare.com:53'] },
  { urls: ['turn:turn.cloudflare.com:3478?transport=udp', 'turn:turn.cloudflare.com:3478?transport=tcp', 'turns:turn.cloudflare.com:5349?transport=tcp', 'turn:turn.cloudflare.com:53?transport=udp', 'turn:turn.cloudflare.com:80?transport=tcp', 'turns:turn.cloudflare.com:443?transport=tcp'], username: 'made-up-user', credential: 'made-up-pass' }] };
let calls = [];
globalThis.fetch = async (url, o) => { calls.push({ url, body: JSON.parse(o.body) }); return { ok: true, status: 201, json: async () => CF }; };
process.env.TURN_KEY_ID = 'test-key-id'; process.env.TURN_KEY_API_TOKEN = 'test-token';
let seq = 0; // each ask comes from its own visitor unless the test names one (the per-IP limit has its own checks)
async function ask(method, headers) {
  const res = { code: 0, body: null, head: {}, setHeader(k, v) { this.head[k] = v; }, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; }, end() { return this; } };
  await handler({ method, headers: { host: 'frontlinesquad.vercel.app', 'x-vercel-forwarded-for': `198.51.100.${(seq++ % 250) + 1}`, ...headers } }, res);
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
{ // per-visitor limit (made-up documentation addresses only)
  const fn = (k) => (typeof T[k] === 'function' ? T[k] : null), reset = fn('resetLimiter') || (() => {}), key = fn('clientKey'), allow = fn('allowLogin');
  const from = (ip, extra) => ({ ...GAME, 'x-vercel-forwarded-for': ip, ...extra });
  reset(); calls = []; const codes = [];
  for (let i = 0; i < 20; i++) codes.push((await ask('GET', from('203.0.113.7'))).code);
  const n20 = calls.length, r21 = await ask('GET', from('203.0.113.7'));
  check('limit: 20 logins an hour from one address', codes.every((c) => c === 200) && n20 === 20, [codes.join(','), n20]);
  check('limit: the 21st gets 429 with Retry-After and no new login', r21.code === 429 && calls.length === 20 && +r21.head['Retry-After'] > 0 && +r21.head['Retry-After'] <= 3600, [r21.code, calls.length, r21.head]);
  check('limit: the refusal says why in plain words', r21.body && /too many/i.test(r21.body.error || ''), r21.body);
  const other = await ask('GET', from('203.0.113.8'));
  check('limit: another address still gets a login', other.code === 200, other.code);
  check('limit: 20 per hour', T.PER_IP === 20 && T.PER_IP_WINDOW === 3600e3, [T.PER_IP, T.PER_IP_WINDOW]);
  reset(); calls = [];
  for (let i = 0; i < 30; i++) { await ask('GET', { 'x-vercel-forwarded-for': '203.0.113.9', origin: 'https://evil.example' }); await ask('POST', from('203.0.113.9')); }
  const after = await ask('GET', from('203.0.113.9'));
  check('limit: refused requests (other sites, POST) do not use up the limit', after.code === 200 && calls.length === 1, [after.code, calls.length]);
  reset(); delete process.env.TURN_KEY_ID; for (let i = 0; i < 25; i++) await ask('GET', from('203.0.113.10')); process.env.TURN_KEY_ID = 'test-key-id';
  const after2 = await ask('GET', from('203.0.113.10'));
  check('limit: asks while the relay is off do not use up the limit', after2.code === 200, after2.code);
  if (allow) {
    reset(); const t0 = 1_800_000_000_000; let ok = 0; for (let i = 0; i < 20; i++) if (allow('a', t0 + i * 60e3) === true) ok++;
    const wait = allow('a', t0 + 30 * 60e3), later = allow('a', t0 + 3600e3 + 1);
    check('limit: the hour slides (free again when the oldest login is an hour old)', ok === 20 && wait === 30 * 60 && later === true, [ok, wait, later]);
  } else check('limit: the hour slides (free again when the oldest login is an hour old)', false, 'no allowLogin');
  if (allow) { reset(); for (let i = 0; i < 6000; i++) allow('k' + i); check('limit: memory stays bounded (oldest visitors dropped)', T.limiterSize() <= T.MAX_IPS && T.MAX_IPS <= 10000, T.limiterSize()); }
  else check('limit: memory stays bounded (oldest visitors dropped)', false, 'no allowLogin');
  const k = (h) => (key ? key({ headers: h }) : null);
  check('limit: an IPv6 /64 counts as one visitor', !!key && k({ 'x-real-ip': '2001:db8:abcd:12:1::5' }) === k({ 'x-real-ip': '2001:db8:abcd:12:ffff::9' }) && k({ 'x-real-ip': '2001:db8:abcd:13::1' }) !== k({ 'x-real-ip': '2001:db8:abcd:12::1' }), k({ 'x-real-ip': '2001:db8:abcd:12:1::5' }));
  check('limit: IPv4 written as IPv6 is the same visitor', !!key && k({ 'x-real-ip': '::ffff:203.0.113.5' }) === k({ 'x-real-ip': '203.0.113.5' }));
  check('limit: Vercel\'s own client address header comes first', !!key && k({ 'x-vercel-forwarded-for': '203.0.113.5', 'x-forwarded-for': '192.0.2.1' }) === '203.0.113.5' && k({ 'x-forwarded-for': '203.0.113.6, 10.0.0.1' }) === '203.0.113.6');
  reset();
}
{ // login length: long enough for the reuse window plus the longest timed match, no longer than needed
  const longest = Math.max(...Object.values(LIMITS).flatMap((l) => l.time || [])) * 60, ice = fs.readFileSync(new URL('../src/net/ice.js', import.meta.url), 'utf8');
  const still = +((ice.match(/const STILL_GOOD = (\d+) \* 60e3/) || [])[1]) * 60;
  check('TTL: a login reused until the end of its window still lasts the longest timed match', T.TTL >= T.REUSE + longest, [T.TTL, T.REUSE, longest]);
  check('TTL: no longer than needed (at most 15 min of slack after that)', T.TTL <= T.REUSE + longest + 15 * 60, [T.TTL, T.REUSE, longest]);
  check('TTL: the game stops offering an old login before it ends', still > 0 && T.REUSE + still < T.TTL, [T.REUSE, still, T.TTL]);
}
{ delete process.env.TURN_KEY_ID; calls = []; const r = await ask('GET', GAME); check('relay not set up: 204', r.code === 204 && calls.length === 0, r.code); }

console.log(JSON.stringify(out, null, 1));
console.log(fails.length ? 'FAIL ' + fails.join(', ') : 'ALL OK turnapi');
process.exit(fails.length ? 1 : 0);
