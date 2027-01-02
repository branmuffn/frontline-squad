// Central tuning data. Gameplay feel lives here, so balance changes rarely need code changes.

// Sprint stamina (Brian, 2026-11-15): a full bar lasts sprintSecs of sprinting; after restDelay s without sprinting it refills
// in refillSecs; once it runs out you're winded and can sprint again only at minToSprint (share of the bar).
export const STAMINA = { sprintSecs: 6, refillSecs: 4, restDelay: 1, minToSprint: 0.3 };
// Light aim assist, touch players only: turning slows while the crosshair is on a visible enemy (within range, radius m of the aim line).
// Brian (2026-11-21): stronger while scoped with a sniper (phones only): more slowdown and out to 200 m.
export const AIM_ASSIST = { range: 70, radius: 0.9, slow: 0.55, scope: { range: 200, radius: 0.9, grow: 0.02, slow: 0.35 } };
// Phone auto-fire (Brian picked A, 2026-11-16; like CoD Mobile's Simple mode / Fortnite's Auto Fire): fires while a
// visible enemy is within `radius` m of the aim line (+ `grow` per metre), up to the gun's falloff end (max `range`).
// Snipers, launchers, crossbows, power weapons and melee stay manual. Turn-around button: 180° in `turn` s.
// Quick swipes turn faster: moves over `flick` px per event get up to `flickMax` x the turn.
export const AUTO_FIRE = { settle: 0.4, radius: 0.45, grow: 0.008, range: 70, skip: /sniper|launcher|crossbow|power|melee/i, turn: 0.18, flick: 12, flickSpan: 28, flickMax: 2,
  // auto-fire waits until the gun does real damage (Brian 2026-11-16: a shotgun fired from across the map): damage share
  minDmg: 0.6, minDmgPellets: 0.75,
  // buttons: a tap acts on lift, a swipe that starts on a button turns instead (Brian 2026-11-16); hold still to cook a frag
  swipe: 14, nadeHold: 0.3,
  // Use held still this long (s) = holding E (plant, defuse, revive); a quick tap still acts on lift (GP-1, 2026-12)
  useHold: 0.3,
  // Tap to fire (Settings, off by default): a quick tap (s) where you turn shoots for tapShot s
  tapFire: 0.25, tapShot: 0.15 };
// Zombies co-op: holding Use next to a downed teammate for reviveSecs revives them; the break between rounds (s)
export const INFECTION = { grace: 8 }; // seconds a match may run with one side empty (someone may be reconnecting) before it ends or a new player is infected
export const ZOMBIES = { reviveSecs: 3, roundBreak: 10 };
export const PHYS = {
  fallSafe: 4,         // drops up to this height (m) are free
  fallLethal: 12,      // drops from this height kill
  gravity: 17,
  step: 0.45,          // max height a unit can step up without jumping
  jump: 6.25,          // initial jump velocity (apex ~1.15 m)
  tick: 1 / 60,        // the frame time that jumps and mounted guns are tuned at; other frame rates match it (DR-B18)
  standH: 1.8,
  crouchH: 1.2,
  proneH: 0.65,
  eyeProne: 0.42,
  proneMul: 0.22,
  radius: 0.36,
  eyeStand: 1.62,
  eyeCrouch: 1.04,
  walk: 6.0,
  sprintMul: 1.5,
  crouchMul: 0.45,
  adsMul: 0.6,
};

