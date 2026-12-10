// Vercel function: short-lived Cloudflare TURN relay logins for multiplayer (Brian OK'd the relay, 2026-11-19).
// Players behind strict networks (mobile data, hotspots, some school/office Wi-Fi) can't link directly; the relay
// forwards their game traffic. The secret API token stays here on Vercel; players only get logins that expire.
// Setup (once): Vercel project > Settings > Environment Variables: TURN_KEY_ID and TURN_KEY_API_TOKEN from
// Cloudflare dashboard > Realtime > TURN Server. Until both are set this answers 204 and the game stays direct-only.
// MP-10 (Duet find pass, 2026-12): relayed traffic is billed to the owner, so only the game's own pages get logins:
// GET only, and the request must come from the game's own site (checked below), and a login lasts 1 hour, not 6.
// (A Vercel rate limit on /api/turn is dashboard config, not code: see PLAN.md.)
const TTL = 3600; // a login lasts 1 hour (the game asks again for rooms opened after that)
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
    res.status(200).json({ iceServers: list, expires: Date.now() + (TTL - 1800) * 1000 }); // the game reuses it for 30 min
  } catch {
    res.status(502).json({ error: 'relay service unreachable' });
  }
}
