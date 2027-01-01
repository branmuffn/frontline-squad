// The check of January 2027 (CK-*): whole matches in plain node (three.js and the small fake page of tests/fakedom.mjs, no
// browser). node tests/check0101.mjs
//  - CK-1 Domination, King of the Hill, Search & Destroy: every bot gets a spot it can walk to, on every map. On Radar the
//    middles of A and C lie in a fuel tank, and on other maps up to a third of the spots were in a crate or wall: no path
//    led there, and the bots ran straight at the walls.
//  - CK-2 A Mac never tells about a key let go while Cmd is down: it stayed on (walking by itself) until pressed again.
//  - CK-3 A friend who came in with copy-paste codes and presses Leave: the goodbye goes out before the line closes. It was
//    cut off, so the host read it as a dropped line and waited 15 s for them to come back.
//  - CK-4 Sound comes back after a phone call or Siri on an iPhone ('interrupted', not only 'suspended').
//  - CK-5 "Reduce motion" on the device: banners, the countdown and XP lines still show as long as before.
//  - CK-6 A blue driver brushing a teammate isn't slowed down (a red one wasn't either).
//  - CK-7 A bot waits 5 s for a busy ladder at any frame rate (it was 2 s at 144 fps and 10 s at 30).
//  - CK-8 Messages from a joiner: barrels take one bullet's worth at the gun's rate and only from someone alive; doors open
//    for someone near; asking for the start again and again, or Ready on and off, doesn't flood the room.
//  - CK-9 A killstreak reward with an unknown name (from a host) is ignored; every kill and streak after it broke off half way.
import { dom } from './fakedom.mjs';
import * as THREE from 'three';
import fs from 'fs';
const SRC = new URL('../src/', import.meta.url), load = (f) => import(new URL(f, SRC)), read = (f) => fs.readFileSync(new URL(f, SRC), 'utf8');
const fails = [], out = {};
const check = (n, ok, info) => { out[n] = ok ? 'ok' : 'FAIL ' + JSON.stringify(info); if (!ok) fails.push(n); };
const on = {}, listen = (k, f) => (on[k] || (on[k] = [])).push(f), fire = (k, e) => (on[k] || []).forEach((f) => f(e));
globalThis.addEventListener = listen; document.addEventListener = listen; void dom;
let clock = 1; Object.defineProperty(globalThis, 'performance', { value: { now: () => clock * 1000 }, configurable: true });

const any = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : any), set: () => true, apply: () => any, construct: () => any });
const sound = { state: 'suspended', resumed: 0, sampleRate: 100, createBuffer: () => ({ getChannelData: () => [] }), resume() { sound.resumed++; return Promise.resolve(); }, suspend: () => Promise.resolve() };
globalThis.AudioContext = function () { return new Proxy(sound, { get: (t, k) => (k in t ? t[k] : any) }); };

const { G } = await load('core/state.js'), { loadProfile, setMapIds } = await load('core/storage.js'), { MAP_LIST } = await load('world/maps/index.js');
setMapIds(MAP_LIST.map((d) => d.id)); loadProfile();
// what engine/render.js makes, without drawing
Object.assign(G, { renderer: any, scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(75, 2, 0.05, 230), vmScene: new THREE.Scene(), vmCamera: new THREE.PerspectiveCamera(), vmHemi: new THREE.HemisphereLight(), vmLight: new THREE.DirectionalLight(), muzzleLight: new THREE.PointLight(), flashLight: new THREE.PointLight(), state: 'menu', now: 0, realTime: 0 });
const M = await load('game/match.js'), nav = await load('world/nav.js'), { initInput, input } = await load('core/input.js'), V = await load('entities/vehicles.js'), AI = await load('entities/ai.js'), A = await load('engine/audio.js');
const net = await load('net/net.js'), { Link } = await load('net/transport.js'), S = net.session;
(await load('engine/fx.js')).initFx(); (await load('ui/hud.js')).initHud(); (await load('entities/viewmodel.js')).initViewmodel();
const start = (cfg) => { G.profile.lobby.vehicles = !!cfg.vehicles; M.startMatch({ skill: 5, count: 3, ...cfg }); G.state = 'playing'; };