// spread/recoil values are in radians. falloff: [full damage until m, hard max range m, damage multiplier at max range]
// pen: penetration class (see PENETRATION). velocity: muzzle speed (m/s) for weapons that fire real projectiles.
// What each calibre can punch through: max surfaces, thickest wood / non-wood wall (m), how many walls, damage kept per surface.
export const PENETRATION = {
  none: { max: 0, wood: 0, wall: 0, walls: 0, woodMul: 1, wallMul: 1 },
  light: { max: 1, wood: 0.5, wall: 0, walls: 0, woodMul: 0.6, wallMul: 1 },              // pistols, SMGs: thin wood only
  rifle: { max: 2, wood: 0.6, wall: 0.35, walls: 1, woodMul: 0.7, wallMul: 0.5 },         // rifles: thin wood + one thin wall
  heavy: { max: 3, wood: 1.2, wall: 0.8, walls: 3, woodMul: 0.85, wallMul: 0.65 },        // .50 cal: most cover
  rail: { max: 8, wood: 9, wall: 9, walls: 8, woodMul: 0.95, wallMul: 0.9 },             // rail gun: through almost anything
};
export const WEAPONS = {
  m4: {
    id: 'm4', slot: 0, name: 'M4A1', cls: 'Assault rifle', auto: true, rate: 0.08, mag: 30, reserve: 180,
    damage: 28, headMul: 2.1, legMul: 0.8, falloff: [35, 150, 0.6], pellets: 1, range: 150, pen: 'rifle',
    spread: { hip: 0.03, ads: 0.0035, move: 0.022, air: 0.06, bloom: 0.0045, bloomMax: 0.028, recover: 0.09 },
    recoil: { v: 0.0115, h: 0.0042, drift: 0.0011, recover: 7 },
    reload: 2.0, reloadEmpty: 2.5, draw: 0.55, speed: 0.97, adsZoom: 0.78, adsTime: 0.16,
    sound: 'rifle', noise: 38, tracer: 1, sight: 'dot',
    desc: 'Full-auto all-rounder. Tap or burst at range, spray up close.',
    stats: { damage: 0.56, rate: 0.75, accuracy: 0.72, range: 0.72, mobility: 0.6 },
  },
  mp5: {
    id: 'mp5', slot: 0, name: 'MP5', cls: 'Submachine gun', auto: true, rate: 0.068, mag: 30, reserve: 150,
    damage: 22, headMul: 2.0, legMul: 0.85, falloff: [20, 70, 0.5], pellets: 1, range: 70, pen: 'light',
    spread: { hip: 0.022, ads: 0.006, move: 0.011, air: 0.045, bloom: 0.004, bloomMax: 0.024, recover: 0.1 },
    recoil: { v: 0.0082, h: 0.005, drift: -0.0006, recover: 9 },
    reload: 1.7, reloadEmpty: 2.1, draw: 0.42, speed: 1.06, adsZoom: 0.85, adsTime: 0.12,
    sound: 'smg', noise: 30, tracer: 1, sight: 'dot',
    desc: 'Fast handling and a high fire rate. Loses punch past twenty metres.',
    stats: { damage: 0.42, rate: 0.9, accuracy: 0.66, range: 0.42, mobility: 0.85 },
  },
  m870: {
    id: 'm870', slot: 0, name: 'M870', cls: 'Shotgun', auto: false, pump: true, shells: true, rate: 0.82, mag: 7, reserve: 35,
    damage: 17, pellets: 9, headMul: 1.6, legMul: 0.9, falloff: [8, 30, 0.15], range: 30, pen: 'none',
    spread: { hip: 0.072, ads: 0.052, move: 0.01, air: 0.03, bloom: 0, bloomMax: 0, recover: 1 },
    recoil: { v: 0.05, h: 0.012, drift: 0, recover: 6 },
    reloadStart: 0.35, shellReload: 0.48, draw: 0.6, speed: 0.95, adsZoom: 0.88, adsTime: 0.18,
    sound: 'shotgun', noise: 45, tracer: 0.35, sight: 'bead',
    desc: 'Pump-action. One clean hit inside eight metres ends the fight.',
    stats: { damage: 0.95, rate: 0.2, accuracy: 0.3, range: 0.2, mobility: 0.62 },
  },
  l96: {
    id: 'l96', slot: 0, name: 'L96A1', cls: 'Sniper rifle', auto: false, bolt: true, rate: 1.3, mag: 5, reserve: 25,
    damage: 100, headMul: 2.0, legMul: 0.75, falloff: [300, 300, 1], pellets: 1, range: 300, pen: 'rifle', velocity: 650,
    spread: { hip: 0.085, ads: 0.0, move: 0.05, air: 0.12, bloom: 0, bloomMax: 0, recover: 1 },
    recoil: { v: 0.06, h: 0.01, drift: 0, recover: 5 },
    reload: 2.6, reloadEmpty: 3.0, draw: 0.7, speed: 0.9, adsZoom: 0.26, adsTime: 0.24, scope: true, mags: [4, 8],
    sound: 'sniper', noise: 55, tracer: 1,
    desc: 'Bolt-action. A body shot drops a full-health target. Useless from the hip.',
    stats: { damage: 1, rate: 0.08, accuracy: 0.95, range: 1, mobility: 0.4 },
  },
  mk14: {
    id: 'mk14', slot: 0, name: 'Mk 14 EBR', cls: 'Marksman rifle', auto: false, rate: 0.17, mag: 20, reserve: 100,
    damage: 45, headMul: 2.0, legMul: 0.8, falloff: [50, 200, 0.75], pellets: 1, range: 200, pen: 'rifle',
    spread: { hip: 0.05, ads: 0.0008, move: 0.035, air: 0.08, bloom: 0.006, bloomMax: 0.02, recover: 0.12 },
    recoil: { v: 0.026, h: 0.006, drift: 0.0005, recover: 6 },
    reload: 2.3, reloadEmpty: 2.8, draw: 0.6, speed: 0.93, adsZoom: 0.5, adsTime: 0.2, scope: true, mags: [2],
    sound: 'rifle', noise: 44, tracer: 1,
    desc: 'Semi-auto with a fixed 2× scope. Three body shots, or a headshot and a body shot.',
    stats: { damage: 0.72, rate: 0.36, accuracy: 0.88, range: 0.86, mobility: 0.5 },
  },
  ak47: {
    id: 'ak47', slot: 0, name: 'AK-47', cls: 'Assault rifle', auto: true, rate: 0.1, mag: 30, reserve: 150,
    damage: 33, headMul: 2.0, legMul: 0.8, falloff: [35, 150, 0.6], pellets: 1, range: 150, pen: 'rifle',
    spread: { hip: 0.034, ads: 0.005, move: 0.025, air: 0.06, bloom: 0.006, bloomMax: 0.034, recover: 0.08 },
    recoil: { v: 0.016, h: 0.006, drift: 0.0016, recover: 6 },
    reload: 2.2, reloadEmpty: 2.7, draw: 0.6, speed: 0.95, adsZoom: 0.78, adsTime: 0.18,
    sound: 'ak', noise: 40, tracer: 1, sight: 'iron',
    desc: 'Full-auto rifle. Hits harder than the {m4}, but kicks more and fires slower.',
    stats: { damage: 0.66, rate: 0.62, accuracy: 0.6, range: 0.7, mobility: 0.56 },
  },
  m249: {
    id: 'm249', slot: 0, name: 'M249', cls: 'Light machine gun', auto: true, rate: 0.075, mag: 100, reserve: 200,
    damage: 26, headMul: 1.9, legMul: 0.8, falloff: [40, 150, 0.6], pellets: 1, range: 150, pen: 'rifle',
    spread: { hip: 0.045, ads: 0.012, move: 0.035, air: 0.07, bloom: 0.004, bloomMax: 0.03, recover: 0.08 },
    recoil: { v: 0.009, h: 0.006, drift: 0.0008, recover: 6 },
    reload: 5.0, reloadEmpty: 5.5, draw: 0.9, speed: 0.85, adsZoom: 0.8, adsTime: 0.28,
    sound: 'lmg', noise: 42, tracer: 1, sight: 'dot',
    desc: 'A hundred-round belt. Suppress a lane, but the reload takes forever.',
    stats: { damage: 0.52, rate: 0.82, accuracy: 0.45, range: 0.72, mobility: 0.3 },
  },
  // vehicle-mounted gun (not in any loadout list)
  m2: {
    id: 'm2', slot: 0, name: 'M2HB', cls: 'Mounted machine gun', auto: true, rate: 0.11, mag: 999, reserve: 0,
    damage: 40, headMul: 1.6, legMul: 0.85, falloff: [60, 220, 0.7], pellets: 1, range: 220, pen: 'heavy',
    spread: { hip: 0.01, ads: 0.01, move: 0, air: 0, bloom: 0, bloomMax: 0, recover: 1 }, recoil: { v: 0, h: 0, drift: 0, recover: 1 },
    reload: 1, reloadEmpty: 1, draw: 0, speed: 1, adsZoom: 1, adsTime: 0.1, sound: 'lmg', noise: 55, tracer: 1, mounted: true,
    desc: 'Heavy mounted gun.', stats: { damage: 0.7, rate: 0.7, accuracy: 0.8, range: 0.9, mobility: 0 },
  },
  spas12: {
    id: 'spas12', slot: 0, name: 'SPAS-12', cls: 'Shotgun', auto: false, shells: true, rate: 0.3, mag: 8, reserve: 32,
    damage: 13, pellets: 8, headMul: 1.5, legMul: 0.9, falloff: [8, 30, 0.15], range: 30, pen: 'none',
    spread: { hip: 0.08, ads: 0.06, move: 0.012, air: 0.03, bloom: 0, bloomMax: 0, recover: 1 },
    recoil: { v: 0.04, h: 0.012, drift: 0, recover: 7 },
    reloadStart: 0.3, shellReload: 0.42, draw: 0.6, speed: 0.95, adsZoom: 0.88, adsTime: 0.18,
    sound: 'shotgun', noise: 45, tracer: 0.35, sight: 'bead',
    desc: 'Semi-auto shotgun. Less punch per shell than the {m870}, far faster follow-ups.',
    stats: { damage: 0.75, rate: 0.5, accuracy: 0.25, range: 0.18, mobility: 0.6 },
  },
  scarh: {
    id: 'scarh', slot: 0, name: 'SCAR-H', cls: 'Battle rifle', auto: true, rate: 0.11, mag: 20, reserve: 120,
    damage: 40, headMul: 2.0, legMul: 0.8, falloff: [40, 160, 0.65], pellets: 1, range: 160, pen: 'rifle',
    spread: { hip: 0.036, ads: 0.004, move: 0.026, air: 0.06, bloom: 0.007, bloomMax: 0.036, recover: 0.08 },
    recoil: { v: 0.019, h: 0.0065, drift: 0.0014, recover: 6 },
    reload: 2.3, reloadEmpty: 2.8, draw: 0.62, speed: 0.94, adsZoom: 0.76, adsTime: 0.19,
    sound: 'ak', noise: 42, tracer: 1, sight: 'dot',
    desc: 'Heavy 7.62 rifle: three hits to the body, but every shot kicks.',
    stats: { damage: 0.76, rate: 0.55, accuracy: 0.66, range: 0.78, mobility: 0.52 },
  },
  vector: {
    id: 'vector', slot: 0, name: 'VECTOR', cls: 'Submachine gun', auto: true, rate: 0.05, mag: 25, reserve: 150,
    damage: 19, headMul: 1.9, legMul: 0.85, falloff: [15, 55, 0.45], pellets: 1, range: 55, pen: 'light',
    spread: { hip: 0.02, ads: 0.006, move: 0.01, air: 0.045, bloom: 0.0035, bloomMax: 0.026, recover: 0.12 },
    recoil: { v: 0.0062, h: 0.0042, drift: -0.0004, recover: 10 },
    reload: 1.9, reloadEmpty: 2.3, draw: 0.4, speed: 1.06, adsZoom: 0.82, adsTime: 0.13,
    sound: 'smg', noise: 30, tracer: 1, sight: 'dot',
    desc: 'Blistering fire rate, tiny recoil, short range. Melts at close quarters.',
    stats: { damage: 0.34, rate: 0.98, accuracy: 0.68, range: 0.32, mobility: 0.86 },
  },
  crossbow: {
    id: 'crossbow', slot: 0, name: 'CROSSBOW', cls: 'Crossbow', auto: false, bolt: true, rate: 0.6, mag: 1, reserve: 14,
    damage: 105, headMul: 1.6, legMul: 0.8, falloff: [120, 120, 1], pellets: 1, range: 160, pen: 'none', velocity: 95,
    spread: { hip: 0.03, ads: 0.0, move: 0.03, air: 0.08, bloom: 0, bloomMax: 0, recover: 1 },
    recoil: { v: 0.012, h: 0.003, drift: 0, recover: 6 },
    reload: 1.7, reloadEmpty: 1.7, draw: 0.6, speed: 0.98, adsZoom: 0.7, adsTime: 0.2,
    sound: 'bow', noise: 6, tracer: 1, sight: 'dot', silent: true,
    desc: 'Near-silent bolts that drop over distance and kill in one body hit. Lead your target.',
    stats: { damage: 0.92, rate: 0.12, accuracy: 0.85, range: 0.6, mobility: 0.7 },
  },
  gl: {
    id: 'gl', slot: 0, name: 'GRENADE LAUNCHER', cls: 'Power weapon', auto: false, projectile: true, lob: true, rate: 0.75, mag: 6, reserve: 6,
    damage: 120, headMul: 1, legMul: 1, falloff: [999, 1000, 1], pellets: 1, range: 120,
    spread: { hip: 0.02, ads: 0.006, move: 0.02, air: 0.04, bloom: 0, bloomMax: 0, recover: 1 },
    recoil: { v: 0.035, h: 0.008, drift: 0, recover: 5 },
    reload: 3.2, reloadEmpty: 3.2, draw: 0.7, speed: 0.92, adsZoom: 0.85, adsTime: 0.2, heavy: true, power: true,
    sound: 'gl', noise: 40, tracer: 0, sight: 'iron',
    desc: 'Power weapon: lobs grenades that burst on impact. Arc them over cover.',
  },
  rail: {
    id: 'rail', slot: 0, name: 'RAIL GUN', cls: 'Power weapon', auto: false, bolt: true, rate: 1.4, mag: 4, reserve: 4,
    damage: 160, headMul: 1.5, legMul: 1, falloff: [300, 300, 1], pellets: 1, range: 300, pen: 'rail',
    spread: { hip: 0.02, ads: 0.0, move: 0.02, air: 0.05, bloom: 0, bloomMax: 0, recover: 1 },
    recoil: { v: 0.05, h: 0.01, drift: 0, recover: 5 },
    reload: 3.0, reloadEmpty: 3.0, draw: 0.7, speed: 0.92, adsZoom: 0.6, adsTime: 0.22, heavy: true, power: true,
    sound: 'rail', noise: 60, tracer: 1, railBeam: true, sight: 'dot',
    desc: 'Power weapon: a hitscan slug through walls and everyone in a line.',
  },
  barrett: {
    id: 'barrett', slot: 0, name: 'BARRETT .50', cls: 'Anti-materiel rifle', auto: false, rate: 0.55, mag: 10, reserve: 30,
    damage: 110, headMul: 2.0, legMul: 0.8, falloff: [300, 300, 1], pellets: 1, range: 300, pen: 'heavy', velocity: 760,
    spread: { hip: 0.1, ads: 0.0, move: 0.06, air: 0.14, bloom: 0, bloomMax: 0, recover: 1 },
    recoil: { v: 0.08, h: 0.02, drift: 0, recover: 4 },
    reload: 3.4, reloadEmpty: 3.9, draw: 0.9, speed: 0.85, adsZoom: 0.2, adsTime: 0.3, scope: true, mags: [4, 8], heavy: true,
    sound: 'barrett', noise: 70, tracer: 1,
    desc: 'Semi-auto .50 cal. One body shot kills, and the noise gives you away.',
    stats: { damage: 1, rate: 0.18, accuracy: 0.9, range: 1, mobility: 0.25 },
  },
  rpg: {
    id: 'rpg', slot: 0, name: 'RPG-7', cls: 'Rocket launcher', auto: false, projectile: true, rate: 1.0, mag: 1, reserve: 4,
    damage: 150, headMul: 1, legMul: 1, falloff: [999, 1000, 1], pellets: 1, range: 220,
    spread: { hip: 0.02, ads: 0.004, move: 0.02, air: 0.04, bloom: 0, bloomMax: 0, recover: 1 },
    recoil: { v: 0.03, h: 0.01, drift: 0, recover: 5 },
    reload: 2.6, reloadEmpty: 2.6, draw: 0.8, speed: 0.9, adsZoom: 0.8, adsTime: 0.22, heavy: true,
    sound: 'rpg', noise: 50, tracer: 0, power: true,
    desc: 'Power weapon: unguided rocket. Also in Sandbox.',
    stats: { damage: 1, rate: 0.05, accuracy: 0.6, range: 0.8, mobility: 0.4 },
  },
  deagle: {
    id: 'deagle', slot: 1, name: 'DESERT EAGLE', cls: 'Pistol', auto: false, rate: 0.32, mag: 7, reserve: 35,
    damage: 58, headMul: 2.0, legMul: 0.85, falloff: [30, 60, 0.6], pellets: 1, range: 60, pen: 'light',
    spread: { hip: 0.022, ads: 0.003, move: 0.02, air: 0.06, bloom: 0.012, bloomMax: 0.04, recover: 0.2 },
    recoil: { v: 0.05, h: 0.012, drift: 0, recover: 7 },
    reload: 1.7, reloadEmpty: 2.0, draw: 0.4, speed: 1.0, adsZoom: 0.85, adsTime: 0.12,
    sound: 'deagle', noise: 40, tracer: 1, sight: 'iron',
    desc: 'A headshot kills outright. Seven rounds, heavy kick.',
    stats: { damage: 0.6, rate: 0.3, accuracy: 0.5, range: 0.4, mobility: 0.9 },
  },
  usp: {
    id: 'usp', slot: 1, name: 'USP .45', cls: 'Pistol', auto: false, rate: 0.15, mag: 15, reserve: 75,
    damage: 34, headMul: 2.25, legMul: 0.85, falloff: [30, 60, 0.55], pellets: 1, range: 60, pen: 'light',
    spread: { hip: 0.016, ads: 0.004, move: 0.012, air: 0.05, bloom: 0.007, bloomMax: 0.03, recover: 0.12 },
    recoil: { v: 0.02, h: 0.006, drift: 0, recover: 9 },
    reload: 1.35, reloadEmpty: 1.6, draw: 0.3, speed: 1.05, adsZoom: 0.86, adsTime: 0.1,
    sound: 'pistol', noise: 30, tracer: 1, sight: 'iron',
    desc: 'Reliable sidearm. Fifteen rounds, quick draw.',
    stats: { damage: 0.4, rate: 0.55, accuracy: 0.62, range: 0.3, mobility: 0.95 },
  },
  knife: {
    id: 'knife', slot: 2, name: 'KNIFE', cls: 'Melee', melee: true, rate: 0.45, heavyRate: 1.0,
    damage: 55, heavyDamage: 100, backstab: 200, range: 2.3, draw: 0.25, speed: 1.12, noise: 5,
  },
};

