// WebRTC helpers that don't need PeerJS (so node can test them: tests/ice.mjs). Used by transport.js.

// MP-7 (Duet find pass, 2026-12): wait for `ready`, but at most `ms` from NOW (the clock starts when this is called, not
// when the connection was made). On time-out `late()` runs (closes the connection, so a late answer can't half-connect)
// and the promise rejects with `msg`.
export function within(ready, ms, msg, late) {
  return new Promise((res, rej) => {
    const t = setTimeout(() => { try { if (late) late(); } catch {} rej(new Error(msg)); }, ms);
    ready.then((v) => { clearTimeout(t); res(v); }, (e) => { clearTimeout(t); rej(e); });
  });
}

// The built-in relay: /api/turn (api/turn.js) hands out short-lived Cloudflare TURN logins. MP-9 (Duet find pass,
// 2026-12): only the WAIT is capped (a room never waits more than `cap` ms for it); the ask itself carries on and fills
// the relay in for the next connection. A failed or broken answer is forgotten, so the next room asks again (it used to
// be cached as "no relay" for the whole page session). 204 (relay not set up) is a real answer: not asked again.
const KEY = 'frontline_relay_v1';
let RELAY = [], until = 0, offUntil = 0, none = false, asking = null;
// Second look, point 4 (2026-12): why there is no relay right now, so a join that fails can name the real cause.
// 'unset' = this copy of the game has no relay (204, no X-Relay note); 'off' = the relay is switched off for now (204 with
// an "off, ..." X-Relay note: its free limit was reached, or its usage check failed); 'failed' = the last ask failed
// (busy, too many asks, down); 'slow' = still waiting for the answer. '' = not asked (offline file, tests) or relay on.
let why = '';
export const relayWhy = () => (relayServers().length ? '' : asking ? 'slow' : why);
// MP-16: Firefox warns at 5+ STUN/TURN addresses and gathers more slowly, and a manual code waits at most 4.5 s for
// gathering. The relay's list (about 6 Cloudflare addresses) is cut to one STUN (3478, for direct routes), TURN over
// UDP 3478 and TURNS on 443 (gets through firewalls that only allow web traffic); transport.js then drops Google's
// STUN when the relay brings its own.
// The same rule is in api/turn.js. If the list doesn't look like that (no TURN left), it's kept as it came.
const KEEP = /^(stun:[^?]+:3478|turn:[^?]+:3478\?transport=udp|turns:[^?]+:443\?transport=tcp)$/;
const has = (list, re) => list.some((s) => [].concat(s.urls).some((u) => re.test(u)));
export const hasTurn = (list) => has(list, /^turns?:/), hasStun = (list) => has(list, /^stun:/);
export function trimRelay(list) {
  const out = list.map((s) => ({ ...s, urls: [].concat(s.urls).filter((u) => KEEP.test(u)) })).filter((s) => s.urls.length);
  return hasTurn(out) ? out : list;
}
// the ICE servers for a new connection: Google's STUN only when the relay doesn't bring its own, then the player's own
// TURN (Settings), then the relay
export const iceList = (stun, custom, relay) => (hasStun(relay) ? [] : stun).concat(custom ? [custom] : [], relay);
// /api/turn's `expires` ends the REUSE window (30 min); the login itself lasts 30 min longer (TTL 1 h). So the list is
// still offered for 25 more minutes while a fresh one is asked for (a room open over 30 min keeps its relay; review fix)
const STILL_GOOD = 25 * 60e3;
export const relayServers = () => (Date.now() < until + STILL_GOOD ? RELAY : []); // read when each connection is made
export function loadRelay(skip, cap = 2500) {
  if (none || Date.now() < until || Date.now() < offUntil) return Promise.resolve();
  try { const c = JSON.parse(sessionStorage.getItem(KEY)); if (c && c.expires > Date.now() && Array.isArray(c.iceServers)) { RELAY = trimRelay(c.iceServers); until = c.expires; return Promise.resolve(); } } catch {}
  if (skip) { none = true; return Promise.resolve(); } // offline file, tests: direct links only
  if (!asking) {
    asking = fetch('/api/turn', { signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(20000) : undefined })
      .then((r) => {
        if (r.status === 204) {
          const note = (r.headers && r.headers.get && r.headers.get('X-Relay')) || '';
          // 'off' passes (a usage check that failed, or the free limit): ask again later; no note: no relay here, never ask again
          if (/^off/.test(note)) { why = 'off'; offUntil = Date.now() + (/limit/.test(note) ? 600e3 : 60e3); } else { none = true; why = 'unset'; }
          return null;
        }
        if (r.status !== 200) throw new Error('relay ' + r.status); return r.json();
      })
      .then((j) => {
        if (!j) return;
        if (!Array.isArray(j.iceServers) || !j.iceServers.length) throw new Error('relay answer');
        RELAY = trimRelay(j.iceServers); until = +j.expires > Date.now() ? +j.expires : Date.now() + 1800e3; why = '';
        try { sessionStorage.setItem(KEY, JSON.stringify({ iceServers: RELAY, expires: until })); } catch {}
      })
      .catch(() => { why = 'failed'; }) // slow, down or broken: forget it; the next room asks again
      .finally(() => { asking = null; });
  }
  return Promise.race([asking, new Promise((r) => setTimeout(r, cap))]);
}

// Second look, point 4: the message when the broker found the host but no network route opened. `relayOn` says whether
// THIS try had a TURN relay in its list (read when the connection was made); `why` is relayWhy() at that moment. Only
// when the try had no relay and the code knows the relay was off, failing or slow does it name that cause; otherwise
// (relay on, or this copy has none) it gives the general advice as before.
export const NO_ROUTE = 'Found the host, but your two networks wouldn’t link. Put both devices on the same Wi-Fi (on a phone, turn off mobile data) and try again.';
export function noRouteMsg(relayOn, why) {
  if (relayOn) return NO_ROUTE;
  if (why === 'failed' || why === 'slow') return 'Found the host, but the relay wasn’t available just now, so only devices on the same Wi-Fi can link. Try again in a minute, or put both devices on the same Wi-Fi (on a phone, turn off mobile data).';
  if (why === 'off') return 'Found the host, but the relay is switched off for now, so only devices on the same Wi-Fi can link. Put both devices on the same Wi-Fi (on a phone, turn off mobile data) and try again.';
  return NO_ROUTE;
}
