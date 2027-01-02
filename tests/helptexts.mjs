// Help texts against the numbers they name (help text pass, 2027-01-02): match limits, killstreak times, vests, belts, how
// long guns take to kill, and keys written as {action} so they follow the player's own. Plain node: node tests/helptexts.mjs
import fs from 'node:fs';
import { MODES, STREAKS, STREAK_RULES, NADES, EQUIPMENT, VESTS, BELTS, WEAPONS, POWER, SLOT_MODES, ruleNote } from '../src/core/config.js';
const fails = [], check = (n, ok, info) => { if (!ok) fails.push(n + ' ' + JSON.stringify(info)); };
for (const id of ['ffa', 'ctf', 'dom', 'snd']) check(`${id}: the limit is called the normal one, for Match rules can change it`, MODES[id].desc.includes(`(normally ${MODES[id].scoreLimit})`), MODES[id].desc);
check('Zombies counts rounds, Survival counts waves', /round 1\.$/.test(ruleNote('zombies', {})) && /wave 1\.$/.test(ruleNote('survival', {})), ruleNote('zombies', {}));
for (const s of STREAKS) if (s.duration) check(`${s.id}: how long it lasts`, s.how.includes(`${s.duration} seconds`), s.how);
check('no killstreak kill adds to the streak, not only mortar and sentry', STREAK_RULES.some((r) => /by your killstreaks/.test(r)), STREAK_RULES);
const pct = (m) => Math.round(Math.abs(m - 1) * 100) + '%';
check('vests', VESTS.light.desc.includes(pct(VESTS.light.speed)) && VESTS.heavy.desc.includes(pct(VESTS.heavy.speed) + ' slower'), [VESTS.light.desc, VESTS.heavy.desc]);
check('bandolier', BELTS.bandolier.desc.startsWith(pct(BELTS.bandolier.ammo)), BELTS.bandolier.desc);
const kill = (w) => (Math.ceil(100 / w.damage) - 1) * w.rate; // body shots at full health
check('the AK-47 hits harder and is not called the faster one while the M4A1 kills sooner', WEAPONS.ak47.damage > WEAPONS.m4.damage && WEAPONS.ak47.rate > WEAPONS.m4.rate && !(kill(WEAPONS.ak47) >= kill(WEAPONS.m4) && /faster/.test(WEAPONS.ak47.desc)), WEAPONS.ak47.desc);
// a key in a description is the player's own ({action}), never a fixed letter
for (const d of [MODES, NADES, EQUIPMENT, SLOT_MODES, STREAKS].flatMap((l) => Object.values(l).flatMap((o) => [o.desc, o.how])).filter(Boolean)) check('no fixed key', !/\b(held|hold|press|key) [A-Z0-9]\b/i.test(d), d);
const gear = fs.readFileSync(new URL('../src/entities/gear.js', import.meta.url), 'utf8');
check('claymore: one a life, two set at most', /equipLeft = u\.equip === 'claymore' \? 1 : 0/.test(gear) && /mine\.length >= 2/.test(gear) && /One per life, two set at most/.test(EQUIPMENT.claymore.desc), EQUIPMENT.claymore.desc);
check('the battery question names a place that exists', /Settings → Graphics → Graphics quality/.test(fs.readFileSync(new URL('../src/engine/power.js', import.meta.url), 'utf8')) && /data-tab="graphics">Graphics</.test(fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8')), 'power.js');
check('weapons all have a description', [...POWER, 'm4'].every((id) => WEAPONS[id].desc), 0);
console.log(fails.length ? 'FAIL helptexts\n' + fails.join('\n') : 'helptexts: all ok'); process.exit(fails.length ? 1 : 0);
