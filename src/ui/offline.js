// Offline play (Brian, 2026-12-20: "offline versions"; solo yes). The site can be installed to the home screen and
// keeps a copy of the game on the device (web/sw.js), so solo matches start with no internet.
// The offline strip sits in the main menu under the logo, part of the menu (it never covers anything). Open, it says
// what works; tapping it folds it to a thin "📴 Offline" band (remembered), still easy to see at a glance. Multiplayer
// is greyed out while offline; tapping it opens the strip. Back online, the strip turns green for 3 s, then goes.
import { G } from '../core/state.js';
import { toast } from '../engine/power.js';
const FOLD = 'fl-off-fold';
let down = !navigator.onLine, back = 0, strip = null, backT = 0;

// A hosted copy (the real site): not the downloaded file, not local test servers or the test harness (game.local),
// unless the address has ?sw=1 (the offline tests)
const hosted = () => (/^https?:$/.test(location.protocol) && !/^(localhost|127\.0\.0\.1|\[::1\])$|\.local$/.test(location.hostname)) || /[?&]sw=1/.test(location.search);
function folded() { try { return localStorage.getItem(FOLD) === '1'; } catch (_) { return false; } }
function setFold(v) { try { localStorage.setItem(FOLD, v ? '1' : '0'); } catch (_) {} }

function render() {
  const mp = document.getElementById('openMp');
  if (mp) { mp.classList.toggle('off-dim', down); mp.setAttribute('aria-disabled', down ? 'true' : 'false'); mp.title = down ? 'Multiplayer needs internet' : ''; }
  if (!down && !back) { if (strip) { strip.remove(); strip = null; } return; }
  if (!strip) {
    strip = document.createElement('button');
    strip.type = 'button'; strip.id = 'offStrip';
    strip.addEventListener('click', () => { if (!down) return; setFold(!folded()); render(); });
    const brand = document.querySelector('#menu .brand');
    if (brand) brand.after(strip); else document.body.prepend(strip);
  }
  if (!down) { strip.className = 'off-strip off-ok'; strip.textContent = '✓ Back online · Multiplayer is back'; strip.setAttribute('aria-expanded', 'true'); return; }
  const f = folded();
  strip.className = 'off-strip' + (f ? ' off-fold' : '');
  strip.setAttribute('aria-expanded', f ? 'false' : 'true');
  strip.title = f ? 'Offline. Tap for details' : 'Tap to make this smaller';
  strip.innerHTML = f ? '<span>📴 Offline</span><i aria-hidden="true">▾</i>'
    : '<span>📴 Offline · Solo matches work. Multiplayer needs internet.</span><i aria-hidden="true">▴</i>';
}

function setDown(v) {
  if (v === down) return;
  down = v;
  if (!down) { back = 1; clearTimeout(backT); backT = setTimeout(() => { back = 0; render(); }, 3000); }
  render();
}
// The device may say it's online while nothing gets through: ask the site itself (only on a hosted copy)
function probe() {
  if (!hosted()) { setDown(!navigator.onLine); return; }
  const c = new AbortController(), t = setTimeout(() => c.abort(), 6000);
  // HEAD: the offline copy (web/sw.js) only answers GET, so this always reaches the site
  fetch('/manifest.webmanifest', { method: 'HEAD', cache: 'no-store', signal: c.signal })
    .then((r) => setDown(!r.ok && r.status !== 404), () => setDown(true)).finally(() => clearTimeout(t));
}

// A connection that dies without the device noticing: a light look when the menu opens or the game comes back to the front,
// at most every 10 s and never during a match (Brian, 2026-12-22)
let asked = 0;
export function lookOnline() {
  if (G.state !== 'menu' || !hosted() || Date.now() - asked < 10000) return;
  asked = Date.now(); probe();
}

export function initOffline() {
  document.addEventListener('visibilitychange', () => { if (!document.hidden) lookOnline(); });
  addEventListener('offline', () => setDown(true));
  addEventListener('online', probe);
  setInterval(() => { if (down && !document.hidden) probe(); }, 20000);
  // Multiplayer while offline: show why instead of opening a lobby that can't connect
  document.addEventListener('click', (e) => {   // on the page, before the button's own handler
    if (!down || !e.target.closest || !e.target.closest('#openMp')) return;
    e.stopImmediatePropagation(); e.preventDefault();
    setFold(false); render();
    if (strip) { strip.classList.remove('off-flash'); void strip.offsetWidth; strip.classList.add('off-flash'); }
  }, true);
  render();
  if (!down) { asked = Date.now(); probe(); }
  if (!hosted()) return;   // keep a copy on the device only on the real site
  // install to the home screen: added here, not in index.html, so the downloaded file and the tests load nothing extra
  for (const [tag, attrs] of [['link', { rel: 'manifest', href: '/manifest.webmanifest' }], ['link', { rel: 'apple-touch-icon', href: '/icon-192.png' }],
    ['meta', { name: 'theme-color', content: '#0e1114' }]]) { const el = document.createElement(tag); Object.assign(el, attrs); document.head.appendChild(el); }
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.addEventListener('message', (e) => { if (e.data === 'fl-new') { newer = true; offerNew(); } });
  for (const t of ['pointerdown', 'keydown']) addEventListener(t, () => { used = true; }, { capture: true, once: true });
  navigator.serviceWorker.register('/sw.js').catch(() => {});
}

// On a slow connection the kept copy starts right away (web/sw.js). When the site then turns out to have a newer version:
// nothing touched yet = start that one now; otherwise ask, in the main menu only.
let newer = false, used = false;
const RE = 'fl-new-at';
export function offerNew() {
  if (!newer || G.state !== 'menu' || G.mp || document.getElementById('menu').classList.contains('hidden')) return;
  let last = 0; try { last = +sessionStorage.getItem(RE) || 0; } catch (_) {}
  const go = () => { try { sessionStorage.setItem(RE, String(Date.now())); } catch (_) {} location.reload(); };
  if (!used && Date.now() - last > 600000) { go(); return; } // at most once in ten minutes, whatever the network says
  newer = false; toast('A newer version of the game is ready.', [['Start it', go], ['Later', null]]);
}
