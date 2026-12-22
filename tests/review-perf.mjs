// Deep review 2026-12, performance and memory (DR-F1, F2, F6, F8, F9, F11): graphics memory over map changes, shadows after
// a map or setting change, soldier looks, ping markers, particle uploads and the muted menu music. node tests/review-perf.mjs
// Like gpumem.mjs: the harness stubs drawing, and a few real frames are drawn on purpose.
import { open } from './harness.mjs';
const fails = [], out = {};
const check = (n, ok, info) => { out[n] = ok ? 'ok' : 'FAIL ' + JSON.stringify(info); if (!ok) fails.push(n); };
const { browser, page, errors } = await open({ w: 320, h: 240, gl: true });
await page.evaluate(() => {
  const F = window.__frontline, R = F.G.renderer, T = window.THREE; F.input.freeLook = true;
  const stub = { render: R.render, clear: R.clear, clearDepth: R.clearDepth };
  window.__real = (f) => { Object.assign(R, R.__orig); try { return f(); } finally { Object.assign(R, stub); } }; // draw for real while f runs
  window.__freed = new WeakSet(); // everything three.js was told to free
  for (const C of [T.Texture, T.Material, T.BufferGeometry, T.WebGLRenderTarget]) { const d = C.prototype.dispose; C.prototype.dispose = function () { window.__freed.add(this); return d.apply(this, arguments); }; }
  window.__pick = (id, i) => document.getElementById(id).children[i].click(); // a button in Settings
  document.getElementById('openSettings').click(); F.ui.showScreen('menu'); // builds the Settings page once
});

// ---- DR-F2: the cloud picture, the night lamps' glow and the sky-light helper go with their map
{
  const r = await page.evaluate(() => window.__real(() => {
    const F = window.__frontline, G = F.G, left = [], geo = [];
    for (let k = 0; k < 4; k++) {
      for (const m of ['atomicnight', 'yard']) { // (the game starts on yard)
        const mine = []; G.mapGroup.traverse((o) => { if (o.name === 'clouds') mine.push(['cloud picture', o.material.map], ['cloud material', o.material]); if (o.isSprite) mine.push(['lamp glow', o.material]); });
        F.loadMap(m); for (const [n, x] of mine) if (!window.__freed.has(x)) left.push(n);
        window.__step(1, 40);
      }
      geo.push(G.renderer.info.memory.geometries);
    }
    F.loadMap('atomicnight'); window.__step(1, 40);
    const clouds = G.mapGroup.getObjectByName('clouds'), glow = []; G.mapGroup.traverse((o) => { if (o.isSprite) glow.push(o); });
    return { left: [...new Set(left)], geo, now: !!clouds && !window.__freed.has(clouds.material.map) && glow.length === 6 && !window.__freed.has(glow[0].material) };
  }));
  check('DR-F2 clouds and lamp glow are freed with their map', r.left.length === 0, r.left);
  check('DR-F2 shapes do not climb over map changes', r.geo[3] <= r.geo[1], r.geo);
  check('DR-F2 the map on screen keeps its own', r.now, r);
}