// ---- CK-1
{
  const lost = {};
  for (const { id: map } of MAP_LIST) for (const mode of ['dom', 'koth', 'snd']) {
    if (map === 'range' || map === 'custom') continue;
    start({ mode, map }); const H = G.match.hook; let bad = 0, n = 0, out = 0;
    for (let turn = 0; turn < (mode === 'koth' ? 4 : 1); turn++) { // the hill moves through its four places
      if (turn) { G.now += 61; H.update(0); }
      const zones = []; G.scene.traverse((o) => { if (o.geometry && o.geometry.type === 'RingGeometry' && o.parent.parent === G.scene) zones.push([o.parent.position, o.geometry.parameters.outerRadius]); });
      for (let i = 1; i <= 120; i++) { // from somewhere near each zone, for either side
        const near = zones[i % zones.length][0], g = H.botGoal({ id: i, team: i & 1, x: near.x, y: near.y, z: near.z, alive: true });
        n++; if (!nav.nearestNode(g.x, g.y, g.z)) bad++; if (!zones.some(([p, r]) => Math.hypot(p.x - g.x, p.z - g.z) < r - 0.6)) out++;
      }
    }
    if (bad || out || n < 60) lost[map + ' ' + mode] = `${bad} of ${n} in a wall, ${out} outside the zone`;
  }
  check('CK-1 every bot has a spot in the zone it can walk to, in every mode and on every map', !Object.keys(lost).length, lost);
}

// ---- CK-2
{
  const canvas = { addEventListener() {} }, ups = [];
  initInput(canvas, { inGame: () => true, onKeyDown() {}, onKeyUp: (c) => ups.push(c), onBlur() {} });
  const key = (k, code, o = {}) => fire(k, { code, key: code, target: { tagName: 'BODY' }, preventDefault() {}, stopPropagation() {}, ...o });
  key('keydown', 'KeyW'); key('keydown', 'KeyG'); key('keydown', 'MetaLeft', { key: 'Meta', metaKey: true }); // ... W and G are let go here: a Mac says nothing
  key('keyup', 'MetaLeft', { key: 'Meta' });
  check('CK-2 keys let go while Cmd was down are off once Cmd is up', !input.keys.KeyW && !input.keys.KeyG, { ...input.keys });
  check('CK-2 a grenade held then is thrown, as by letting go of its key', ups.includes('KeyG') && ups.includes('KeyW'), ups);
  key('keydown', 'KeyW'); key('keydown', 'ShiftLeft', { key: 'Shift' }); key('keyup', 'ShiftLeft', { key: 'Shift' });
  check('CK-2 other keys still let go only of themselves', input.keys.KeyW === true && !input.keys.ShiftLeft, { ...input.keys });
  key('keyup', 'KeyW');
}

// ---- CK-3
{
  const log = []; S.link = { send: (m) => log.push(m.t), close: () => log.push('close') }; S.reply = { close: () => log.push('cut') }; S.role = 'client'; S.client = true;
  net.leave(true); const first = log.slice(); await new Promise((r) => setTimeout(r, 260));
  check('CK-3 Leave after copy-paste codes: bye first, the line closes a moment later', first.join() === 'bye' && log.join() === 'bye,close', { first, log });
  const l2 = []; S.reply = { close: () => l2.push('cut') }; net.leave(true);
  check('CK-3 Back before the host pasted the reply still drops the code at once', l2.join() === 'cut' && S.reply === null, l2);
}

// ---- CK-4
{
  A.initAudio(); const again = (state, how) => { sound.state = state; sound.resumed = 0; how(); return sound.resumed; };
  const tap = ['interrupted', 'suspended', 'running'].map((x) => again(x, A.initAudio)), back = ['interrupted', 'suspended', 'running'].map((x) => again(x, () => fire('visibilitychange', {})));
  check('CK-4 a start or a tap wakes the sound after an interruption', tap.join() === '1,1,0', tap);
  check('CK-4 coming back to the page does too', back.join() === '1,1,0', back);
}

