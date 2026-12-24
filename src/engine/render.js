import * as THREE from 'three';
import { G } from '../core/state.js';

let lostFn = null; // main.js: what to do when a phone drops the 3D graphics (and when they come back)
export const onGraphicsLost = (fn) => { lostFn = fn; };

export function initRenderer(container) {
  // Every device (Brian, 2026-11-16): some refuse the sharpest settings (laptops with two graphics chips, low-memory
  // phones), so try simpler ones before giving up. 'NO_3D' tells boot() to show the plain-language message.
  let renderer = null;
  for (const o of [{ antialias: true, powerPreference: 'high-performance' }, { antialias: false }]) {
    try {
      renderer = new THREE.WebGLRenderer(o);
      if (renderer.getContext().isContextLost()) { try { renderer.dispose(); } catch (e) { /* half-made */ } renderer = null; }
    } catch (e) { renderer = null; }
    if (renderer) break;
  }
  if (!renderer) throw new Error('NO_3D');
  renderer.domElement.addEventListener('webglcontextlost', () => { G.glLost = true; if (lostFn) lostFn(true); });
  renderer.domElement.addEventListener('webglcontextrestored', () => { G.glLost = false; if (lostFn) lostFn(false); });
  renderer.autoClear = false;
  renderer.shadowMap.enabled = G.profile.settings.shadows;
  renderer.shadowMap.type = THREE.PCFShadowMap; // PCF honours shadow.radius -> softer, blurred edges
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.3;
  renderer.debug.checkShaderErrors = !!window.__step; // asking the graphics chip for its report after every shader makes it a full stop; only the tests need it
  container.appendChild(renderer.domElement);
  G.renderer = renderer;

  G.scene = new THREE.Scene();
  G.camera = new THREE.PerspectiveCamera(G.profile.settings.fov, 1, 0.05, 230);
  G.camera.rotation.order = 'YXZ';
  G.scene.add(G.camera);

  // Viewmodel scene: rendered after clearing depth so guns never poke through walls
  G.vmScene = new THREE.Scene();
  G.vmCamera = new THREE.PerspectiveCamera(54, 1, 0.01, 10);
  G.vmScene.add(G.vmCamera);
  G.vmHemi = new THREE.HemisphereLight(0xd8e0e8, 0x4a4840, 1.25); G.vmScene.add(G.vmHemi);
  const key = new THREE.DirectionalLight(0xfff0dc, 1.35); key.position.set(0.6, 1, 0.4); G.vmScene.add(key);
  G.vmLight = key;
  // cool rim light from behind/above so the gun's silhouette and bevels read against any background
  const rim = new THREE.DirectionalLight(0xbcd4ff, 0.9); rim.position.set(-0.5, 0.6, -1); G.vmScene.add(rim);
  // muzzle light lives in the world scene; intensity toggled (constant light count = no shader recompiles)
  G.muzzleLight = new THREE.PointLight(0xffc070, 0, 9, 2);
  G.scene.add(G.muzzleLight);
  G.flashLight = new THREE.PointLight(0xffa050, 0, 22, 2);
  G.scene.add(G.flashLight);

  resize();
  window.addEventListener('resize', resize);
}

export function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  const scale = (G.profile.settings.renderScale || 1) * (G.dynScale || 1); // dynScale: auto resolution
  G.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, G.profile.settings.pixelMax || 1.25) * scale);
  G.renderer.setSize(w, h);
  G.camera.aspect = w / h; G.camera.updateProjectionMatrix();
  G.vmCamera.aspect = w / h; G.vmCamera.updateProjectionMatrix();
}

// The scene behind the menus gets its shaders one after the other, with room for taps in between: all at once they held the
// page still for a second or more on a phone. Until they are done the last picture stays (render() waits).
let warmT = 0;
export function warmScene(done) {
  const r = G.renderer, t = ++warmT, seen = new Set(), list = [];
  G.scene.traverse((o) => { const m = o.material; if (m && !Array.isArray(m) && !seen.has(m)) { seen.add(m); list.push(o); } });
  G.warming = true;
  const end = () => { G.warming = false; if (done) done(); };
  const step = () => {
    if (t !== warmT) { if (done) done(); return; } // another map was picked meanwhile
    if (G.state !== 'menu') list.length = 0; // a match was started already: it never waits
    const t0 = performance.now();
    while (list.length && performance.now() - t0 < 24) {
      const o = list.shift(), one = Object.create(G.scene); one.traverse = (f) => f(o); // compile() takes a scene: this one has all the lights and one object
      try { r.compile(one, G.camera); } catch (e) { list.length = 0; } // drawing makes them as before
    }
    if (list.length) setTimeout(step, 0); else end();
  };
  step();
}

export function render(showViewmodel) {
  const r = G.renderer;
  if (G.warming) { if (G.state === 'menu') return; G.warming = false; warmT++; } // a match never waits
  r.clear();
  // shadow pacing: the sun's shadow map is redrawn every frame (Max), every 2nd frame (half rate) or not at all in
  // low-power menus (the last map stays on screen, so nothing visibly changes)
  // DR-F1b: a sun that has no shadow picture yet (new map, new shadow size, shadows just turned on) gets it on its first
  // frame: without one three.js reads black, which means "in shadow" everywhere (menu maps stayed sunless until a match).
  if (r.shadowMap.enabled) { const s = G.profile.settings, sun = G.world && G.world.sun, bare = !!sun && sun.castShadow && !sun.shadow.map; G.shadowTick = (G.shadowTick || 0) + 1; r.shadowMap.autoUpdate = false; r.shadowMap.needsUpdate = bare || (G.lowPowerFrame ? G.shadowTick < 3 : s.shadowRate === 'full' || G.shadowTick % 2 === 0); }
  r.render(G.scene, G.camera);
  G.perf.calls = r.info.render.calls; G.perf.tris = r.info.render.triangles;
  if (showViewmodel) { r.clearDepth(); r.render(G.vmScene, G.vmCamera); }
}