// ---- DR-F1: the sun's shadow picture goes with its map, and the new map's shadows are drawn
{
  const r = await page.evaluate(() => window.__real(() => {
    const F = window.__frontline, G = F.G, R = G.renderer, o = { tex: [], leftBehind: 0, missing: [] }, maps = ['outpost', 'atomicnight', 'yard']; // (never the map that is already up)
    let drawn = null; const srt = R.setRenderTarget; R.setRenderTarget = function (t) { if (t && G.world.sun.shadow.map === t) drawn = t; return srt.apply(this, arguments); };
    const frames = (n) => { drawn = null; window.__step(n, 40); return !!drawn; }; // was the shadow picture of this map drawn?
    G.profile.settings.lowMenus = false; // full menus redraw shadows, as a match does
    for (let k = 0; k < 4; k++) {
      for (const m of maps) { frames(2); const old = G.world.sun.shadow.map; F.loadMap(m); if (!old || !window.__freed.has(old)) o.leftBehind++; }
      frames(2); o.tex.push(R.info.memory.textures);
    }
    G.profile.settings.lowMenus = true; window.__step(12, 40); // low-power menus (the default): shadows are not redrawn any more...
    for (const m of maps) { F.loadMap(m); if (!frames(1)) o.missing.push(m); } // ...but a new map needs its own
    // quality change, off and on again (Settings > Shadows: Off, Low, High)
    const sun = G.world.sun, big = sun.shadow.map; window.__pick('shadowSel', 1);
    o.low = { drawn: frames(1), size: sun.shadow.map && sun.shadow.map.width, bigFreed: window.__freed.has(big) };
    window.__pick('shadowSel', 0); o.off = { enabled: R.shadowMap.enabled, drawn: frames(2) };
    F.loadMap('yard'); frames(1); // a map loaded with shadows off has no picture...
    window.__pick('shadowSel', 2); o.on = { drawn: frames(1), size: G.world.sun.shadow.map && G.world.sun.shadow.map.width }; // ...until they are turned on
    F.deploy({ mode: 'ffa', map: 'atomicnight', skill: 5, count: 2 }); o.match = [frames(1), frames(2), frames(2)];
    R.setRenderTarget = srt; return o;
  }));
  check('DR-F1 the old shadow picture is freed at every map change', r.leftBehind === 0, r);
  check('DR-F1 textures do not climb over map changes', r.tex[3] <= r.tex[1], r.tex);
  check('DR-F1b a new map in the menu gets its shadows on the first frame', r.missing.length === 0, r.missing);
  check('DR-F1b shadow quality: the old picture is freed, the new size drawn at once', r.low.drawn && r.low.size === 1024 && r.low.bigFreed, r.low);
  check('DR-F1b shadows off, then on again', !r.off.enabled && !r.off.drawn && r.on.drawn && r.on.size === 2048, [r.off, r.on]);
  check('DR-F1b shadows from the first frame of a match', r.match.every(Boolean), r.match);
}

// ---- DR-F6: soldier looks: shapes made once, a limit on the looks kept, never dropping one that is worn
{
  const r = await page.evaluate(() => {
    let s = 4242; const rnd = Math.random; Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const F = window.__frontline, G = F.G, T = window.THREE, o = { kept: [], wornFreed: 0, rebuilt: 0, changed: 0 }, seen = new Map(), all = new Set();
    let made = 0; const tni = T.BufferGeometry.prototype.toNonIndexed; T.BufferGeometry.prototype.toNonIndexed = function () { made++; return tni.apply(this, arguments); };
    const sum = (g) => { let h = 0; for (const k of ['position', 'normal', 'color', 'skinIndex', 'skinWeight']) { const a = g.attributes[k].array, u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); for (let i = 0; i < u.length; i += 7) h = (Math.imul(h, 31) + u[i]) | 0; } return h; };
    const look = () => {
      for (const u of G.units) {
        if (!u.soldier) continue; const S = u.soldier, g = S.geo.hi; if (window.__freed.has(g) || window.__freed.has(S.geo.lo)) o.wornFreed++;
        if (all.has(g)) continue; all.add(g);
        const { weapon, heavy, ...l } = S.opts, k = JSON.stringify(l), h = sum(g) + '|' + sum(S.geo.lo); if (seen.has(k)) { o.rebuilt++; if (seen.get(k) !== h) o.changed++; } else seen.set(k, h);
      }
    };
    const modes = ['ffa', 'tdm', 'infection', 'zombies', 'ctf'];
    for (let i = 0; i < 15; i++) {
      F.deploy({ mode: modes[i % 5], map: 'yard', skill: 5, count: 9 }); look(); window.__step(4); look();
      if (i === 4) made = 0;
      let n = 0; for (const g of all) if (!window.__freed.has(g)) n++; o.kept.push(n);
    }
    o.newLooks = o.kept.length && all.size; o.madePerLook = made; T.BufferGeometry.prototype.toNonIndexed = tni; Math.random = rnd; return o;
  });
  check('DR-F6 looks kept stay limited (about 1 MB each)', Math.max(...r.kept) <= 48 && r.kept[14] <= 40, r.kept);
  check('DR-F6 a look someone wears is never freed', r.wornFreed === 0, r.wornFreed);
  check('DR-F6 a look built again is exactly the same', r.rebuilt > 0 && r.changed === 0, r);
  check('DR-F6 body part shapes are made once, not for every look', r.madePerLook < 400, r.madePerLook);
}