// Power = body damage of one trigger pull (all pellets), shown as a bar scaled to 110.
export function weaponPower(w) {
  const shot = w.damage * (w.pellets || 1);
  return { v: Math.min(1, shot / 110), text: w.pellets > 1 ? `${w.damage}×${w.pellets}` : String(w.damage) };
}
// attachments (3e): picked per gun on the loadout screen (up to 2). Applied to the carrier's copy of the gun's stats.
export const ATTACH = {
  optic: { name: 'Red dot', desc: 'Tighter aim and a little more zoom when aiming.', no: (w) => !!w.scope },
  suppressor: { name: 'Suppressor', desc: 'Much quieter: bots hear you from far less away, no radar blip. Slightly less range.', no: (w) => !!w.silent },
  extmag: { name: 'Extended mag', desc: '+50% magazine, slightly slower reloads.', no: (w) => w.mag <= 1 },
  grip: { name: 'Grip', desc: '25% less recoil, a touch slower to aim.', no: (w) => w.cls === 'Pistol' },
};
export const ATTACH_OK = (id) => { const w = WEAPONS[id]; return !!w && !w.melee && !w.power && !w.projectile && id !== 'rpg'; };
export function withAttachments(id, list) {
  const w = WEAPONS[id]; if (!list || !list.length || !ATTACH_OK(id)) return w;
  const o = { ...w, spread: { ...w.spread }, recoil: { ...w.recoil }, falloff: [...w.falloff], att: list.slice() };
  for (const a of list) {
    if (!ATTACH[a] || ATTACH[a].no(w)) continue;
    if (a === 'optic') { o.spread.ads *= 0.75; o.adsZoom *= 0.9; o.sight = 'dot'; }
    if (a === 'suppressor') { o.noise *= 0.3; o.suppressed = true; o.falloff[0] *= 0.88; o.falloff[1] *= 0.92; }
    if (a === 'extmag') { o.mag = Math.round(w.mag * 1.5); o.reload *= 1.12; o.reloadEmpty *= 1.12; }
    if (a === 'grip') { o.recoil.v *= 0.75; o.recoil.h *= 0.75; o.adsTime *= 1.08; }
  }
  return o;
}
export const PRIMARIES = ['m4', 'ak47', 'scarh', 'mp5', 'vector', 'm870', 'spas12', 'm249', 'mk14', 'l96', 'barrett', 'crossbow'];
export const POWER = ['rpg', 'gl', 'rail'];
export const SECONDARIES = ['usp', 'deagle'];
export const ALL_PRIMARIES = [...PRIMARIES, 'rpg', 'gl', 'rail'];
export const ALL_GUNS = [...PRIMARIES, ...SECONDARIES];