// ---- CK-5
{
  const css = read('styles.css').replace(/\/\*[\s\S]*?\*\//g, ''), at = css.indexOf('prefers-reduced-motion: reduce'), open = css.indexOf('{', at); let i = open + 1, d = 1; while (d) { const c = css[i++]; d += c === '{' ? 1 : c === '}' ? -1 : 0; }
  const calm = css.slice(open + 1, i - 1), rule = (s) => (calm.match(/[^{}]+\{[^}]*\}/g) || []).filter((r) => r.split('{')[0].split(',').some((x) => x.trim() === s)).join(' ');
  const frames = (n) => { const a = css.indexOf(`@keyframes ${n} {`); return a < 0 ? '' : css.slice(a, css.indexOf('} }', a)); };
  for (const s of ['#banner.show', '#center.pop', '.xp']) { const r = rule(s), n = (/animation-name:\s*([\w-]+)/.exec(r) || [])[1]; check(`CK-5 reduced motion: ${s} stays up as long as always, without moving`, !/animation-duration|animation:/.test(r) && !!n && /0%, 85% \{ opacity: 1; \}/.test(frames(n)) && !/transform/.test(frames(n)), r); }
  check('CK-5 reduced motion: nothing that repeats runs at 0.01 s (it flickered)', ['.nadewarn i', '.load-bar i'].every((s) => /animation: none/.test(rule(s))), calm);
}

// ---- CK-6
{
  const brush = (team) => {
    start({ mode: 'tdm', map: 'gorge', vehicles: true }); const P = G.player, v = V.vehicles.find((q) => q.alive && !q.spec.fly); P.team = team; P.alive = true; v.seats.fill(null); v.team = undefined;
    G.units = [P]; P.vehicle = null; if (!V.enterVehicle(P, v, 0)) return 'no seat';
    const go = (mate) => { v.speed = 10; if (mate) { const f = [-Math.sin(v.yaw), -Math.cos(v.yaw)]; G.units = [P, { ...mate, x: v.x + f[0], z: v.z + f[1], y: v.y }]; } else G.units = [P]; V.playerVehicle(P, 1 / 60); return v.speed; };
    const at = [v.x, v.y, v.z, v.yaw], back = () => { [v.x, v.y, v.z, v.yaw] = at; }, free = go(null); back();
    return go({ id: 900, name: 'MATE', team, alive: true, health: 100, maxHealth: 100, h: 1.8, r: 0.35, damagers: new Map(), protectUntil: 0 }) - free;
  };
  const blue = brush(0), red = brush(1);
  check('CK-6 driving into a teammate costs no speed, blue or red', blue === 0 && red === 0, { blue, red });
}

// ---- CK-7
{
  const wait = (fps) => {
    start({ mode: 'tdm', map: 'gorge' }); const L = (G.world.ladders || [])[0], u = G.bots[0], o = G.bots[1]; G.bots = [u]; G.units = [G.player, u, o]; G.player.alive = false;
    const a = [u.x, u.y, u.z], b = [u.x, u.y + 4, u.z]; a.ladder = b.ladder = L;
    Object.assign(o, { x: L.x, y: 2, z: L.z, alive: true, onLadder: true });
    Object.assign(u.brain, { path: [a, b], pathI: 0, pathReq: null, state: 'patrol', target: null, thinkAt: Infinity, ladderWait: 0, climb: null, stuck: 0 });
    const t0 = G.now; while (u.brain.pathI === 0 && G.now - t0 < 20) { G.now += 1 / fps; u.x = a[0]; u.z = a[2]; u.brain.stuck = 0; u.brain.path = [a, b]; AI.updateBots(1 / fps); } return G.now - t0;
  };
  const t = [30, 60, 144].map(wait);
  check('CK-7 the wait at a busy ladder is 5 s at 30, 60 and 144 fps', t.every((s) => Math.abs(s - 5) < 0.2), t);
}

