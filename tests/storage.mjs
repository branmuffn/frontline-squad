// Profile load / import rules in src/core/storage.js, no browser: node tests/storage.mjs
// GP-3 (Duet find pass, 2026-12): Career medals survive a reload and a profile import (the merge used to empty them).
// GP-4: every mode with Match rules (Dom, KotH, S&D too) has saved score/time limits that start at that mode's real
// default, and every mode with a squad size has a saved count; the menu writes a limit without a TypeError.
// GP-5: a bad import (unknown mode, map or Zombies difficulty, a huge or broken squad size) is reset to safe values
// instead of breaking the menu at boot, the Loadout screen, or asking for hundreds of bots.
import fs from 'fs';
import { importProfile, exportProfile, saveProfile, setMapIds } from '../src/core/storage.js';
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

// GP-5: unknown ids and out-of-range counts from a hand-edited (or newer-build) profile
{
  setMapIds(['yard', 'outpost', 'gorge', 'custom']); // main.js passes MAP_LIST's ids before loading
  const p = load({ ...base(), lobby: { mode: 'x', map: 'nowhere', zdiff: 'insane', counts: { tdm: 500, ffa: -3, sandbox: 4, infection: 1e9, ctf: 'lots' } } });
  const L = p && p.lobby;
  check('GP-5 unknown mode falls back to ffa', L.mode === 'ffa' && MODES[L.mode], L.mode);
  check('GP-5 unknown map falls back to yard', L.map === 'yard', L.map);
  check('GP-5 unknown Zombies difficulty falls back to normal', L.zdiff === 'normal', L.zdiff);
  const bad = Object.values(MODES).filter((m) => m.counts && !(L.counts[m.id] >= m.counts[0] && L.counts[m.id] <= m.counts[m.counts.length - 1])).map((m) => [m.id, L.counts[m.id]]);
  check('GP-5 squad sizes stay in each mode\'s range (tdm 500 -> 6, ffa -3 -> 3)', !bad.length && L.counts.tdm === 6 && L.counts.ffa === 3 && L.counts.infection === 11 && L.counts.ctf === 4, { bad, counts: L.counts });
  check('GP-5 an in-range count is kept (sandbox 4)', L.counts.sandbox === 4, L.counts.sandbox);
  const ok = load({ ...base(), lobby: { mode: 'koth', map: 'gorge', zdiff: 'nightmare', counts: { tdm: 3 } } });
  check('GP-5 valid ids are kept', ok.lobby.mode === 'koth' && ok.lobby.map === 'gorge' && ok.lobby.zdiff === 'nightmare' && ok.lobby.counts.tdm === 3, ok.lobby);
  const main = fs.readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  check('GP-5 main.js passes the map ids before loading the profile', /setMapIds\(MAP_LIST\.map\(\(d\) => d\.id\)\); loadProfile\(\)/.test(main), 'main.js boot()');
}

// Two copies open at once (browser tab and installed app, 2026-12-22): a save adds to the other one's progress, never undoes it
{
  const kept = {}; globalThis.localStorage = { getItem: (k) => kept[k] ?? null, setItem: (k, v) => { kept[k] = String(v); } };
  const K = 'frontline_solo_ops_v2', two = (f) => { const s = JSON.parse(kept[K]); f(s); kept[K] = JSON.stringify(s); };
  load({ ...base(), career: { kills: 3, bestStreak: 4, medals: { headshot: 1 } }, best: { ffa: 5, survival: { easy: 10 } } });
  two((s) => { s.xp += 50; s.career.kills += 2; s.career.bestStreak = 6; s.career.medals.headshot += 1; s.career.medals.spin = 1; s.best.ffa = 9; s.best.survival.easy = 30; }); // the other copy plays a match
  const p = G.profile; p.xp += 7; p.career.kills += 1; p.best.tdm = 3; saveProfile(); const a = JSON.parse(kept[K]);
  check('a second copy: XP and Career add up, records keep the best', a.xp === 157 && a.career.kills === 6 && a.career.bestStreak === 6 && a.career.medals.headshot === 2 && a.career.medals.spin === 1 && a.best.ffa === 9 && a.best.survival.easy === 30 && a.best.tdm === 3, a);
  saveProfile(); saveProfile(); check('saving again adds nothing', JSON.parse(kept[K]).xp === 157, JSON.parse(kept[K]).xp);
  two((s) => { s.xp = 9999; }); load(base()); check('an import replaces everything', JSON.parse(kept[K]).xp === 100, JSON.parse(kept[K]).xp);
  kept[K] = '{broken'; G.profile.xp = 120; saveProfile(); check('an unreadable save is replaced', JSON.parse(kept[K]).xp === 120, kept[K].slice(0, 40)); delete globalThis.localStorage;
}

console.log(JSON.stringify(out, null, 1)); console.log(fails.length ? 'FAILED: ' + fails.join(', ') : 'ALL OK storage');
process.exitCode = fails.length ? 1 : 0;