// Weapon slot rules (A6). Bots follow the same rule as the player.
export const SLOT_MODES = {
  classic: { name: 'Standard', guns: 2, desc: 'Primary, sidearm and knife. A pickup replaces the gun in your hands.' },
  overkill: { name: 'Overkill', guns: 3, desc: 'Any three guns and a knife (key {slot4}). A pickup replaces the gun in your hands.', rank: 5 },
};
// Guns a loadout preset gives under a slot mode (always valid, never duplicated)
export function loadoutGuns(preset, mode) {
  if (mode === 'classic') {
    return [PRIMARIES.includes(preset.primary) ? preset.primary : 'm4', SECONDARIES.includes(preset.secondary) ? preset.secondary : 'usp'];
  }
  const out = [];
  for (const id of [preset.primary, preset.secondary, preset.third]) if (ALL_GUNS.includes(id) && !out.includes(id)) out.push(id);
  for (const id of ['m4', 'usp', 'mp5', 'ak47']) if (out.length < SLOT_MODES[mode].guns && !out.includes(id)) out.push(id);
  return out.slice(0, SLOT_MODES[mode].guns);
}

// Killfeed tags for non-gun damage sources
// Scope magnification -> fraction of the base field of view (true optical zoom for a given FOV)
export const magZoom = (fov, mag) => (2 * Math.atan(Math.tan(fov * Math.PI / 360) / mag)) / (fov * Math.PI / 180);

