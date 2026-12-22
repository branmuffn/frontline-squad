// LK-3 (Duet find pass, 2026-12): README.md, docs/overview.html and docs/ONE_PAGER.md give the same numbers, and the
// numbers match the code: modes (MODES in src/core/config.js, all pickable in the mode list), maps (MAPS in
// src/world/maps/index.js; also in index.html's link preview), room size (maxPlayers in src/net/net.js: normal and Experimental) and test scripts
// (tests/*.mjs minus the helpers other tests import). The test count is written as "N+" so it doesn't go stale with
// every new test; N must stay true and close (at least 75% of the real count). No browser: node tests/docnumbers.mjs
import fs from 'fs';
import { MODES } from '../src/core/config.js';
const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const fails = [], out = {};
const check = (n, ok, info) => { out[n] = ok ? 'ok' : 'FAIL ' + JSON.stringify(info); if (!ok) fails.push(n); };
const readme = read('README.md'), over = read('docs/overview.html'), one = read('docs/ONE_PAGER.md');
const nums = (s, re) => [...s.matchAll(re)].map((m) => m[1]);

// ---- the truth, from the code
const modes = Object.keys(MODES).length;
const mapsSrc = read('src/world/maps/index.js').match(/export const MAPS = \{([^}]*)\}/);
const maps = mapsSrc ? mapsSrc[1].split(',').map((k) => k.trim()).filter((k) => k && k !== 'custom' && k !== 'range').length : 0;   // the editor's empty map and the firing range aren't counted (the portfolio says 7 too)
const room = read('src/net/net.js').match(/export function maxPlayers\(\) \{[^}]*c\.big \? (\d+) : (\d+)/);
const big = room && +room[1], normal = room && +room[2];
const helpers = new Set([...fs.readdirSync(new URL('.', import.meta.url)).filter((f) => f.endsWith('.mjs'))
  .flatMap((f) => [...fs.readFileSync(new URL(f, import.meta.url), 'utf8').matchAll(/from '\.\/([\w-]+\.mjs)'/g)].map((m) => m[1]))]);
const scripts = fs.readdirSync(new URL('.', import.meta.url)).filter((f) => f.endsWith('.mjs') && !helpers.has(f)).length;
out.truth = { modes, maps, normal, big, scripts, helpers: [...helpers] };
check('code: modes, maps and room size found', modes > 0 && maps > 0 && normal > 0 && big > normal, out.truth);
check('code: every mode is in the pickable mode list', /seg\(\$\('modeSel'\), Object\.values\(MODES\)/.test(read('src/ui/menus.js')), 'menus.js');

// ---- modes
const modeClaims = [...nums(readme, /\*\*(\d+) modes:\*\*/g), ...nums(one, /\*\*(\d+) modes:\*\*/g), ...nums(over, /<b>(\d+)<\/b><small>game modes/g), ...nums(over, /(\d+) modes \+ objectives/g)];
check(`modes: every doc says ${modes}`, modeClaims.length === 4 && modeClaims.every((n) => +n === modes), modeClaims);
// ---- maps
const mapClaims = [...nums(readme, /\*\*(\d+) maps\*\*/g), ...nums(one, /\*\*(\d+) maps:\*\*/g), ...nums(over, /<b>(\d+)<\/b><small>maps/g), ...nums(read('index.html'), /, (\d+) maps, /g)];
check(`maps: every doc says ${maps}`, mapClaims.length === 5 && mapClaims.every((n) => +n === maps), mapClaims);
// ---- players
check(`players: README says up to ${normal} (${big} Experimental)`, readme.includes(`up to ${normal} players (${big} with the host's Experimental option)`), 'README.md');
check(`players: overview says up to ${normal} (${big} experimental)`, over.includes(`up to ${normal} players (${big} experimental)`) && over.includes(`<b>${normal}</b><small>players P2P (${big} experimental)`) && over.includes(`${normal} players (${big} exp.)`), 'overview.html');
check(`players: ONE_PAGER says ${normal} players, ${big} experimental`, one.includes(`${normal} players, ${big} experimental`), 'ONE_PAGER.md');
check('players: no doc gives a different room size', ![readme, over, one].some((s) => /(\d+)[–-](\d+)<\/b><small>players|up to (?!\d+ players \()\d+ (players|friends)/.test(s)), 'a range or a bare "up to N"');
// ---- test scripts
const testClaims = [...nums(readme, /(\d+\+?) test scripts/g), ...nums(one, /(\d+\+?) test scripts/g), ...nums(over, /<b>(\d+\+?)<\/b><small>test scripts/g)];
const floor = parseInt(testClaims[0], 10);
check('test scripts: README, ONE_PAGER and overview give the same number', testClaims.length === 3 && testClaims.every((n) => n === testClaims[0]), testClaims);
check(`test scripts: the number is true and close (${scripts} today)`, testClaims[0] && (testClaims[0].endsWith('+') ? floor <= scripts && floor >= Math.floor(scripts * 0.75) : floor === scripts), { claim: testClaims[0], scripts });

console.log(JSON.stringify(out, null, 1)); console.log(fails.length ? 'FAILED: ' + fails.join(', ') : 'ALL OK docnumbers');
process.exitCode = fails.length ? 1 : 0;
