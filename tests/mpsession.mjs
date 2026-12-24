// Multiplayer session edge cases (Duet find pass, 2026-12): node tests/mpsession.mjs (FPS_LOOPBACK=1 on the M14, see README)
// MP-3: after the host leaves, a spectator reconnects as a spectator, and quitting (Back) clears the old succession list
//       and room code and stops the migration retries.
// MP-4: a failed join (room not found) closes its half-open session; Back from the first screen closes any left open.
// MP-5: a hidden host tab shows joiners a 'Host paused' notice, and their timers survive the clock jump on its return.
// MP-13: a quick rejoin after a silent drop replaces the old copy: same name, score and slot, no ghost.
// MP-6: 'Room is full' and 'The host closed the room' stay on screen instead of turning into reconnect attempts.
// MP-14: a kicked player can't rejoin the room at once, and keeps no score.
// MP-17: a manual-code joiner keeps the screen awake.
// Pages connect with manual codes; the room broker is faked per page with __NET_OPTS.fakeRooms (code -> 'gone' | 'down').
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const THREE = fs.readFileSync(path.join(HERE, 'three.min.js'), 'utf8');
const STEP = `window.__rafq=[];window.__t=0;window.requestAnimationFrame=function(f){window.__rafq.push(f);return window.__rafq.length;};
window.__step=function(n,dtms){dtms=dtms||16.6667;for(let i=0;i<n;i++){window.__t+=dtms;const q=window.__rafq;window.__rafq=[];for(const f of q)f(window.__t);}};
performance.now=function(){return window.__t;};`;
const INIT = STEP + `window.__NET_OPTS={nostun:true,nobroker:true,loopback:${process.env.FPS_LOOPBACK === '1'},fakeRooms:{}};`;
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-features=WebRtcHideLocalIpsWithMdns', '--allow-loopback-in-peer-connection'] });
const html = fs.readFileSync(path.join(HERE, '../dist-standalone/frontline_solo_ops.html'), 'utf8');
const errors = [];
async function mk(tag, init = INIT) {
  const page = await browser.newPage({ viewport: { width: 320, height: 240 } });
  page.on('request', (q) => { const u = q.url(); if (!u.startsWith('http://game.local/') && !u.startsWith('data:') && !u.startsWith('blob:')) errors.push(tag + ' EXTERNAL ' + u); });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(tag + ' ' + m.text()); });
  page.on('pageerror', (e) => errors.push(tag + ' PAGEERR ' + e.message + ' ' + (e.stack || '').split('\n').slice(0, 3).join(' | ')));
  await page.route('**/three.min.js', (r) => r.fulfill({ contentType: 'application/javascript', body: THREE }));
  await page.route('http://game.local/', (r) => r.fulfill({ contentType: 'text/html', body: html }));
  await page.addInitScript(init);
  await page.goto('http://game.local/');
  await page.waitForFunction(() => window.__frontline && window.__frontline.ready, null, { timeout: 30000, polling: 50 });
  await page.evaluate(() => { const r = window.__frontline.G.renderer; r.clear = () => {}; r.clearDepth = () => {}; r.render = (s, c) => { s.updateMatrixWorld(); if (c && !c.parent) c.updateMatrixWorld(); }; window.__frontline.input.freeLook = true; });
  return page;
}