// Weapon names (A7): real names by default, original fictional names when the setting says so.
// WEAPONS[id].name and .desc are getters, so every menu, HUD line and killfeed entry follows the setting.
const FICTIONAL = {
  scarh: 'BR-17 HAMMER', vector: 'VORTEX SMG', crossbow: 'QUIET BOW', gl: 'THUMPER', rail: 'LANCE RAIL', m4: 'AR-4 CARBINE', ak47: 'KR-47', mp5: 'SP-5', m870: 'FIELD PUMP 12', spas12: 'RIOT-12', m249: 'RHINO LMG',
  m2: 'MOUNTED .50', mk14: 'WARDEN DMR', l96: 'LONGBOW .338', barrett: 'THUNDER .50', rpg: 'ROCKET-7', deagle: 'HAND CANNON', usp: 'GUARDIAN .45', knife: 'KNIFE',
};
let nameStyle = 'real';
export function setNameStyle(v) { nameStyle = v === 'fictional' ? 'fictional' : 'real'; }
for (const [id, w] of Object.entries(WEAPONS)) {
  const real = w.name, desc = w.desc;
  delete w.name; delete w.desc;
  Object.defineProperty(w, 'realName', { value: real });
  Object.defineProperty(w, 'fakeName', { value: FICTIONAL[id] || real });
  Object.defineProperty(w, 'name', { get() { return nameStyle === 'fictional' ? this.fakeName : this.realName; }, enumerable: true });
  Object.defineProperty(w, 'desc', { get() { return desc.replace(/\{(\w+)\}/g, (_, k) => WEAPONS[k].name); }, enumerable: true });
}

export const SOURCE_NAMES = { claymore: 'CLAYMORE', sticky: 'STICKY', claws: 'CLAWS', frag: 'FRAG', mortar: 'MORTAR', sentry: 'SENTRY', fall: 'FALL', barrel: 'BARREL', roadkill: 'JEEP', vehicle: 'WRECK' };

// explosion types: radius, max damage, visual size
export const EXPLOSIONS = { sticky: { R: 6, D: 140, big: 0.9 }, frag: { R: 7, D: 135, big: 1 }, mortar: { R: 8, D: 170, big: 1.25 }, rpg: { R: 5.5, D: 150, big: 1 }, barrel: { R: 6.5, D: 140, big: 1.1 } };

export const MAX_UNITS = 20; // players and bots in one match
// A joiner's connection drops and nobody else is left: the match waits this long for them to come back (s, choice 18B)
export const ALONE_WAIT = 15;

// What the host accepts from joiners (net/guard.js), wide on purpose: an honest player must never be refused.
// hitBurst: seconds of non-stop hits that may arrive at once (3 s held up by a lag spike, one more shot of the slowest gun,
// and some room; a longer silence on the line adds its own length). hitAvg: x the gun's own pace over time. guns: how many
// guns' worth of all that a player who keeps switching may need (each gun has its own cooldown). roadkill: seconds
// one run-over counts for. helloSecs: how long a new connection may take to say who it is.
// vehBurst: the same for bullets on a vehicle (s; longer silences add their own length, as above).
// clays: claymores a life (you carry one; one more in case the last life's arrives just after a new round starts).
export const NET_LIMITS = { hitBurst: 5, hitAvg: 1.5, guns: 2, roadkill: 0.1, helloSecs: 20, clays: 2, vehBurst: 1.5 };
export const VEHICLE_CREDIT = 8; // s: a hit on a vehicle still earns the kills when it blows up (same as an assist, DR-B6)
export const GRENADE = { fuse: 3.0, throwSpeed: 17, radius: 7, damage: 135, perLife: 2 };

// Brian (2026-11-21): bots felt too accurate and instant. playerBias lowered (in free-for-all every bot used to prefer
// you over a closer bot), snipers aim longer, vehicle MGs spread wider. New: spot = extra seconds to notice someone per
// 30 m (x1.6 off to the side; none when they shoot you), flinch = aim error multiplier for 0.7 s after being hit,
// vReact / vBurst / vGap = vehicle gunners' reaction time, burst length and pause (they used to fire at once, nonstop).
export const DIFFICULTY = {
  recruit: {
    label: 'RECRUIT', skill: 1, react: [0.9, 1.35], aimErr: 0.11, settle: 1.9, dmgMul: 0.55, burstGap: [0.9, 1.5], burstMul: 0.5,
    turn: 4, speed: 0.92, hearing: 0.55, aggro: 0.15, grenade: 0.0, playerBias: 1, headChance: 0.01, sniperAim: 2.6, mg: 0.1,
    spot: 0.7, flinch: 2.2, vReact: [1.6, 2.4], vBurst: [0.6, 1.0], vGap: [1.4, 2.2],
  },
  easy: { skill: 3,
    label: 'EASY', react: [0.65, 1.0], aimErr: 0.085, settle: 1.4, dmgMul: 0.7, burstGap: [0.7, 1.2], burstMul: 0.6,
    turn: 5, speed: 1, hearing: 0.7, aggro: 0.25, grenade: 0.0, playerBias: 2, headChance: 0.03, sniperAim: 2.1, mg: 0.075,
    spot: 0.5, flinch: 2, vReact: [1.2, 1.8], vBurst: [0.8, 1.3], vGap: [1.1, 1.8],
  },
  normal: {
    label: 'NORMAL', skill: 5, react: [0.45, 0.7], aimErr: 0.068, settle: 1.2, dmgMul: 1, burstGap: [0.4, 0.8], burstMul: 0.85,
    turn: 8, speed: 1, hearing: 1, aggro: 0.5, grenade: 0.1, playerBias: 3, headChance: 0.08, sniperAim: 1.6, mg: 0.045,
    spot: 0.32, flinch: 1.8, vReact: [0.8, 1.3], vBurst: [1.0, 1.6], vGap: [0.8, 1.4],
  },
  hard: {
    label: 'HARD', skill: 7, react: [0.28, 0.42], aimErr: 0.048, settle: 0.8, dmgMul: 1, burstGap: [0.22, 0.5], burstMul: 1,
    turn: 12, speed: 1, hearing: 1.3, aggro: 0.8, grenade: 0.2, playerBias: 5, headChance: 0.15, sniperAim: 1.2, mg: 0.028,
    spot: 0.2, flinch: 1.5, vReact: [0.55, 0.9], vBurst: [1.2, 2.0], vGap: [0.6, 1.0],
  },
  elite: {
    label: 'ELITE', skill: 9.5, react: [0.18, 0.3], aimErr: 0.034, settle: 0.55, dmgMul: 1, burstGap: [0.15, 0.36], burstMul: 1.1,
    turn: 16, speed: 1.04, hearing: 1.5, aggro: 0.9, grenade: 0.26, playerBias: 7, headChance: 0.22, sniperAim: 0.95, mg: 0.018,
    spot: 0.12, flinch: 1.3, vReact: [0.4, 0.65], vBurst: [1.4, 2.4], vGap: [0.45, 0.8],
  },
};
// Infection bots by band (recruit, easy, normal, hard, elite; botSkill() mixes them for the skills in between). They used to
// be the same at every setting, while the bots they hunt shoot worse the easier it is: the easier, the sooner all were lost.
//   speed: x their full speed. sense / ping: how far (m) and how often (s) they know where the nearest survivor is without
//   seeing them. sight: how far they notice somebody (m). rest: seconds of wandering after they are infected or come back.
//   crowd: how much longer that rest gets for every other infected bot (x). wind: seconds within reach before the knife comes. reach (m), dmg (x the knife), health. gap: seconds between stabs.
//   aim / hurt: survivor bots against infected bots: x their aim error, and the least their damage is multiplied by.
export const INF_CROWD = 8; // people and bots in an Infection match these are tuned at (7 bots and you)
export const INFECTED = {
  speed: [0.5, 0.55, 0.65, 0.735, 0.8], sense: [15, 20, 30, 37, 43], ping: [5, 4, 3, 2.6, 2.3], sight: [25, 30, 40, 45, 49],
  rest: [8, 7, 5, 4.4, 3.9], crowd: [1, 0.6, 0.75, 0.64, 0.64], wind: [0.8, 0.6, 0.4, 0.3, 0.2], reach: [1.6, 1.7, 1.8, 1.85, 1.85], gap: [1.5, 1.2, 0.95, 0.9, 0.84],
  dmg: [0.4, 0.55, 0.8, 0.9, 0.96], health: [60, 75, 90, 95, 100], aim: [0.3, 0.35, 0.37, 0.51, 0.62], hurt: [1, 1, 1, 1, 1],
};
// Bot skill 1-10: bands for labels/records, AI numbers interpolated between the anchors above.
export const SKILL_BANDS = [['recruit', 1, 2], ['easy', 3, 4], ['normal', 5, 6], ['hard', 7, 8], ['elite', 9, 10]];
export const skillBand = (n) => (SKILL_BANDS.find(([, a, b]) => n >= a && n <= b) || SKILL_BANDS[2])[0];
export const skillFor = (diff) => (DIFFICULTY[diff] ? Math.round(DIFFICULTY[diff].skill) : 5);
export function botSkill(n) {
  const L = Object.values(DIFFICULTY), x = Math.max(1, Math.min(10, +n || 5));
  let i = 0; while (i < L.length - 2 && x > L[i + 1].skill) i++;
  const A = L[i], B = L[i + 1], k = Math.max(0, Math.min(1, (x - A.skill) / (B.skill - A.skill)));
  const mix = (a, b) => (Array.isArray(a) ? a.map((v, j) => v + (b[j] - v) * k) : typeof a === 'number' ? a + (b - a) * k : a);
  const out = {}; for (const key of Object.keys(B)) out[key] = mix(A[key], B[key]);
  out.inf = {}; for (const key in INFECTED) out.inf[key] = mix(INFECTED[key][i], INFECTED[key][i + 1]);
  out.label = DIFFICULTY[skillBand(Math.round(x))].label; out.skill = x;
  return out;
}
// What bots may do (lobby "Bot rules"; all on by default)
export const BOT_RULES = [['grenades', 'Grenades'], ['streaks', 'Killstreaks'], ['snipers', 'Sniper rifles'], ['vehicles', 'Vehicles'], ['loot', 'Pick up guns'], ['tactics', 'Flank & cover']];
export const botRulesDefault = () => Object.fromEntries(BOT_RULES.map(([k]) => [k, true]));