// ---- DR-F8: ping markers free their picture on a double tap and at a rematch
{
  const r = await page.evaluate(() => {
    const F = window.__frontline, G = F.G, o = {}; let seen = new Set();
    const start = () => { F.deploy({ mode: 'ffa', map: 'yard', skill: 1, count: 1 }); window.__step(80, 50); G.player.protectUntil = 1e9; G.player.pitch = -0.4; window.__step(2); };
    const ping = () => { for (const t of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(t, { code: 'KeyH' })); G.scene.traverse((q) => { if (q.isSprite && q.renderOrder === 20) seen.add(q.material.map); }); };
    const freed = () => { const a = [...seen]; seen = new Set(); return [a.length, a.filter((t) => window.__freed.has(t)).length]; };
    start(); for (let i = 0; i < 4; i++) { ping(); window.__step(6); ping(); window.__step(130, 50); } o.double = freed(); // tap, tap: Danger replaces Here
    ping(); window.__step(2); const up = [...seen][0]; o.upKept = !!up && !window.__freed.has(up); start(); o.rematch = freed();
    return o;
  });
  check('DR-F8 double tap: both markers free their picture', r.double[0] === 8 && r.double[1] === 8, r);
  check('DR-F8 a marker still up at a rematch is freed (and not before)', r.upKept && r.rematch[0] === 1 && r.rematch[1] === 1, r);
}

// ---- DR-F9: only live particles are sent to the graphics chip, and what it holds is always what the game has
{
  const r = await page.evaluate(() => {
    const F = window.__frontline, G = F.G, R = G.renderer, gl = R.getContext(), chip = new Map(), o = { bad: 0, frames: 0, most: 0 }; let sent = 0;
    // chip: the bytes each vertex buffer holds, followed by watching every upload
    const bd = gl.bufferData, bs = gl.bufferSubData, sys = []; G.scene.traverse((q) => { if (q.isPoints && q.geometry.attributes.pcolor) sys.push(q); });
    const lists = (q) => Object.values(q.geometry.attributes).map((a) => a.array), mine = new Set(sys.flatMap((q) => lists(q).map((a) => a.buffer)));
    gl.bufferData = function (t, d) { if (d && mine.has(d.buffer)) { chip.set(d.buffer, new Uint8Array(d.buffer.slice(0))); } return bd.apply(gl, arguments); };
    gl.bufferSubData = function (t, at, d, from, n) { if (mine.has(d.buffer)) { const p = n === undefined ? d : d.subarray(from, from + n); sent += p.byteLength; chip.get(d.buffer).set(new Uint8Array(p.buffer, p.byteOffset, p.byteLength), at); } return bs.apply(gl, arguments); };
    for (const q of sys) q.geometry.dispose(); // start from fresh buffers, so every upload is seen
    const live = () => sys.map((q) => q.geometry.drawRange.count);
    const draw = () => {
      sent = 0; window.__real(() => R.render(G.scene, G.camera)); o.frames++;
      for (const q of sys) { const n = q.geometry.drawRange.count; o.most = Math.max(o.most, n); for (const k in q.geometry.attributes) { const a = q.geometry.attributes[k], c = chip.get(a.array.buffer), b = new Uint8Array(a.array.buffer, 0, n * a.itemSize * 4); for (let i = 0; i < b.length; i++) if (!c || c[i] !== b[i]) { o.bad++; break; } } }
      return sent;
    };
    const boom = () => { const P = G.player; P.health = 1e9; F.throwGrenade(P, P.x, P.y + 1.5, P.z, 0, 0, 0, 0.05); };
    const quiet = () => { for (let i = 0; i < 400 && live().some(Boolean); i++) window.__step(1, 50); };
    F.deploy({ mode: 'ffa', map: 'yard', skill: 1, count: 0 }); window.__step(80, 50); quiet();
    draw(); window.__step(1); o.idle = draw(); window.__step(1); o.idle2 = draw();
    const run = (every) => { boom(); let began = 0, over = 0, top = [0, 0]; for (let i = 0; i < 160; i++) { window.__step(1, 25); top = live().map((n, q) => Math.max(n, top[q])); if (i % every === 0) { const n = draw(), l = top[0] + top[1]; top = [0, 0]; began = Math.max(began, l); if (n > l * 32) over++; } } quiet(); draw(); return [began, over]; };
    o.first = run(4); o.again = run(3); window.__pick('partSel', 0); o.reduced = run(7); window.__pick('partSel', 1); boom(); for (let i = 0; i < 6; i++) window.__step(1, 25); draw();
    F.deploy({ mode: 'ffa', map: 'yard', skill: 1, count: 0 }); window.__step(1); o.cleared = live(); draw(); o.lastRun = run(5); // particles cut off by a new match
    // (a point is 8 numbers of 4 bytes; every: draw only each 3rd to 7th update, like a capped frame rate)
    gl.bufferData = bd; gl.bufferSubData = bs; return o;
  });
  check('DR-F9 no particles, nothing sent', r.idle === 0 && r.idle2 === 0, r);
  check('DR-F9 every drawn particle is right on the graphics chip (start, end, again, Reduced, new match)', r.bad === 0 && r.most > 20, r);
  check('DR-F9 never more sent than the live ones', [r.first, r.again, r.reduced, r.lastRun].every(([n, over]) => n > 20 && over === 0), r);
}

