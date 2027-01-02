// Any test in Firefox: node --import ./tools/in-firefox.mjs tests/fit.mjs   (from the top folder; once: npx playwright install firefox)
// Loaded before the test: every chromium.launch() starts Firefox instead, so the same file runs in both. On Linux without a screen put
// xvfb-run -a in front; without a sound card the music test needs a pretend one (pulseaudio with module-null-sink).
import { createRequire } from 'module';
const pw = createRequire(import.meta.url)('playwright');
const PREFS = {
  'webgl.force-enabled': true,
  'media.peerconnection.ice.loopback': true, // the two pages of a multiplayer test are on one computer
  'media.peerconnection.ice.obfuscate_host_addresses': false,
};
const real = pw.firefox.launch.bind(pw.firefox);
// Firefox has no CDP: fingers become the pointer, touch and click events a phone would send
const TOUCH = ([type, pts]) => {
  const S = window.__fingers || (window.__fingers = new Map()), now = new Map(pts.map((p) => [p.id ?? 0, p]));
  const fire = (kind, p, el, extra) => el.dispatchEvent(new PointerEvent(kind, { bubbles: true, cancelable: true, composed: true, pointerId: 100 + (p.id ?? 0), pointerType: 'touch', isPrimary: S.size <= 1, clientX: p.x, clientY: p.y, button: kind === 'pointermove' ? -1 : 0, buttons: kind === 'pointerup' || kind === 'pointercancel' ? 0 : 1, ...extra }));
  const touch = (kind, p, el) => { if (!window.TouchEvent || !window.Touch) return true; const t = new Touch({ identifier: p.id ?? 0, target: el, clientX: p.x, clientY: p.y }), on = kind === 'touchend' || kind === 'touchcancel' ? [] : [t]; return el.dispatchEvent(new TouchEvent(kind, { bubbles: true, cancelable: true, composed: true, touches: on, targetTouches: on, changedTouches: [t] })); };
  for (const [id, p] of now) {
    const s = S.get(id);
    if (!s) { const el = document.elementFromPoint(p.x, p.y) || document.body; S.set(id, { el, p, p0: p }); fire('pointerover', p, el); fire('pointerdown', p, el); S.get(id).ok = touch('touchstart', p, el); }
    else if (s.p.x !== p.x || s.p.y !== p.y) { s.p = p; fire('pointermove', p, s.el); touch('touchmove', p, s.el); }
  }
  for (const [id, s] of [...S]) if (!now.has(id)) {
    const cancel = type === 'touchCancel'; fire(cancel ? 'pointercancel' : 'pointerup', s.p, s.el); const ok = touch(cancel ? 'touchcancel' : 'touchend', s.p, s.el); S.delete(id);
    if (!cancel && ok && s.ok && Math.hypot(s.p.x - s.p0.x, s.p.y - s.p0.y) < 10 && s.el.isConnected) s.el.click();
  }
};
// full screen in name only: really done, the page gets the whole screen of the test computer and not the phone's size the test asked for
const FULL = () => { let el = null; const set = (e) => { el = e; document.dispatchEvent(new Event('fullscreenchange')); return Promise.resolve(); };
  Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => el }); Element.prototype.requestFullscreen = function () { return set(this); }; document.exitFullscreen = () => set(null); };
const wrapContext = (ctx) => { ctx.newCDPSession = async (page) => ({ send: async (m, a) => { if (m !== 'Input.dispatchTouchEvent') throw new Error('Firefox stand-in has no ' + m); await page.evaluate(TOUCH, [a.type, a.touchPoints]); }, detach: async () => {} }); return ctx; };
const opts = ({ isMobile, ...o } = {}) => o; // Firefox has no isMobile
pw.chromium.launch = async (o = {}) => {
  const b = await real({ headless: o.headless, firefoxUserPrefs: PREFS });
  const nc = b.newContext.bind(b), np = b.newPage.bind(b);
  b.newContext = async (c) => { const x = wrapContext(await nc(opts(c))); if (c && c.hasTouch) await x.addInitScript(FULL); return x; };
  b.newPage = async (c) => { const p = await np(opts(c)); wrapContext(p.context()); return p; };
  return b;
};