// Match limits players can choose (score: kills / team score / captures, 0 = no limit, -1 = auto; time: minutes, 0 = no limit)
export const LIMITS = {
  ffa: { score: [10, 15, 20, 30, 50, 0], time: [5, 8, 10, 15, 20, 0] },
  tdm: { score: [-1, 25, 50, 75, 100, 0], time: [5, 10, 15, 20, 0] },
  ctf: { score: [1, 3, 5, 0], time: [5, 10, 15, 20, 0] },
  dom: { score: [100, 150, 250, 0], time: [5, 10, 15, 20, 0] }, koth: { score: [60, 120, 180, 0], time: [5, 10, 15, 0] }, snd: { score: [2, 3, 4, 6] },
  gungame: { time: [5, 10, 15, 0] }, infection: { time: [3, 5, 8, 10] }, sandbox: { time: [0, 5, 10, 15] },
};
// label of the score limit in Match rules and the multiplayer lobby (DR-A13: every mode but two said "Kills to win")
export const scoreLimitLabel = (mode) => ({ tdm: 'Team score to win', ctf: 'Captures to win', dom: 'Points to win', koth: 'Hill seconds to win', snd: 'Rounds to win' }[mode] || 'Kills to win');
// One line of plain rules for Match rules and the lobby (choices 11A and 19A). l = { score, time } as picked there.
export const ruleNote = (mode, l) => mode === 'survival' || mode === 'zombies' ? `If the host leaves, the new host restarts at ${mode === 'zombies' ? 'round' : 'wave'} 1.`
  : mode === 'snd' ? 'If the host leaves: round 1 again, the score stays.'
    : ['ffa', 'tdm', 'ctf', 'dom', 'koth'].includes(mode) && l.score === 0 && l.time === 0 ? 'No limits: it ends only when you quit, with no XP.' : '';
export const limitDefault = (mode, k) => k === 'score' ? (mode === 'tdm' ? -1 : MODES[mode].scoreLimit || 0) : Math.round((MODES[mode].time || 0) / 60);
export const MODES = {
  ffa: {
    id: 'ffa', name: 'FREE FOR ALL', desc: 'Everyone is a target. First to the kill limit wins (normally 20).',
    time: 480, scoreLimit: 20, counts: [3, 5, 7, 9], defaultCount: 5, countLabel: 'Opponents',
  },
  tdm: {
    id: 'tdm', name: 'TEAM DEATHMATCH', desc: 'Your squad against theirs. First team to the kill limit wins.',
    time: 600, counts: [3, 4, 5, 6], defaultCount: 5, countLabel: 'Squad size',
  },
  survival: {
    id: 'survival', name: 'SURVIVAL', desc: 'Hold out against escalating waves. Three lives, no timer.',
    counts: null, lives: 3,
  },
  gungame: {
    id: 'gungame', name: 'GUN GAME', desc: 'Each kill with your gun or knife gives you the next gun. A knife kill also knocks the victim back a tier.',
    time: 600, counts: [3, 5, 7, 9], defaultCount: 5, countLabel: 'Opponents',
  },
  infection: {
    id: 'infection', name: 'INFECTION', desc: 'One player starts infected. Their knife kills spread it. Survivors win at the timer.',
    time: 300, counts: [5, 7, 9, 11], defaultCount: 7, countLabel: 'Bots',
  },
  ctf: {
    id: 'ctf', name: 'CAPTURE THE FLAG', desc: 'Steal their flag and bring it home while yours is safe. First to the capture limit wins (normally 3).',
    time: 600, scoreLimit: 3, teamSize: true, counts: [3, 4, 5, 6], defaultCount: 4, countLabel: 'Squad size',
  },
  dom: {
    id: 'dom', name: 'DOMINATION', desc: 'Hold zones A, B and C. Every zone you own scores. First to the point limit wins (normally 150).',
    time: 600, scoreLimit: 150, teamSize: true, counts: [3, 4, 5, 6], defaultCount: 4, countLabel: 'Squad size',
  },
  koth: {
    id: 'koth', name: 'KING OF THE HILL', desc: 'Hold the hill alone to score each second. It moves every minute.',
    time: 600, scoreLimit: 120, teamSize: true, counts: [3, 4, 5, 6], defaultCount: 4, countLabel: 'Squad size',
  },
  snd: {
    id: 'snd', name: 'SEARCH & DESTROY', desc: 'One life per round. Plant the bomb at A or B, or stop it. First to the round limit wins (normally 4).',
    time: 0, scoreLimit: 4, teamSize: true, counts: [2, 3, 4, 5], defaultCount: 4, countLabel: 'Squad size',
  },
  zombies: {
    id: 'zombies', name: 'ZOMBIES', desc: 'Endless undead rounds. Earn points, buy wall weapons, gamble on the mystery box.',
    counts: null, lives: 3,
  },
  range: {
    id: 'range', name: 'PRACTICE RANGE', desc: 'Its own range: targets at 10 to 100 m, moving targets, damage numbers. Every weapon ({armory}), infinite ammo, no XP.',
    time: 0, counts: null,
  },
  sandbox: {
    id: 'sandbox', name: 'SANDBOX', desc: 'Everything unlocked, no XP. Set your own rules. Press {armory} for the weapon menu.',
    time: 0, counts: [0, 3, 5, 8, 12], defaultCount: 5, countLabel: 'Bots',
  },
};

