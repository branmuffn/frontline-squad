// PF-1 + PF-2 (Duet find pass, 2026-12): the 60 fps cap must give ~60 fps on 60, 90, 120 and 144 Hz screens (it gave
// 45 fps at 90 Hz and 48 at 144 Hz), and auto resolution must climb back to 100% once the game runs at full speed again
// (it could only go down). Pure logic, no browser: node tests/pace.mjs
import { makeCap, makeAutoRes } from '../src/engine/pace.js';
const fails = [], out = {};
const check = (n, ok, info) => { out[n] = ok ? 'ok' : 'FAIL ' + JSON.stringify(info); if (!ok) fails.push(n); };

// display refreshes every 1000/hz ms (a little jitter); count the frames the cap lets through in 10 s
function capped(hz, cap, secs = 10) {
  const c = makeCap(); let t = 1000, drawn = 0, k = 0;
  while (t < 1000 + secs * 1000) { if (!c.skip(t, cap)) drawn++; t += 1000 / hz + ((k++ % 3) - 1) * 0.2; }
  return Math.round(drawn / secs);
}
for (const hz of [60, 90, 120, 144]) { const f = capped(hz, 60); check(`cap 60 on a ${hz} Hz screen gives ~60 fps`, f >= 57 && f <= 61, f); }
{ const f = capped(60, 30); check('cap 30 (low-power menus) on 60 Hz gives ~30 fps', f >= 29 && f <= 31, f); }
{ const f = capped(144, 0); check('no cap draws every refresh', f >= 143, f); }

// auto resolution: a slow stretch lowers it; full speed afterwards brings it back to 100%
function run(ar, fps, secs, cur, cap = 60, t0 = 0) { let s = cur; for (let i = 0; i < fps * secs; i++) s = ar.step(1 / fps, cap, s, t0 + i / fps); return s; }
{
  const ar = makeAutoRes();
  const low = run(ar, 40, 6, 1);
  check('a slow stretch lowers resolution', low < 1, low);
  const back = run(ar, 60, 40, low, 60, 6);
  check('full speed at the 60 cap brings it back to 100%', back === 1, { low, back });
}
{
  const ar = makeAutoRes(); let s = run(ar, 40, 2.1, 1);
  s = ar.step(0.9, 60, s, 3); // one long gap (app switch): ignored, not a slow stretch
  const after = run(ar, 60, 30, s, 60, 4);
  check('one long gap is ignored and resolution recovers', after === 1, { s, after });
}
{ // no flapping: if raising makes it slow right away, wait before trying again
  const ar = makeAutoRes(); let s = 0.9, ups = 0, t = 0;
  for (let k = 0; k < 30; k++) { const f = s >= 1 ? 45 : 60; const n = ar.step(1 / f, 60, s, t); if (n > s) ups++; s = n; t += 1 / f; for (let i = 0; i < f * 2; i++) { const m = ar.step(1 / f, 60, s, t); if (m > s) ups++; s = m; t += 1 / f; } }
  check('raising that makes it slow is not retried every few seconds', ups <= 3, { ups });
}
console.log(JSON.stringify(out, null, 1)); console.log(fails.length ? 'FAILED: ' + fails.join(', ') : 'ALL OK pace');
process.exitCode = fails.length ? 1 : 0;
