// PF-3 (Duet find pass, 2026-12): objects that leave the scene (CTF flags, Zombies buy stations and power-ups, the S&D
// bomb, sentries, choppers, claymores, pickups) must free their own GPU geometry, materials and textures, and must
// leave shared ones alone (cached gun and vehicle models, the claymore body, the smoke texture, the sprite quad).
// Checks src/engine/dispose.js with real three.js objects, and that every removal point uses it.
// No browser: node tests/dispose.mjs
import * as THREE from 'three';
import fs from 'fs';
import { disposeObject, shared } from '../src/engine/dispose.js';
const fails = [], out = {};
const check = (n, ok, info) => { out[n] = ok ? 'ok' : 'FAIL ' + JSON.stringify(info); if (!ok) fails.push(n); };
const freed = new Map(), watch = (r, name) => { r.addEventListener('dispose', () => freed.set(name, (freed.get(name) || 0) + 1)); return r; };

// a station-like group: own box + own material, a canvas label sprite, a gun on a shared (cached) geometry, a part on a
// shared material that holds a texture, one material used by two meshes, and a multi-material mesh
const scene = new THREE.Scene(), g = new THREE.Group(); scene.add(g);
const ownGeo = watch(new THREE.BoxGeometry(1, 1, 1), 'ownGeo'), ownMat = watch(new THREE.MeshStandardMaterial(), 'ownMat');
g.add(new THREE.Mesh(ownGeo, ownMat));
const labTex = watch(new THREE.Texture(), 'labTex'), labMat = watch(new THREE.SpriteMaterial({ map: labTex }), 'labMat');
const label = new THREE.Sprite(labMat); g.add(label); watch(label.geometry, 'spriteQuad');
const gunGeo = watch(shared(new THREE.BoxGeometry(0.2, 0.2, 1)), 'gunGeo'), gunTint = watch(new THREE.MeshStandardMaterial({ emissive: 0x333333 }), 'gunTint');
const sub = new THREE.Group(); g.add(sub); sub.add(new THREE.Mesh(gunGeo, gunTint));
const shTex = watch(new THREE.Texture(), 'sharedMatTex'), shMat = watch(shared(new THREE.MeshBasicMaterial({ map: shTex })), 'sharedMat');
g.add(new THREE.Mesh(watch(new THREE.BoxGeometry(0.1, 0.1, 0.1), 'legGeo'), shMat));
const twice = watch(new THREE.MeshBasicMaterial(), 'twiceMat');
g.add(new THREE.Mesh(watch(new THREE.BoxGeometry(), 'c1Geo'), twice)); g.add(new THREE.Mesh(watch(new THREE.BoxGeometry(), 'c2Geo'), twice));
const sharedTex = watch(shared(new THREE.Texture()), 'smokeTex');
g.add(new THREE.Sprite(watch(new THREE.SpriteMaterial({ map: sharedTex }), 'smokeMat')));
g.add(new THREE.Mesh(watch(new THREE.BoxGeometry(), 'multiGeo'), [watch(new THREE.MeshBasicMaterial(), 'mA'), watch(new THREE.MeshBasicMaterial(), 'mB')]));

disposeObject(g);
check('taken out of the scene', !g.parent && !scene.children.includes(g), scene.children.length);
for (const n of ['ownGeo', 'ownMat', 'labTex', 'labMat', 'gunTint', 'legGeo', 'c1Geo', 'c2Geo', 'smokeMat', 'multiGeo', 'mA', 'mB']) check(`own ${n} disposed once`, freed.get(n) === 1, freed.get(n) || 0);
check('a material used twice is disposed once', freed.get('twiceMat') === 1, freed.get('twiceMat') || 0);
for (const n of ['gunGeo', 'sharedMat', 'sharedMatTex', 'smokeTex', 'spriteQuad']) check(`shared ${n} left alone`, !freed.has(n), freed.get(n));

// a lone mesh with no parent, and nothing at all, are fine
{ const m = new THREE.Mesh(watch(new THREE.PlaneGeometry(), 'blobGeo'), watch(new THREE.MeshBasicMaterial(), 'blobMat')); disposeObject(m); disposeObject(null); disposeObject(undefined);
  check('a mesh outside the scene (chopper shadow) is freed', freed.get('blobGeo') === 1 && freed.get('blobMat') === 1, [freed.get('blobGeo'), freed.get('blobMat')]); }