// ---- DR-F11: menu music at 0 makes no notes, and turning it up is heard at once (real time, real audio clock)
{
  const ui = await page.evaluate(() => {
    const F = window.__frontline, A = window.AudioContext.prototype, co = A.createOscillator; window.__notes = 0; window.__pads = 0;
    A.createOscillator = function () { const o = co.apply(this, arguments), st = o.start; o.start = function () { window.__notes++; if (o.detune.value) window.__pads++; return st.apply(o, arguments); }; return o; }; // only the long chords are detuned
    window.__music = (v) => { const e = document.getElementById('set_music'); e.value = String(v); e.dispatchEvent(new Event('input')); };
    // leave the last match the player's way, which starts the menu music (setting G.state by hand only did in the lab)
    document.getElementById('endMenu').click(); F.ui.showScreen('settings'); window.__music(0); return !!document.getElementById('set_music');
  });
  const wait = (ms) => page.waitForTimeout(ms), n = () => page.evaluate(() => { const r = [window.__notes, window.__pads]; window.__notes = window.__pads = 0; return r; });
  await page.mouse.click(3, 3); await wait(200); // the first tap starts the sound
  await n(); await wait(3300); const muted = await n(); // longer than one bar (2.86 s)
  const scene = await page.evaluate(() => { window.__music(0.5); return window.__frontline.musicScene(); });
  await wait(450); const up = await n();
  await page.evaluate(() => window.__music(0)); await wait(120); await page.evaluate(() => window.__music(0.5)); await wait(400); const blip = await n(); // down and up inside one bar
  check('DR-F11 the menu music scene is on', ui && scene === 'menu', [ui, scene]);
  check('DR-F11 music at 0 makes no notes', muted[0] === 0, muted);
  check('DR-F11 turned up in the middle of a bar: the chord starts at once', up[1] >= 6, up);
  check('DR-F11 a quick down and up does not double the chord', blip[0] > 0 && blip[1] === 0, blip);
}

check('no page errors', !errors.length, errors.slice(0, 3));
console.log(JSON.stringify(out, null, 1)); console.log(fails.length ? 'FAILED: ' + fails.join(', ') : 'ALL OK review-perf');
process.exitCode = fails.length ? 1 : 0;
await browser.close();
