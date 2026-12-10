// Profile load / import rules in src/core/storage.js, no browser: node tests/storage.mjs
// GP-3 (Duet find pass, 2026-12): Career medals survive a reload and a profile import (the merge used to empty them).
// GP-4: every mode with Match rules (Dom, KotH, S&D too) has saved score/time limits that start at that mode's real
// default, and every mode with a squad size has a saved count; the menu writes a limit without a TypeError.
import fs from 'fs';
import { importProfile, exportProfile } from '../src/core/storage.js';
import { G } from '../src/core/state.js';
import { MODES, LIMITS, limitDefault } from '../src/core/config.js';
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

// GP-4: Match rules defaults for every mode, and a saved Dom choice is kept
{
  const p = load(base()), L = p && p.lobby, miss = [];
  for (const [m, lm] of Object.entries(LIMITS)) for (const k of Object.keys(lm)) if (!L.limits[m] || L.limits[m][k] !== limitDefault(m, k)) miss.push(`${m}.${k}`);
  check('GP-4 every mode has its default score/time limit (dom 150, koth 120, snd 4)', !miss.length && L.limits.dom?.score === 150 && L.limits.koth?.score === 120 && L.limits.snd?.score === 4 && L.limits.dom?.time === 10, miss);
  const noCount = Object.values(MODES).filter((m) => m.counts && L.counts[m.id] !== m.defaultCount).map((m) => m.id);
  check('GP-4 every mode with a squad size has its default count', !noCount.length, noCount);
  const q = load({ ...base(), lobby: { limits: { dom: { score: 250, time: 15 }, koth: { score: 60 } }, counts: { dom: 6, snd: 2 } } });
  check('GP-4 Dom / KotH / S&D choices are kept on load', q.lobby.limits.dom?.score === 250 && q.lobby.limits.dom?.time === 15 && q.lobby.limits.koth?.score === 60 && q.lobby.counts.dom === 6 && q.lobby.counts.snd === 2, q.lobby);
  const menus = fs.readFileSync(new URL('../src/ui/menus.js', import.meta.url), 'utf8');
  check('GP-4 the Match rules card creates a missing mode entry and highlights the real default', /\(L\.limits\[L\.mode\] \|\|= \{\}\)\[k\] = Number\(v\)/.test(menus) && /limitDefault\(L\.mode, k\)/.test(menus), 'menus.js refreshMatchOpts');
}

console.log(JSON.stringify(out, null, 1)); console.log(fails.length ? 'FAILED: ' + fails.join(', ') : 'ALL OK storage');
process.exitCode = fails.length ? 1 : 0;