// the heli parts: the shared models stay usable after a chopper goes down
{ const hull = shared(new THREE.BoxGeometry()), vMat = shared(new THREE.MeshStandardMaterial()); watch(hull, 'hull'); watch(vMat, 'vMat');
  const root = new THREE.Group(); root.add(new THREE.Mesh(hull, vMat)); const disc = new THREE.Mesh(watch(new THREE.CircleGeometry(4, 8), 'disc'), watch(new THREE.MeshBasicMaterial(), 'discMat')); root.add(disc);
  disposeObject(root); check('chopper: own rotor disc freed, shared hull and paint kept', freed.get('disc') === 1 && freed.get('discMat') === 1 && !freed.has('hull') && !freed.has('vMat'), [...freed.keys()]); }

// every removal point uses it, and the cached models are marked shared
const src = (f) => fs.readFileSync(new URL('../src/' + f, import.meta.url), 'utf8');
const has = (f, re, n) => check(n, re.test(src(f)), f);
has('game/modes.js', /function disposeFlags\(\) \{ for \(const f of flags\) \{ disposeObject\(f\.mesh\); disposeObject\(f\.ring\);/, 'CTF flags and rings are disposed');
has('game/modes.js', /const disposeAll = \(list\) => \{ for \(const o of list\) disposeObject\(o\.mesh\);/, 'Zombies stations and power-ups are disposed (rematch)');
has('game/modes.js', /function dropPowerup\(i\) \{ const p = powerups\[i\]; disposeObject\(p\.mesh\);/, 'a taken or expired power-up is disposed');
has('game/modes.js', /if \(i >= 0\) \{ disposeObject\(powerups\[i\]\.mesh\); powerups\.splice/, 'a joiner disposes the power-up the host removed');
has('game/objectives.js', /function clearBomb\(\) \{ if \(bomb && bomb\.mesh\) disposeObject\(bomb\.mesh\.g\);/, 'the S&D bomb is disposed every round');
has('game/objectives.js', /function disposeZones\(list\) \{ for \(const z of list\) disposeObject\(z\.g\);/, 'zones use the same helper');
has('entities/streaks.js', /function explodeSentry\(s\) \{ disposeObject\(s\.mesh\);/, 'a sentry is disposed when it goes');
has('entities/streaks.js', /for \(const s of streakState\.sentries\) disposeObject\(s\.mesh\);/, 'sentries are disposed on a rematch');
has('entities/streaks.js', /const freeChopper = \(c\) => \{ disposeObject\(c\.m\.root\); disposeObject\(c\.m\.blob\); \};/, 'a chopper frees its own parts');
check('choppers use freeChopper when downed and on a rematch', (src('entities/streaks.js').match(/freeChopper\(c\)/g) || []).length >= 2 && !/G\.scene\.remove\(c\.m\.root\)/.test(src('entities/streaks.js')), 'streaks.js');
has('entities/gear.js', /claymores\.splice\(i, 1\); disposeObject\(c\.mesh\);\n/, 'a claymore is disposed when it goes');
has('entities/gear.js', /for \(const c of claymores\) disposeObject\(c\.mesh\);/, 'claymores are disposed on a rematch');
has('entities/gear.js', /shared\(clGeo\); shared\(clMat\);/, 'the shared claymore body is marked shared');
has('entities/gear.js', /smokeTex = shared\(new THREE\.CanvasTexture/, 'the shared smoke texture is marked shared');
has('entities/pickups.js', /export function clearPickups\(\) \{ for \(const p of pickups\) disposeObject\(p\.g\);/, 'pickups are disposed when the map changes');
has('entities/soldier.js', /gunCache\.set\(id, shared\(g\)\)/, 'cached gun models (wall-buys) are marked shared');
check('the shared gun material is marked shared', (src('entities/soldier.js').match(/gunMat = shared\(new THREE\.MeshStandardMaterial/g) || []).length === 2, 'soldier.js');
has('entities/vehicles.js', /\[jeepGeo, wheelGeo, mgGeo, vMat\]\.forEach\(shared\)/, 'vehicle models are marked shared');
has('entities/vehicles.js', /Object\.values\(heliGeo\)\.forEach\(shared\)/, 'heli models are marked shared');
has('entities/vehicles.js', /glassM = shared\(new THREE\.MeshStandardMaterial/, 'the canopy glass is marked shared');

console.log(JSON.stringify(out, null, 1)); console.log(fails.length ? 'FAILED: ' + fails.join(', ') : 'ALL OK dispose');
process.exitCode = fails.length ? 1 : 0;
