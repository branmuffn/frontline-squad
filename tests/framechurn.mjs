// Per-frame DOM writes and garbage, no browser: node tests/framechurn.mjs
// PF-4 (Duet find pass, 2026-12): ally name tags set className and textContent on every visible tag every frame
// (a style recalc each frame), and small per-frame copies: G.bots.filter in Survival and Zombies, humans() built
// twice in the Zombies revive tick, [...ptrs.values()] copies in the phone controls. These checks read the source:
// the tag loop writes only on change, and the per-frame copies are gone. The browser side (no tag class or text
// mutations while tags stay on screen) is in tests/mpmodes.mjs allytags.
import fs from 'fs';
const fails = [], out = {};
const check = (n, ok, info) => { out[n] = ok ? 'ok' : 'FAIL ' + JSON.stringify(info); if (!ok) fails.push(n); };
const read = (f) => fs.readFileSync(new URL('../src/' + f, import.meta.url), 'utf8');
const hud = read('ui/hud.js'), match = read('game/match.js'), modes = read('game/modes.js'), touch = read('core/touch.js');
const tagFn = (hud.match(/function updateTags\(\) \{[\s\S]*?\n\}/) || [''])[0];
check('tag loop found', !!tagFn, 'hud.js updateTags');
const loop = tagFn.split('// name of the enemy under your crosshair')[0];
check('tag text only written when the name changes', /if \(el\._name !== u\.name\) \{ el\._name = u\.name; el\.textContent = u\.name; \}/.test(loop) && (loop.match(/textContent =/g) || []).length === 1, 'textContent');
check('tag class and display only written when shown or hidden', /if \(el\._on !== true\) \{ el\._on = true; el\.style\.display = 'block'; el\.className = 'tag ally'; \}/.test(loop) && (loop.match(/className =/g) || []).length === 1 && /if \(tags\[ti\]\._on !== false\)/.test(loop), 'className / display');
check('tag position only written when it moves', /if \(el\._tf !== tf\) \{ el\._tf = tf; el\.style\.transform = tf; \}/.test(loop), 'transform');
check('no G.bots.filter for the alive count each frame (Survival, Zombies)', !/G\.bots\.filter\(\(b\) => b\.alive\)\.length/.test(match + modes), 'match.js / modes.js');
const rev = (modes.match(/function reviveTick\(dt\) \{[\s\S]*?\n\}/) || [''])[0];
check('Zombies revive tick builds the human list once', (rev.match(/humans\(\)/g) || []).length === 1, (rev.match(/humans\(\)/g) || []).length);
check('phone controls: no [...ptrs.values()] copies', !/\[\.\.\.ptrs\.values\(\)\]/.test(touch), 'touch.js');
console.log(JSON.stringify(out, null, 1)); console.log(fails.length ? 'FAILED: ' + fails.join(', ') : 'ALL OK framechurn');
process.exitCode = fails.length ? 1 : 0;
