// MP-1 (Duet find pass, 2026-12): a joiner whose OWN link drops mid-match must not take over as host (it used to: it
// re-hosted alone with bots while everyone else played on). It reconnects to the same room instead. When the host
// really is gone (the broker says the room no longer exists), the first joiner in line still takes over.
// The broker is faked per page with __NET_OPTS.fakeRooms (code -> 'gone' | 'down'). FPS_LOOPBACK=1 node tests/mpdrop.mjs
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const THREE = fs.readFileSync(path.join(HERE, 'three.min.js'), 'utf8');
const mode = process.argv[2] || 'tdm', map = process.argv[3] || 'yard', secs = +process.argv[4] || 10;
const STEP = `window.__rafq=[];window.__t=0;window.requestAnimationFrame=function(f){window.__rafq.push(f);return window.__rafq.length;};
window.__step=function(n,dtms){dtms=dtms||16.6667;for(let i=0;i<n;i++){window.__t+=dtms;const q=window.__rafq;window.__rafq=[];for(const f of q)f(window.__t);}};
performance.now=function(){return window.__t;};`;
const INIT = STEP + `window.__NET_OPTS={nostun:true,nobroker:true,loopback:${process.env.FPS_LOOPBACK === '1'},fakeRooms:{}};`; // FPS_LOOPBACK=1: connect over 127.0.0.1 (see README)
// ROOM=1 (needs internet): also case C over the real room-code broker; on the M14 the ICE patch keeps WebRTC on 127.0.0.1
const ICE_LOOP = `;(function(){const A=RTCPeerConnection.prototype.addIceCandidate;RTCPeerConnection.prototype.addIceCandidate=function(c,...r){try{if(c&&c.candidate){const s=c.candidate.replace(/^(candidate:\\S+ \\d+ \\S+ \\d+ )(\\S+)( \\d+ typ host)/,'$1'+'127.0.0.1$3');c=new RTCIceCandidate({candidate:s,sdpMid:c.sdpMid,sdpMLineIndex:c.sdpMLineIndex,usernameFragment:c.usernameFragment});}}catch(e){}return A.call(this,c,...r);};})();`;
const RINIT = STEP + (process.env.FPS_LOOPBACK === '1' ? ICE_LOOP : '') + 'window.__NET_OPTS={};';
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-features=WebRtcHideLocalIpsWithMdns', '--allow-loopback-in-peer-connection'] });
const html = fs.readFileSync(path.join(HERE, '../dist-standalone/frontline_solo_ops.html'), 'utf8');
const errors = [];
export async function mk(tag, init = INIT) {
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
async function room() {
  const H = await mk('HOST'), C1 = await mk('C1'), C2 = await mk('C2');
  await ev(H, () => { window.__frontline.net.hostOpen('ALPHA', { mode: 'tdm', map: 'yard', skill: 5, count: 3, bots: {} }); window.__frontline.net.session.code = 'KQXPA'; });
  for (const [C, n] of [[C1, 'BRAVO'], [C2, 'CHARLIE']]) { const inv = await ev(H, () => window.__frontline.net.hostInvite()), rep = await ev(C, (a) => window.__frontline.net.joinManual(a[0], a[1]), [n, inv]); await ev(H, (r) => window.__frontline.net.hostAccept(r), rep); for (let i = 0; i < 80 && !(await ev(C, () => !!window.__frontline.net.session.link)); i++) await sleep(50); await ev(C, () => window.__frontline.net.setReady(true)); }
  await sleep(200); await ev(H, () => window.__frontline.net.hostStart());
  return [H, C1, C2];
}
async function run(pages, frames) { for (let i = 0; i < frames; i += 2) { for (const p of pages) await p.evaluate(() => window.__step(2)); if (i % 20 === 0) await sleep(5); } }
const state = (p) => ev(p, () => { const F = window.__frontline, S = F.net.session; return { host: !!S.host, client: !!S.client, live: !!S.live, link: !!S.link, status: (document.getElementById('mpStatus') || {}).textContent || '', remotes: (S.remotes || []).filter((r) => r.hello).map((r) => r.name) }; });

// (A) BRAVO's own connection drops (its network is down: the broker can't be reached); the host plays on
{
  let all = await room(); const [H, C1, C2] = all; await run(all, 240);
  await ev(C1, () => { window.__NET_OPTS.fakeRooms = { KQXPA: 'down', KQXPB: 'down' }; window.__frontline.net.session.link.close(); });
  await sleep(2500); await run(all, 40);
  const c1 = await state(C1), h = await state(H), c2 = await state(C2);
  check('A: dropped joiner does not take over', !c1.host, c1);
  check('A: dropped joiner is reconnecting to the same room', c1.client && /Reconnecting/i.test(JSON.stringify(c1) + await ev(C1, () => document.body.innerText)), c1);
  check('A: host still runs the match with the other joiner', h.host && h.live && h.remotes.includes('CHARLIE'), h);
  check('A: other joiner still connected to the host', c2.client && c2.live && c2.link, c2);
  for (const p of all) await p.close();
}
// (B) the host's page closes without saying goodbye; the broker says the room is gone: BRAVO (first in line) takes over
{
  let all = await room(); const [H, C1, C2] = all; await run(all, 240);
  await ev(C1, () => { const u = window.__frontline.G.units.find((x) => x.name === 'CHARLIE'); if (u) u.kills = 3; }); // a score to carry over
  for (const C of [C1, C2]) await ev(C, () => { window.__NET_OPTS.fakeRooms = { KQXPA: 'gone', KQXPB: 'down' }; });
  await H.close(); all = [C1, C2];
  for (const C of all) await ev(C, () => { const L = window.__frontline.net.session.link; if (L) L.close(); }); // the moment each notices
  for (let i = 0; i < 40 && !(await state(C1)).host; i++) { await sleep(250); await run(all, 4); }
  const c1 = await state(C1), c2 = await state(C2);
  check('B: first in line takes over when the host is gone', c1.host && c1.live, c1);
  check('B: the other joiner is reconnecting to the new host', c2.client && !c2.host, c2);
  const kept = await ev(C1, () => (window.__frontline.net.session.dropped || {}).CHARLIE || null);
  check('B: the new host keeps the other joiner\'s score', kept && kept.kills === 3, kept);
  for (const p of all) await p.close();
}
// (C) ROOM=1: the real path. BRAVO's link drops (a Wi-Fi blip); it rejoins the same room code and plays on
if (process.env.ROOM === '1') {
  const H = await mk('HOST', RINIT), C1 = await mk('C1', RINIT), C2 = await mk('C2', RINIT), all = [H, C1, C2];
  await ev(H, () => window.__frontline.net.hostOpen('ALPHA', { mode: 'tdm', map: 'yard', skill: 5, count: 3, bots: {} }));
  let code = ''; for (let i = 0; i < 200 && !code; i++) { await sleep(100); code = await ev(H, () => window.__frontline.net.session.code || ''); }
  for (const [C, n] of [[C1, 'BRAVO'], [C2, 'CHARLIE']]) { await ev(C, (a) => window.__frontline.net.joinCode(a[0], a[1]).then(() => 1, (e) => e.message), [n, code]); for (let i = 0; i < 100 && !(await ev(C, () => !!window.__frontline.net.session.link)); i++) await sleep(100); await ev(C, () => window.__frontline.net.setReady(true)); }
  await sleep(500); await ev(H, () => window.__frontline.net.hostStart()); await sleep(1500); await run(all, 240);
  const before = await state(C1);
  await ev(C1, () => window.__frontline.net.session.link.close());
  let c1 = await state(C1); for (let i = 0; i < 100 && !(c1.live && c1.link); i++) { await sleep(250); await run(all, 4); c1 = await state(C1); }
  await run(all, 60); const h = await state(H), c2 = await state(C2); c1 = await state(C1);
  check('C: room code and match started', !!code && before.live, { code, before });
  check('C: dropped joiner rejoins the same match', c1.client && !c1.host && c1.live && c1.link, c1);
  check('C: host has the joiner back once', h.host && h.live && h.remotes.filter((n) => n === 'BRAVO').length === 1 && h.remotes.includes('CHARLIE'), h);
  check('C: other joiner unaffected', c2.client && c2.live && c2.link, c2);
  for (const p of all) await p.close();
}
check('errors', errors.filter((e) => !/ERR_NAME_NOT_RESOLVED|WebSocket|peerjs/i.test(e)).length === 0, errors.slice(0, 6));
console.log(JSON.stringify(out, null, 1)); console.log(fail.length ? 'FAILED: ' + fail.join(', ') : 'ALL OK mpdrop');
process.exitCode = fail.length ? 1 : 0;
await browser.close();
