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
