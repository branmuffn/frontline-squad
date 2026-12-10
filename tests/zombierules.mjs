// Zombies co-op timing rules, no browser: node tests/zombierules.mjs
// GP-9 (Duet find pass, 2026-12): the revive took 3 s only at 60 fps (reviveTick(1 / 60) once a frame: ~6 s at the
// 30 fps battery cap, ~1.25 s at 144 Hz), and the round break said "Next round in 8 seconds" while waiting 10.
// Both numbers now live in config.js (ZOMBIES) and the revive counts real frame time.
// The browser side (a revive held at 30 fps) is in tests/mpmodes.mjs zombies.
import fs from 'fs';
import { ZOMBIES } from '../src/core/config.js';
const fails = [], out = {};
const check = (n, ok, info) => { out[n] = ok ? 'ok' : 'FAIL ' + JSON.stringify(info); if (!ok) fails.push(n); };
const src = fs.readFileSync(new URL('../src/game/modes.js', import.meta.url), 'utf8');
check('config has the revive time and round break', ZOMBIES && ZOMBIES.reviveSecs > 0 && ZOMBIES.roundBreak > 0, ZOMBIES);
check('revive advances by the frame time, not a fixed 1/60', /reviveTick\(dt\)/.test(src) && !/reviveTick\(1 \/ 60\)/.test(src) && /update\(dt\) \{\s*const m = G\.match, P = G\.player;\s*\/\/ rounds/.test(src), 'modes.js zombies.update');
check('revive completes at ZOMBIES.reviveSecs', /reviveT >= ZOMBIES\.reviveSecs/.test(src) && !/reviveT >= 3\b/.test(src), 'modes.js reviveTick');
check('the round break waits and says the same number', /nextRoundAt = G\.now \+ ZOMBIES\.roundBreak/.test(src) && /`Next round in \$\{ZOMBIES\.roundBreak\} seconds`/.test(src) && !/Next round in 8 seconds/.test(src), 'modes.js round break');
console.log(JSON.stringify(out, null, 1)); console.log(fails.length ? 'FAILED: ' + fails.join(', ') : 'ALL OK zombierules');
process.exitCode = fails.length ? 1 : 0;
