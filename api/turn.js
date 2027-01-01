// Vercel function: short-lived Cloudflare TURN relay logins for multiplayer (Brian OK'd the relay, 2026-11-19).
// Players behind strict networks (mobile data, hotspots, some school/office Wi-Fi) can't link directly; the relay
// forwards their game traffic. The secret API token stays here on Vercel; players only get logins that expire.
// Setup (once): Vercel project > Settings > Environment Variables: TURN_KEY_ID and TURN_KEY_API_TOKEN from
// Cloudflare dashboard > Realtime > TURN Server. Until both are set this answers 204 and the game stays direct-only.
// MP-10 (Duet find pass, 2026-12): relayed traffic is billed to the owner, so only the game's own pages get logins:
// GET only, and the request must come from the game's own site (checked below), and a login lasts 1 hour, not 6.
// Per-player limit (Brian 2026-12-15, MP-10 follow-up): at most 20 logins per visitor IP per hour, so one visitor can't
// use up the month. Vercel functions don't share memory, so the count below is best effort (each warm copy of the
// function counts on its own and forgets on a cold start); the firm limit is the Vercel Firewall rule in docs/PLAN.md.
// Login length: a login must outlast the game's 30 min reuse window plus the longest timed match (20 min), so 1 hour is
// about as short as it can be without cutting relayed players off mid-match (tests/turnapi.mjs checks this).
export const TTL = 3600; // a login lasts 1 hour (the game asks again for rooms opened after that)
export const REUSE = 1800; // the game reuses a login for 30 min (the `expires` it gets back)
export const PER_IP = 20, PER_IP_WINDOW = 3600e3, MAX_IPS = 5000;
const seen = new Map(); // visitor key -> times (ms) of logins handed out in the last hour, oldest first
export const resetLimiter = () => seen.clear(), limiterSize = () => seen.size;
// Vercel sets these from the connection and does not pass on a client's own X-Forwarded-For (no spoofing): https://vercel.com/docs/headers/request-headers
export function clientKey(req) {
  const h = req.headers || {}, raw = String(h['x-vercel-forwarded-for'] || h['x-real-ip'] || h['x-forwarded-for'] || (req.socket && req.socket.remoteAddress) || '');
  let ip = raw.split(',')[0].trim().toLowerCase().replace(/^\[|\](:\d+)?$/g, '');
  const v4 = ip.match(/(\d{1,3}(\.\d{1,3}){3})$/);
  if (v4 && (!ip.includes(':') || /^::ffff:/.test(ip))) return v4[1]; // IPv4, also IPv4 written as IPv6
  if (!ip.includes(':')) return ip || 'unknown';
  // IPv6: one home or phone gets a whole /64, so count the first 4 groups as one visitor
  const [a, b = ''] = ip.split('%')[0].split('::'), head = a ? a.split(':') : [], tail = b ? b.split(':') : [];
  const groups = ip.includes('::') ? [...head, ...Array(Math.max(0, 8 - head.length - tail.length)).fill('0'), ...tail] : head;
  return groups.slice(0, 4).map((g) => (parseInt(g, 16) || 0).toString(16)).join(':') + '::/64';
}
// true when this visitor may have another login now (and counts it); else the seconds until one is free
export function allowLogin(key, now = Date.now()) {
  const list = (seen.get(key) || []).filter((t) => now - t < PER_IP_WINDOW);
  if (list.length >= PER_IP) { seen.set(key, list); return Math.max(1, Math.ceil((list[0] + PER_IP_WINDOW - now) / 1000)); }
  list.push(now); seen.delete(key); seen.set(key, list); // re-insert: Map order = least recently used first
  if (seen.size > MAX_IPS) for (const k of seen.keys()) { seen.delete(k); if (seen.size <= MAX_IPS) break; }
  return true;
}
// MP-10 cap (Brian, 2026-12-10: "cap it at the free limit ... make sure not to exceed that free limit"). Cloudflare's
// free tier is the first 1,000 GB of relayed traffic a month, then $0.05/GB. Before a login, this asks Cloudflare how
// much the relay sent in the last 31 days (any billing month fits inside that window, whatever day it starts) and
// hands out no login at CAP_BYTES or more: the game stays direct-only until older traffic leaves the window. 800 GB
// leaves room for logins already out (they last up to 1 hour) and for Cloudflare's sampled counts.
// Setup (once, Vercel environment variables): CF_ACCOUNT_ID, and CF_ANALYTICS_TOKEN = a Cloudflare API token with only
// "Account Analytics: Read". Without them the cap can't check and the relay works as before ("X-Relay: on, cap not
// set up"); once they're set, a failed check hands out no login (fail closed). X-Relay says which case applied.
export const CAP_BYTES = 800e9, WINDOW_DAYS = 31;
const CHECK_EVERY = 5 * 60e3, RETRY_FAILED = 60e3;
let usage = null; // { at, result }: reused for 5 minutes (1 minute after a failed check) while the function stays warm
export const resetRelayUsage = () => { usage = null; };
const day = (t) => new Date(t).toISOString().slice(0, 10);
export async function relayUsed(now = Date.now()) {
  const acct = process.env.CF_ACCOUNT_ID, key = process.env.CF_ANALYTICS_TOKEN;
  if (!acct && !key) return { state: 'unset' };
  if (usage && now - usage.at < (usage.result.state === 'error' ? RETRY_FAILED : CHECK_EVERY)) return usage.result;
  let result;
  try {
    if (!key || !/^[0-9a-f]{32}$/i.test(acct || '')) throw new Error('CF_ACCOUNT_ID / CF_ANALYTICS_TOKEN incomplete');
    const query = `{ viewer { accounts(filter: { accountTag: "${acct}" }) { callsTurnUsageAdaptiveGroups(limit: 1, filter: { date_geq: "${day(now - (WINDOW_DAYS - 1) * 864e5)}", date_leq: "${day(now)}" }) { sum { egressBytes } } } } }`;
    const r = await fetch('https://api.cloudflare.com/client/v4/graphql', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ query }),
      signal: AbortSignal.timeout(4000),
    });
    const j = r.ok ? await r.json() : null, acc = j && !(j.errors && j.errors.length) && j.data && j.data.viewer && j.data.viewer.accounts && j.data.viewer.accounts[0];
    if (!acc || !Array.isArray(acc.callsTurnUsageAdaptiveGroups)) throw new Error(`usage answer not readable (HTTP ${r.status})`);
    const bytes = acc.callsTurnUsageAdaptiveGroups.reduce((n, g) => n + (Number(g && g.sum && g.sum.egressBytes) || 0), 0);
    result = { state: bytes >= CAP_BYTES ? 'over' : 'ok', bytes };
  } catch (e) {
    console.error('MP-10 relay usage check failed:', e && e.message);
    result = { state: 'error' };
  }
  usage = { at: now, result };
  return result;
}
const RELAY_NOTE = { unset: 'on, cap not set up', ok: 'on', over: 'off, free limit reached', error: 'off, usage check failed' };
// The game's own sites. The game asks with a same-origin fetch, which browsers send without an Origin header but with
// Sec-Fetch-Site: same-origin (older Safari: only a Referer). Preview deployments pass as same-origin too.
const SITES = /^(frontlinesquad\.vercel\.app|localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;
const hostOf = (u) => { try { return new URL(u).host; } catch { return ''; } };
export function fromGame(req) {
  const h = req.headers || {}, own = (host) => !!host && (SITES.test(host) || host === h.host);
  if (h.origin) return own(hostOf(h.origin));
  if (h['sec-fetch-site']) return h['sec-fetch-site'] === 'same-origin';
  return own(hostOf(h.referer || ''));
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') { res.setHeader('Allow', 'GET'); return res.status(405).end(); }
  if (!fromGame(req)) return res.status(403).json({ error: 'not from the game' });
  const id = process.env.TURN_KEY_ID, token = process.env.TURN_KEY_API_TOKEN;
  if (!id || !token) return res.status(204).end();
  const used = await relayUsed();
  res.setHeader('X-Relay', RELAY_NOTE[used.state]);
  if (used.state === 'over' || used.state === 'error') return res.status(204).end();
  const wait = allowLogin(clientKey(req));
  if (wait !== true) { res.setHeader('Retry-After', String(wait)); return res.status(429).json({ error: 'too many relay logins from this address, try again later' }); }
  try {
    const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${id}/credentials/generate-ice-servers`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ttl: TTL }),
      signal: AbortSignal.timeout(4000),
    });
    if (!r.ok) return res.status(502).json({ error: `relay service said ${r.status}` });
    const { iceServers = [] } = await r.json();
    // MP-16: keep one STUN (3478), TURN over UDP 3478 and TURNS on 443. Browsers block port 53 anyway, and Firefox
    // warns at 5+ addresses and gathers slower (same rule as trimRelay in src/net/ice.js; if nothing TURN is left,
    // fall back to the full list minus port 53, Cloudflare's own advice).
    const KEEP = /^(stun:[^?]+:3478|turn:[^?]+:3478\?transport=udp|turns:[^?]+:443\?transport=tcp)$/;
    const pick = (ok) => iceServers.map((s) => ({ ...s, urls: [].concat(s.urls).filter(ok) })).filter((s) => s.urls.length);
    let list = pick((u) => KEEP.test(u));
    if (!list.some((s) => s.urls.some((u) => /^turns?:/.test(u)))) list = pick((u) => !/:53\b/.test(u));
    res.status(200).json({ iceServers: list, expires: Date.now() + REUSE * 1000 }); // the game reuses it for 30 min
  } catch {
    res.status(502).json({ error: 'relay service unreachable' });
  }
}
