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
let RELAY = [], until = 0, none = false, asking = null;
export const relayServers = () => (Date.now() < until ? RELAY : []); // read when each connection is made
export function loadRelay(skip, cap = 2500) {
  if (none || Date.now() < until) return Promise.resolve();
  try { const c = JSON.parse(sessionStorage.getItem(KEY)); if (c && c.expires > Date.now() && Array.isArray(c.iceServers)) { RELAY = c.iceServers; until = c.expires; return Promise.resolve(); } } catch {}
  if (skip) { none = true; return Promise.resolve(); } // offline file, tests: direct links only
  if (!asking) {
    asking = fetch('/api/turn', { signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(20000) : undefined })
      .then((r) => { if (r.status === 204) { none = true; return null; } if (r.status !== 200) throw new Error('relay ' + r.status); return r.json(); })
      .then((j) => {
        if (!j) return;
        if (!Array.isArray(j.iceServers) || !j.iceServers.length) throw new Error('relay answer');
        RELAY = j.iceServers; until = +j.expires > Date.now() ? +j.expires : Date.now() + 1800e3;
        try { sessionStorage.setItem(KEY, JSON.stringify({ iceServers: RELAY, expires: until })); } catch {}
      })
      .catch(() => {}) // slow, down or broken: forget it; the next room asks again
      .finally(() => { asking = null; });
  }
  return Promise.race([asking, new Promise((r) => setTimeout(r, cap))]);
}