// ---- CK-8
{
  globalThis.__NET_OPTS = { nobroker: true }; G.mp = null;
  net.init({ deploy: start, abort() {}, pickSpawn: (u) => M.pickSpawn(u) }); net.setUi({ status() {}, players() {}, code() {} });
  net.hostOpen('HOST', { mode: 'tdm', map: 'yard', skill: 5, count: 0, limits: {}, bots: {} }, null);
  const got = [], join = async (name) => { const L = new Link((s) => got.push([name, JSON.parse(s).t]), () => true, null, null); S.invite = { accept: async () => L, close() {} }; await net.hostAccept('x'); const say = (o) => L._recv(JSON.stringify(o)); say({ t: 'hello', name, v: 2, dev: 'pc', ack: 1 }); say({ t: 'ready', on: 1 }); return say; };
  const ann = await join('ANN'), ben = await join('BEN'); void ben;
  check('CK-8 (the match with two joiners starts)', net.hostStart() === true && S.remotes.length === 2, net.notReady());
  const r = S.remotes[0], u = r.unit, cols = G.world.barrelCols, alive = () => cols.filter((c) => !c.dead).length, all = alive(), later = (s) => { clock += s; };
  u.alive = false; cols.forEach((c, i) => ann({ t: 'brl', i, a: 499 })); check('CK-8 barrels: nothing from someone who is down', all > 2 && alive() === all, { all, left: alive() });
  u.alive = true; u.weapon = 'm4'; later(5); for (let k = 0; k < 3; k++) ann({ t: 'brl', i: 0, a: 28 });
  check('CK-8 barrels: real shots still set one off', cols[0].dead === true, cols[0].hp);
  const c = cols[1]; c.hp = 1e6; later(5); for (let k = 0; k < 1000; k++) ann({ t: 'brl', i: 1, a: 499 });
  check('CK-8 barrels: 1000 x 499 at once count as a few seconds of fire', 1e6 - c.hp > 0 && 1e6 - c.hp < 1e4, 1e6 - c.hp);
  // doors
  start({ mode: 'tdm', map: 'gorge', count: 0 }); const d = (G.world.doors || [])[0], R = S.remotes[0], w = R.unit; later(5); const was = d && d.target;
  if (d && w) {
    Object.assign(w, { x: d.x + 40, z: d.z, y: d.y, alive: true }); ann({ t: 'door', i: 0 }); const far = d.target;
    Object.assign(w, { x: d.x + 1.5, z: d.z }); ann({ t: 'door', i: 0 }); const near = d.target;
    check('CK-8 doors: only for someone near', far === was && near !== was, { was, far, near });
  } else check('CK-8 doors: the map has one', false, { d: !!d, w: !!w });
  // floods
  const count = (t, n = 'BEN') => got.filter((g) => g[0] === n && g[1] === t).length;
  later(30); got.length = 0; for (let i = 0; i < 200; i++) ann({ t: 'need' }); check('CK-8 200 x "need" at once: the room hears a few rosters, not 200', count('ro') <= 3 && count('start', 'ANN') >= 1, { ro: count('ro'), start: count('start', 'ANN') });
  got.length = 0; let ok = 0; for (let i = 0; i < 10; i++) { later(2); const b = count('start', 'ANN'); ann({ t: 'need' }); ok += count('start', 'ANN') > b ? 1 : 0; } check('CK-8 asking every 2 s, as the game does, is always answered', ok === 10, ok);
  later(30); got.length = 0; for (let i = 0; i < 200; i++) ann({ t: 'ready', on: i & 1 }); check('CK-8 200 x Ready at once: a few lobby lists, not 200', count('lobby') <= 12 && count('lobby') > 0, count('lobby'));
  later(3); ann({ t: 'ready', on: 1 }); check('CK-8 Ready still counts after that (the page sends it again)', S.remotes[0].ready === true, S.remotes[0].ready);
}

// ---- CK-9
{
  G.mp = null; start({ mode: 'tdm', map: 'yard' }); const K = await load('entities/streaks.js'), give = (id) => { try { K.grantStreak(id); return 'fine'; } catch (e) { return e.message; } };
  const odd = ['no-such-reward', '__proto__', undefined, 7].map(give), then = give('sentry');
  check('CK-9 a reward that does not exist is never kept; a real one still comes', odd.every((x) => x === 'fine') && then === 'fine' && K.streakState.ready.join() === 'sentry', { odd, then, ready: K.streakState.ready });
}

console.log(JSON.stringify(out, null, 1)); console.log(fails.length ? 'FAILED: ' + fails.join(', ') : 'ALL OK check0101');
process.exit(fails.length ? 1 : 0);