const out = {}, fail = [];
const check = (n, ok, info) => { out[n] = ok ? 'ok' : 'FAIL ' + JSON.stringify(info); if (!ok) fail.push(n); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ev = (p, f, a) => p.evaluate(f, a);
// one joiner page joins the host page with manual codes (spec: as a spectator)
async function join(H, C, name, spec = false) {
  const inv = await ev(H, () => window.__frontline.net.hostInvite()), rep = await ev(C, (a) => window.__frontline.net.joinManual(a[0], a[1], undefined, a[2]), [name, inv, spec]);
  await ev(H, (r) => window.__frontline.net.hostAccept(r), rep);
  for (let i = 0; i < 80 && !(await ev(C, () => !!window.__frontline.net.session.link)); i++) await sleep(50);
  if (!spec) await ev(C, () => window.__frontline.net.setReady(true));
}
async function host(cfg = { mode: 'tdm', map: 'yard', skill: 5, count: 3, bots: {} }) {
  const H = await mk('HOST');
  await ev(H, (c) => { window.__frontline.net.hostOpen('ALPHA', c); window.__frontline.net.session.code = 'KQXPA'; }, cfg);
  return H;
}
async function run(pages, frames) { for (let i = 0; i < frames; i += 2) { for (const p of pages) await p.evaluate(() => window.__step(2)); if (i % 20 === 0) await sleep(5); } }
const state = (p) => ev(p, () => { const F = window.__frontline, S = F.net.session; return { role: S.role, host: !!S.host, client: !!S.client, live: !!S.live, link: !!S.link, spectate: !!S.spectate, succ: S.succ || null, code: S.code || null, reconnecting: !!S.reconnecting, joined: S.joined || null, mp: !!F.G.mp, status: (document.getElementById('mpStatus') || {}).textContent || '', remotes: (S.remotes || []).filter((r) => r.hello).map((r) => r.name) }; });

// MP-3: the host's page closes mid-match and the broker says the room is gone. BRAVO (first in line) takes over;
// CHARLIE and the spectator DELTA retry the new room code. DELTA must retry as a spectator; CHARLIE presses Back.
{
  const H = await host(), C1 = await mk('C1'), C2 = await mk('C2'), C3 = await mk('C3');
  await join(H, C1, 'BRAVO'); await join(H, C2, 'CHARLIE'); await join(H, C3, 'DELTA', true);
  await sleep(200); await ev(H, () => window.__frontline.net.hostStart());
  let all = [H, C1, C2, C3]; await run(all, 240);
  const before = await state(C2);
  check('MP-3: joiners know the succession list', before.succ && before.succ.code === 'KQXPB' && before.succ.order[0] === 'BRAVO' && !before.succ.order.includes('DELTA'), before.succ);
  for (const C of [C1, C2, C3]) await ev(C, () => { window.__NET_OPTS.fakeRooms = { KQXPA: 'gone', KQXPB: 'down' }; });
  await H.close(); all = [C1, C2, C3];
  for (const C of all) await ev(C, () => { const L = window.__frontline.net.session.link; if (L) L.close(); });
  await sleep(4500); await run(all, 10);
  const d = await state(C3);
  check('MP-3: the spectator retries the new host as a spectator', d.client && d.spectate && d.reconnecting, d);
  await ev(C2, () => window.__frontline.net.leave()); // Back
  const c = await state(C2);
  check('MP-3: Back clears the old succession list and room code', c.role === null && c.succ === null && c.code === null && !c.reconnecting && !c.mp, c);
  await sleep(4000);
  const c2 = await state(C2);
  check('MP-3: no join attempt after Back', c2.role === null && !c2.client && !/Joining room/.test(c2.status), c2);
  for (const p of all) await p.close();
}

// MP-4: a mistyped room code ("Room not found") must not leave a half-open session (G.mp kept Restart dead, sent Quit
// to the Multiplayer screen and kept the screen awake); Back from the first screen closes any session left there.
{
  const C = await mk('C');
  await ev(C, () => { window.__NET_OPTS.fakeRooms = { ZZZZZ: 'gone' }; window.__frontline.openMp(); document.getElementById('mpCode').value = 'ZZZZZ'; document.getElementById('mpJoin').click(); });
  await sleep(600);
  const s = await state(C), panel = await ev(C, () => document.querySelector('#mp .panel').dataset.state);
  check('MP-4: a failed join closes its session and keeps the message', s.role === null && !s.mp && /Room not found/.test(s.status) && panel === 'choose', { s, panel });
  await ev(C, () => document.getElementById('mpBack').click());
  const m1 = await ev(C, () => ({ mpHidden: document.getElementById('mp').classList.contains('hidden'), menu: !document.getElementById('menu').classList.contains('hidden'), mp: !!window.__frontline.G.mp }));
  check('MP-4: Back goes to the main menu with no session', m1.mpHidden && m1.menu && !m1.mp, m1);
  // a session still open while the first screen shows (a join started from code here): Back closes it too
  await ev(C, () => { window.__frontline.openMp(); window.__NET_OPTS.fakeRooms = { YYYYY: 'down' }; window.__frontline.net.joinCode('ECHO', 'YYYYY').catch(() => {}); });
  await sleep(300);
  await ev(C, () => document.getElementById('mpBack').click());
  const m2 = await state(C);
  check('MP-4: Back from the first screen closes a session left open', m2.role === null && !m2.mp, m2);
  await C.close();
}

// MP-5: the host's tab is hidden (its game stops; here: its page isn't stepped) for 10 s of the joiner's time. The
// joiner sees a 'Host paused' notice; when the host comes back the joiner's clock jumps back 10 s, and a cooldown
// that was running keeps its time left instead of growing by 10 s.
{
  const H = await host(), C = await mk('C1'); await join(H, C, 'BRAVO');
  await sleep(200); await ev(H, () => window.__frontline.net.hostStart()); await run([H, C], 240);
  const vis = (p, hidden) => ev(p, (h) => { Object.defineProperty(document, 'hidden', { value: h, configurable: true }); Object.defineProperty(document, 'visibilityState', { value: h ? 'hidden' : 'visible', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }, hidden);
  await vis(H, true); await sleep(200);
  await run([C], 600); // only the joiner's game runs
  const p1 = await ev(C, () => { const P = window.__frontline.G.player, el = document.getElementById('hint'); P.adsBlockUntil = window.__frontline.G.now + 3; return { paused: !!window.__frontline.net.session.hostPaused, hint: el.classList.contains('show') && /Host paused/.test(el.textContent) }; });
  check('MP-5: joiners are told the host paused', p1.paused && p1.hint, p1);
  await vis(H, false); await sleep(200);
  await run([H, C], 30);
  const p2 = await ev(C, () => { const G = window.__frontline.G; return { paused: !!window.__frontline.net.session.hostPaused, left: G.player.adsBlockUntil - G.now }; });
  check('MP-5: the pause notice ends when the host is back', !p2.paused, p2);
  check('MP-5: a running cooldown keeps its time left after the clock jump', p2.left > 2 && p2.left <= 3, p2);
  await H.close(); await C.close();
}

// MP-13: BRAVO's phone goes silent mid-match (the host still holds the link: its watchdog waits 15 s) and BRAVO joins
// again at once from a fresh page. The host must drop the silent copy: one BRAVO (not BRAVO2), with the score and
// the slot it had, and no ghost soldier left standing in the match. (The ghost / NAME2 / score part came with PR #2.)
{
  const H = await host(), C1 = await mk('C1'), C2 = await mk('C2'); await join(H, C1, 'BRAVO'); await join(H, C2, 'CHARLIE');
  await sleep(200); await ev(H, () => window.__frontline.net.hostStart()); await run([H, C1, C2], 240);
  const slot0 = await ev(H, () => { const F = window.__frontline, r = F.net.session.remotes.find((x) => x.name === 'BRAVO'); F.G.units.find((u) => u.name === 'BRAVO').kills = 3; r.link._recv = () => {}; r.link.heard = Date.now() - 5000; return r.slot; }); // silent: the host hears nothing more from the old link (the old page itself keeps sending, which would refresh 'heard')
  await ev(C1, () => { window.__NET_OPTS.fakeRooms = { KQXPA: 'down', KQXPB: 'down' }; }); // the old page can't get back in by itself
  const C1b = await mk('C1b'); await join(H, C1b, 'BRAVO');
  await sleep(300); await run([H, C1b, C2], 60);
  const h = await ev(H, () => { const F = window.__frontline, S = F.net.session; return { names: S.remotes.filter((r) => r.hello).map((r) => r.name), slot: (S.remotes.find((r) => r.name === 'BRAVO') || {}).slot, units: F.G.units.filter((u) => /^BRAVO/.test(u.name)).map((u) => [u.name, u.kills]) }; });
  check('MP-13: one BRAVO after a quick rejoin, not BRAVO2', h.names.filter((n) => n === 'BRAVO').length === 1 && !h.names.some((n) => /^BRAVO\d/.test(n)), h);
  check('MP-13: no ghost soldier, and the score is kept', h.units.length === 1 && h.units[0][1] === 3, h);
  check('MP-13: the rejoiner gets its old slot back', h.slot === slot0, { h, slot0 });
  const b = await state(C1b);
  check('MP-13: the rejoiner is in the match', b.client && b.live, b);
  for (const p of [H, C1, C1b, C2]) await p.close();
}

// MP-6: "The host closed the room" and "Room is full" must stay on screen; they used to turn into "Lost the host.
// Reconnecting… (1/5)" half a second later. The joiner is marked as a room-code joiner (S.joined), as the lobby's
// Join does, so the old code would try to reconnect (the faked broker says the room is gone).
{
  const H = await host(), C = await mk('C1'); await join(H, C, 'BRAVO');
  await ev(C, () => { window.__NET_OPTS.fakeRooms = { KQXPA: 'gone' }; window.__frontline.net.session.joined = { code: 'KQXPA', spec: false }; });
  await ev(H, () => window.__frontline.net.leave()); // the host presses Back in the lobby
  await sleep(2500);
  const c = await state(C);
  check('MP-6: "host closed the room" stays, no reconnect', /host closed the room/i.test(c.status) && !/Reconnecting|not found/i.test(c.status) && !c.joined && !c.link, c);
  // a full room: 11 places taken (fake joiners that never said hello), then BRAVO tries to join
  const H2 = await host(), C2 = await mk('C2');
  await ev(H2, () => { const S = window.__frontline.net.session; for (let i = 0; i < 11; i++) S.remotes.push({ link: { send() {}, close() {}, heard: Date.now() }, slot: 50 + i, name: 'FAKE' + i, hello: false, rtt: 0, buf: [] }); });
  const inv = await ev(H2, () => window.__frontline.net.hostInvite()), rep = await ev(C2, (a) => window.__frontline.net.joinManual(a[0], a[1]), ['BRAVO', inv]);
  await ev(C2, () => { window.__NET_OPTS.fakeRooms = { KQXPA: 'gone' }; window.__frontline.net.session.joined = { code: 'KQXPA', spec: false }; });
  await ev(H2, (r) => window.__frontline.net.hostAccept(r), rep);
  await sleep(3000);
  const f = await state(C2);
  check('MP-6: "Room is full" stays, no reconnect', /Room is full/.test(f.status) && !/Reconnecting|not found/i.test(f.status) && !f.joined && !f.link, f);
  // ...but a joiner already in a match that is reconnecting (MP-1) and hears 'Room is full' (its old copy still holds
  // the seat on the host) must try again, not sit on a frozen map with nothing left to retry
  const C3 = await mk('C3');
  const rep3 = await ev(C3, (a) => window.__frontline.net.joinManual(a[0], a[1]), ['CHARLIE', await ev(H2, () => window.__frontline.net.hostInvite())]);
  await ev(C3, () => { const S = window.__frontline.net.session; S.reconnecting = true; window.__retried = 0; S.liveCtx = { retry: () => { window.__retried++; }, last: false }; });
  await ev(H2, (r) => window.__frontline.net.hostAccept(r), rep3);
  await sleep(3000);
  const g = await ev(C3, () => ({ retried: window.__retried, link: !!window.__frontline.net.session.link }));
  check('MP-6: a mid-match reconnect told "Room is full" tries again', g.retried === 1 && !g.link, g);
  for (const p of [H, C, H2, C2, C3]) await p.close();
}

// MP-14: the host kicks BRAVO mid-match; BRAVO presses Join again at once. The room must refuse BRAVO with a clear
// message, and the host must not have kept BRAVO's score for a comeback.
{
  const H = await host(), C1 = await mk('C1'), C2 = await mk('C2'); await join(H, C1, 'BRAVO'); await join(H, C2, 'CHARLIE');
  await sleep(200); await ev(H, () => window.__frontline.net.hostStart()); await run([H, C1, C2], 240);
  await ev(H, () => { const F = window.__frontline, S = F.net.session; F.G.units.find((u) => u.name === 'BRAVO').kills = 3; F.net.kick(S.remotes.find((r) => r.name === 'BRAVO').slot); });
  await sleep(600); await run([H, C2], 20);
  const k = await ev(H, () => { const S = window.__frontline.net.session; return { saved: S.dropped.BRAVO || null, names: S.remotes.filter((r) => r.hello).map((r) => r.name) }; });
  check('MP-14: no score kept for a kicked player', !k.saved && !k.names.includes('BRAVO'), k);
  const C1b = await mk('C1b');
  const inv = await ev(H, () => window.__frontline.net.hostInvite()), rep = await ev(C1b, (a) => window.__frontline.net.joinManual(a[0], a[1]), ['BRAVO', inv]);
  await ev(H, (r) => window.__frontline.net.hostAccept(r), rep);
  await sleep(2500); await run([H, C2], 20);
  const b = await state(C1b), h = await ev(H, () => { const F = window.__frontline, S = F.net.session; return { names: S.remotes.filter((r) => r.hello).map((r) => r.name), units: F.G.units.filter((u) => /^BRAVO/.test(u.name)).length }; });
  check('MP-14: a kicked player can\'t rejoin the room', !h.names.some((n) => /^BRAVO/.test(n)) && h.units === 0 && !b.live, { h, b });
  check('MP-14: and is told why', /removed from this room/.test(b.status), b);
  const c = await state(C2);
  check('MP-14: the others play on', c.live && c.link, c);
  for (const p of [H, C1, C1b, C2]) await p.close();
}

// MP-17: a joiner using manual codes keeps the screen awake (Wake Lock), as room-code joiners and hosts do.
{
  const H = await host(), C = await mk('C1');
  await ev(C, () => { window.__wl = 0; Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request: () => { window.__wl++; return Promise.resolve({ release: () => Promise.resolve(), addEventListener() {} }); } } }); });
  await join(H, C, 'BRAVO'); await sleep(200);
  const n = await ev(C, () => window.__wl);
  check('MP-17: a manual-code joiner asks for the screen wake lock', n >= 1, n);
  await H.close(); await C.close();
}

check('errors', errors.filter((e) => !/ERR_NAME_NOT_RESOLVED|WebSocket|peerjs/i.test(e)).length === 0, errors.slice(0, 6));
console.log(JSON.stringify(out, null, 1)); console.log(fail.length ? 'FAILED: ' + fail.join(', ') : 'ALL OK mpsession');
process.exitCode = fail.length ? 1 : 0;
await browser.close();