export const TEAMS = [
  { name: 'TASK FORCE', color: '#5b8fc9', hex: 0x3f6ea8 },
  { name: 'OPFOR', color: '#d4553f', hex: 0xa33a2f },
];

export const BOT_NAMES = ['VIPER', 'GHOST', 'RECON', 'ROOK', 'HAWK', 'NOMAD', 'SABER', 'JACKAL', 'ONYX', 'RAVEN', 'TITAN', 'WOLF', 'BISHOP', 'COBRA'];
export const UNIFORMS = [0x5f6a52, 0x66727b, 0x857b5f, 0x54666a, 0x746b5c, 0x4f5848, 0x6d6255, 0x5a6470, 0x7a7466];
export const ACCENTS = [0xb0573f, 0x3f7fb0, 0xb09a3f, 0x5fa05a, 0x8a4fa8, 0x3fa8a0, 0xa83f6d, 0xc07a32, 0x7d8a94];

export const RANKS = [
  ['Recruit', 0], ['Private', 800], ['Private First Class', 2000], ['Specialist', 3800], ['Corporal', 6000],
  ['Sergeant', 9000], ['Staff Sergeant', 13000], ['Sergeant First Class', 18000], ['Master Sergeant', 24000],
  ['Sergeant Major', 31000], ['Second Lieutenant', 40000], ['First Lieutenant', 50000], ['Captain', 62000],
  ['Major', 76000], ['Lieutenant Colonel', 92000], ['Colonel', 110000], ['Brigadier General', 130000],
  ['Major General', 155000], ['Lieutenant General', 185000], ['General', 220000],
].map(([name, xp], i) => ({ i, name, xp }));

export const CAMOS = [
  { id: 'std', name: 'Factory', rank: 0, base: '#23292d', spots: [] },
  { id: 'desert', name: 'Desert', rank: 2, base: '#a89069', spots: ['#c4ad83', '#7d6a4c'] },
  { id: 'wood', name: 'Woodland', rank: 4, base: '#4d5739', spots: ['#2f3624', '#6f6a45', '#1f2218'] },
  { id: 'urban', name: 'Urban', rank: 7, base: '#6c7277', spots: ['#9aa0a4', '#3d4245'] },
  { id: 'arctic', name: 'Arctic', rank: 10, base: '#c9cfd3', spots: ['#8f989e', '#e9ecee'] },
  { id: 'crimson', name: 'Crimson', rank: 13, base: '#5e2321', spots: ['#8a3431', '#2e1312'] },
  { id: 'gold', name: 'Gold', rank: 17, base: '#b8913e', spots: ['#e0c06a', '#8a6a24'], metal: true },
];

export const XP = {
  kill: 100, headshot: 50, melee: 75, grenade: 75, longshot: 50, double: 50, triple: 100, multi: 150,
  firstBlood: 75, revenge: 50, assist: 40, streakEnd: 75, wave: 150, win: 500, complete: 200, survivor: 100,
  noscope: 150, quickscope: 100, spin: 300, nutcracker: 75, wallbang: 75, collateral: 150, pointBlank: 25, lastStand: 50, airborne: 50, carePackage: 0,
};
// medals with their own banner + sound (the rest are XP popups); also counted in Career's medal case
export const MEDALS = { noscope: 'No-scope', quickscope: 'Quickscope', spin: '360 No-scope', nutcracker: 'Nutcracker', wallbang: 'Wallbang', collateral: 'Collateral', pointBlank: 'Point blank', lastStand: 'Last stand', airborne: 'Airborne', longshot: 'Longshot', headshot: 'Headshot', revenge: 'Revenge', streakEnd: 'Buzzkill' };
const BIG_MEDALS = ['noscope', 'spin', 'nutcracker', 'collateral'];
export const isBigMedal = (k) => BIG_MEDALS.includes(k);

export const STREAKS = [
  { kills: 3, id: 'uav', name: 'RECON UAV', desc: 'Reveals enemies on the radar', duration: 25, auto: true,
    how: 'Starts on its own. For 25 seconds every enemy shows on your radar as a red dot, even behind walls.' },
  { kills: 5, id: 'mortar', name: 'MORTAR STRIKE', desc: 'Shells the spot you aim at',
    how: 'Look at the ground or a rooftop and press {streak}. Six shells land around that spot over a few seconds. Keep clear: they can hit you too.' },
  { kills: 7, id: 'sentry', name: 'SENTRY GUN', desc: 'Auto-turret that guards a position', duration: 35,
    how: 'Press {streak} to set a turret down just in front of you. It shoots any enemy it can see for 35 seconds.' },
  { kills: 4, id: 'cuav', name: 'COUNTER-UAV', desc: 'Jams enemy radar', duration: 25, auto: true,
    how: 'Starts on its own. For 25 seconds enemy players only see static on their radar.' },
  { kills: 6, id: 'care', name: 'CARE PACKAGE', desc: 'Supply crate from the sky', how: 'Aim at open ground and press {streak}. A crate drops there; walk up and press {use}: a random reward (ammo and health, or another killstreak).' },
  { kills: 9, id: 'chopper', name: 'ATTACK CHOPPER', desc: 'Gunship helicopter circles and hunts', duration: 40, how: 'Press {streak}. A helicopter circles the map for 40 seconds and shoots enemies it sees. It can be shot down.' },
  { kills: 11, id: 'air', name: 'AIRSTRIKE', desc: 'Bombs in a line where you look', how: 'Look along the line you want hit and press {streak}. Six bombs land along it, from about ten metres in front of you.' },
  { kills: 15, id: 'gunship', name: 'GUNSHIP', desc: 'Heavy cannon from above', duration: 30, how: 'Press {streak}. For 30 seconds a gunship fires heavy rounds at enemies out in the open.' },
];
export const STREAK_PICKS = ['uav', 'mortar', 'sentry']; // default picks (bots always use these)
export const streakDef = (id) => STREAKS.find((s) => s.id === id);

