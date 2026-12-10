// Profile load / import rules in src/core/storage.js, no browser: node tests/storage.mjs
// GP-3 (Duet find pass, 2026-12): Career medals survive a reload and a profile import (the merge used to empty them).
import { importProfile, exportProfile } from '../src/core/storage.js';
import { G } from '../src/core/state.js';
const fails = [], out = {};
const check = (n, ok, info) => { out[n] = ok ? 'ok' : 'FAIL ' + JSON.stringify(info); if (!ok) fails.push(n); };
// importProfile runs the same fromSaved() as loading at boot; localStorage is missing in node, which it already tolerates
const load = (saved) => { const r = importProfile(JSON.stringify(saved)); return r.ok ? G.profile : null; };
const base = () => ({ settings: {}, xp: 100, career: { kills: 3 } });

// GP-3: medal counts come back after a reload (saved profile) and after Export -> Import
{
  const p = load({ ...base(), career: { kills: 3, medals: { headshot: 3, nutcracker: 1 } } });
  const m = p && p.career.medals;
  check('GP-3 saved medals are kept on load', m && m.headshot === 3 && m.nutcracker === 1 && !('__open' in m), m);
  const again = load(JSON.parse(exportProfile()));
  const m2 = again && again.career.medals;
  check('GP-3 medals survive Export -> Import', m2 && m2.headshot === 3 && m2.nutcracker === 1 && Object.keys(m2).length === 2, m2);
  const none = load(base());
  check('GP-3 a profile without medals gets an empty case', none && none.career.medals && Object.keys(none.career.medals).length === 0, none && none.career.medals);
  const bad = load({ ...base(), career: { medals: 'x' } });
  check('GP-3 a broken medals entry gives an empty case', bad && bad.career.medals && typeof bad.career.medals === 'object' && Object.keys(bad.career.medals).length === 0, bad && bad.career.medals);
}

console.log(JSON.stringify(out, null, 1)); console.log(fails.length ? 'FAILED: ' + fails.join(', ') : 'ALL OK storage');
process.exitCode = fails.length ? 1 : 0;
