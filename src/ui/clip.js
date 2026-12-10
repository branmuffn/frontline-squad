// Copy text to the clipboard. Resolves true only when it really got there (MP-8, Duet find pass 2026-12): Firefox
// (Android too) and Safari refuse a write that comes seconds after the tap (a manual code is made only after the relay
// check and ICE gathering), so callers say "copied" only on true. Node-tested: tests/clip.mjs.
export function copyText(text, nav = globalThis.navigator, doc = globalThis.document) {
  if (nav && nav.clipboard && nav.clipboard.writeText) {
    try { return Promise.resolve(nav.clipboard.writeText(text)).then(() => true, () => false); } catch { return Promise.resolve(false); }
  }
  let ta = null;
  try { ta = doc.createElement('textarea'); ta.value = text; doc.body.appendChild(ta); ta.select(); return Promise.resolve(!!doc.execCommand('copy')); }
  catch { return Promise.resolve(false); }
  finally { try { if (ta) ta.remove(); } catch {} }
}
