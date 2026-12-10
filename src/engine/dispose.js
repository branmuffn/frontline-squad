// PF-3 (Duet find pass, 2026-12): one place to free what a scene object made for itself when it leaves the scene.
// Flags, buy stations, power-ups, the S&D bomb, sentries, choppers, claymores and pickups were only removed, so their
// GPU buffers and canvas textures piled up over rematches. disposeObject() takes the object out of its parent and
// disposes every geometry, material and texture in its tree once, EXCEPT ones marked shared() (module caches such as
// gun geometry, vehicle parts, the claymore body, the smoke texture) and the quad three.js shares between all sprites:
// those stay alive for the next object.
// No three.js import, so node tests can use it with plain objects too.
export const shared = (r) => { if (r) { if (!r.userData) r.userData = {}; r.userData.shared = true; } return r; };
const owned = (r) => !!r && typeof r.dispose === 'function' && !(r.userData && r.userData.shared);
export function disposeObject(root) {
  if (!root) return;
  if (root.parent) root.parent.remove(root);
  const done = new Set(), free = (r) => { if (owned(r) && !done.has(r)) { done.add(r); r.dispose(); } };
  const visit = (o) => {
    if (!o.isSprite) free(o.geometry); // three.js gives every Sprite one shared quad
    for (const m of [].concat(o.material || [])) {
      if (!owned(m)) continue; // a shared material keeps its textures too
      for (const k in m) { const t = m[k]; if (t && t.isTexture) free(t); }
      free(m);
    }
  };
  if (root.traverse) root.traverse(visit); else visit(root);
}