export const STREAK_RULES = [
  'Killstreaks count kills in one life. Dying resets the count to zero.',
  'Kills made by your killstreaks don’t add to your streak.',
  'An earned reward waits until you use it, even if you die, until the match ends.',
  'Bots earn and use Recon UAV, Mortar strike and Sentry gun.',
];

export const PICKUP = { health: 50, respawn: 25 };
// Phone host mode (Brian, A3 2026-11-19): a phone host starts with at most this many bots (team modes: per side), because
// the host's device runs every bot for everyone. Used when a phone opens a room and when one takes over a match (MP-2).
export const PHONE_HOST_BOTS = { ffa: 3, gungame: 3, infection: 5, tdm: 3, ctf: 3, dom: 3, koth: 3, snd: 3 };

export const SANDBOX_RULES = [
  ['teams', 'Team play'], ['infAmmo', 'Infinite ammo'], ['god', 'God mode'], ['lowGrav', 'Low gravity'],
  ['oneShot', 'One-shot kills'], ['headshots', 'Headshots only'], ['knife', 'Knives only'], ['passive', 'Passive bots (target practice)'],
];

// Multiplayer skins (Phase 7c), unlocked by rank index. Co-op and FFA show the full look; TDM keeps team uniforms (helmet only).
export const SKINS = {
  uniform: [['olive', 'Olive', 0x5f6a52, 0], ['slate', 'Slate', 0x66727b, 0], ['khaki', 'Khaki', 0x857b5f, 1], ['navy', 'Navy', 0x3b4a63, 3], ['urban', 'Urban grey', 0x6c7277, 5],
    ['black', 'Black ops', 0x2a2e31, 7], ['arctic', 'Arctic', 0xb9c0c4, 10], ['crimson', 'Crimson', 0x6a2a26, 13], ['royal', 'Royal blue', 0x2f4f8a, 16]],
  pattern: [['plain', 'Plain', null, 0], ['wood', 'Woodland', [0x2f3624, 0x6f6a45], 2], ['desert', 'Desert', [0xc4ad83, 0x7d6a4c], 4], ['city', 'Urban', [0x9aa0a4, 0x3d4245], 6],
    ['tiger', 'Tiger stripe', [0x1f2218, 0x8a7a4a], 9], ['digital', 'Digital', [0x445566, 0x8899aa], 12], ['gold', 'Gold', [0xe0c06a, 0x8a6a24], 18]],
  helmet: [['olive', 'Olive', 0x4a5340, 0], ['tan', 'Tan', 0x8a7a58, 2], ['black', 'Black', 0x1e2124, 4], ['white', 'White', 0xd8dcdc, 8], ['red', 'Red', 0x7a2a24, 11], ['gold', 'Gold', 0xb8913e, 17]],
};
// resolve a skin choice ({ uniform, pattern, helmet } ids) to soldier colours
export function skinLook(sk) {
  const f = (list, id) => list.find((e) => e[0] === id) || list[0];
  sk = sk || {};
  return { uniform: f(SKINS.uniform, sk.uniform)[2], pattern: f(SKINS.pattern, sk.pattern)[2] || null, helmet: f(SKINS.helmet, sk.helmet)[2], ...operatorLook(sk.op) };
}

// Rev 3b gear (free for now; price fields ready for a later shop)
export const NADES = {
  frag: { name: 'Frag', desc: 'Bounces. Hold it to shorten the fuse, let go to throw. Big blast.', price: 0 },
  flash: { name: 'Flashbang', desc: 'Blinds anyone near it, most if they look at it, and stuns bots for a few seconds. No damage.', price: 0 },
  smoke: { name: 'Smoke', desc: 'Thick cloud for 13 s. Bots cannot see through it.', price: 0 },
  sticky: { name: 'Sticky', desc: 'Sticks to the first thing it touches (people too). Short fuse.', price: 0 },
};
export const EQUIPMENT = { none: { name: 'None', desc: 'Travel light.', price: 0 }, claymore: { name: 'Claymore', desc: 'Directional mine ({equip}). Trips on enemies in front of it. One per life, two set at most.', price: 0 } };
export const VESTS = {
  light: { name: 'Light vest', desc: '7% faster on foot. No armour.', speed: 1.07, price: 0 },
  standard: { name: 'Standard vest', desc: 'Balanced.', speed: 1, price: 0 },
  heavy: { name: 'Heavy vest', desc: '20% less body damage (12% vs blasts), 7% slower. Headshots ignore it.', speed: 0.93, price: 0 },
};
export const BELTS = {
  none: { name: 'Plain belt', desc: 'Nothing extra.', price: 0 },
  bandolier: { name: 'Bandolier', desc: '50% more spare ammo.', price: 0, ammo: 1.5 },
  grenadier: { name: 'Grenadier', desc: 'One extra grenade per life.', price: 0 },
  quickdraw: { name: 'Quickdraw', desc: 'Weapon swaps 35% faster.', price: 0 },
};

// Operators (look only): body build, skin tone, hair, open face or scarf. Bots pick at random.
export const OPERATORS = [
  { id: 'rex', name: 'Rex', body: 'm', skin: 0xb08c70, hair: 0x2b2620, hairStyle: 'short', beard: true, face: 'open' },
  { id: 'ava', name: 'Ava', body: 'f', skin: 0xd2a684, hair: 0x3b2a1f, hairStyle: 'pony', face: 'open' },
  { id: 'dante', name: 'Dante', body: 'm', skin: 0x6e4630, hair: 0x111111, hairStyle: 'short', face: 'wrap' },
  { id: 'mara', name: 'Mara', body: 'f', skin: 0x8d5a3b, hair: 0x161210, hairStyle: 'bun', face: 'open' },
  { id: 'jonas', name: 'Jonas', body: 'm', skin: 0xd8b494, hair: 0x8a6a3a, hairStyle: 'short', beard: true, face: 'wrap' },
  { id: 'kira', name: 'Kira', body: 'f', skin: 0xe1b896, hair: 0xa8743a, hairStyle: 'pony', face: 'wrap' },
];
export const operatorLook = (id) => { const o = OPERATORS.find((q) => q.id === id) || OPERATORS[0]; return { body: o.body, skin: o.skin, hair: o.hair, hairStyle: o.hairStyle, beard: !!o.beard, face: o.face }; };
