// Multiplayer sessions between honest players (deep review, 2026-12-22, area C + F3, D11, D12):
//   node tests/review-session.mjs 1   who takes over, joining and leaving, the end of a match, rematches
//   node tests/review-session.mjs 2   what a reconnect or a late join brings back; votes
//   node tests/review-session.mjs 3   what joiners see and hear, watchers, hidden pages
//   node tests/review-session.mjs 4   the multiplayer half of Brian's choices of 2026-12-22 (tests/choices.mjs has the rest)
//   Add ids to run only those (node tests/review-session.mjs 2 C8).
// Pages connect with manual codes; no room broker is needed (__NET_OPTS.fakeRooms answers for it). A reconnect is played
// by closing the joiner's link the way a dropped network does and joining again with a fresh manual code.
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const { chromium } = createRequire(import.meta.url)('playwright');
const THREE = fs.readFileSync(path.join(HERE, 'three.min.js'), 'utf8');
const INIT = `window.__rafq=[];window.__t=0;window.requestAnimationFrame=function(f){window.__rafq.push(f);return window.__rafq.length;};
window.__step=function(n,dtms){dtms=dtms||16.6667;for(let i=0;i<n;i++){window.__t+=dtms;const q=window.__rafq;window.__rafq=[];for(const f of q)f(window.__t);}};
performance.now=function(){return window.__t;};window.__gains=0;if(window.AudioContext)window.AudioContext=class extends window.AudioContext{createGain(){window.__gains++;return super.createGain();}};window.__NET_OPTS={nostun:true,nobroker:true,loopback:${process.env.FPS_LOOPBACK === '1'},fakeRooms:{}};`;
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-features=WebRtcHideLocalIpsWithMdns', '--allow-loopback-in-peer-connection'] });
const html = fs.readFileSync(path.join(HERE, '../dist-standalone/frontline_solo_ops.html'), 'utf8');
const errors = [], fail = [], part = +process.argv[2] || 1, only = process.argv.slice(2).filter((a) => /^([CDF]\d|\d+[AB]$)/.test(a));
const check = (n, ok, info) => { console.log((ok ? 'ok   ' : 'FAIL ') + n + (ok ? '' : ' ' + JSON.stringify(info))); if (!ok) fail.push(n); };
const T0 = Date.now(), lap = (n) => { if (process.env.LAP) console.log('      ' + ((Date.now() - T0) / 1000).toFixed(1) + ' s ' + n); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), ev = (p, f, a) => p.evaluate(f, a);
async function mk(tag) {
  const page = await (await browser.newContext({ viewport: { width: 320, height: 240 } })).newPage(); // own context: each page has its own saved profile and lobby settings
  page.on('console', (m) => { if (m.type() === 'error') errors.push(tag + ' ' + m.text()); });
  page.on('pageerror', (e) => errors.push(tag + ' PAGEERR ' + e.message + ' ' + (e.stack || '').split('\n').slice(0, 3).join(' | ')));
  await page.route('**/three.min.js', (r) => r.fulfill({ contentType: 'application/javascript', body: THREE }));
  await page.route('http://game.local/', (r) => r.fulfill({ contentType: 'text/html', body: html }));
  await page.addInitScript(INIT); await page.goto('http://game.local/');
  await page.waitForFunction(() => window.__frontline && window.__frontline.ready, null, { timeout: 30000, polling: 50 });
  await ev(page, () => { const F = window.__frontline, r = F.G.renderer; F.G.profile.settings.touchGuide = 1; F.G.profile.settings.killcam = false; r.clear = () => {}; r.clearDepth = () => {}; r.render = (s, c) => { s.updateMatrixWorld(); if (c && !c.parent) c.updateMatrixWorld(); }; F.input.freeLook = true; });
  return page;
}
async function until(p, f, ms = 8000) { for (const t = Date.now(); ;) { const v = await ev(p, f); if (v || Date.now() - t > ms) return v; await sleep(20); } }
async function run(ps, frames) { for (let i = 0; i < frames; i += 4) { for (const p of ps) await ev(p, () => window.__step(4)); if (i % 12 === 0) await sleep(3); } await sleep(10); }
async function join(H, C, name, spec = false) {
  const inv = await ev(H, () => window.__frontline.net.hostInvite()), rep = await ev(C, (a) => window.__frontline.net.joinManual(a[0], a[1], undefined, a[2]), [name, inv, spec]);
  await ev(H, (r) => window.__frontline.net.hostAccept(r), rep);
  await until(C, () => window.__frontline.net.session.slot !== undefined); await sleep(40);
}
const ready = async (...ps) => { for (const p of ps) await ev(p, () => window.__frontline.net.setReady(true)); await sleep(60); };
const start = async (H, ps) => { const ok = await ev(H, () => window.__frontline.net.hostStart()); await sleep(60); for (let i = 0; i < 72; i += 8) for (const p of ps) await ev(p, () => window.__step(8, 50)); await run(ps, 8); return ok; }; // 3.6 s: past the countdown
// the three pages are used again for every check: leave whatever is open, open a room (its code makes the take-over list work)
async function room(H, cfg, joiners, go = true) {
  for (const p of pages) await ev(p, () => { window.__NET_OPTS.fakeRooms = {}; window.__frontline.net.leave(); window.__frontline.openMp(); window.__frontline.input.freeLook = true; Object.defineProperty(document, 'hidden', { value: false, configurable: true }); }); await sleep(260); lap('left');
  await ev(H, (c) => { window.__frontline.net.hostOpen('HOST', c); window.__frontline.net.session.code = 'KQXPA'; }, { skill: 5, count: 0, bots: {}, map: 'yard', ...cfg });
  for (const [p, n, spec] of joiners) await join(H, p, n, spec); lap('joined');
  if (go) { await ready(...joiners.filter((j) => !j[2]).map((j) => j[0])); const r = await start(H, [H, ...joiners.map((j) => j[0])]); lap('started'); return r; }
}
// this joiner's network drops mid-match: the page is left as liveRejoin leaves it, without its retry timers
async function drop(H, C) {
  await ev(H, () => { const S = window.__frontline.net.session; window.__had = S.remotes.length; });
  await ev(C, () => { const S = window.__frontline.net.session, L = S.link; L.onclose = null; S.link = null; S.live = false; S.reconnecting = true; L.close(); });
  await until(H, () => window.__frontline.net.session.remotes.length < window.__had); await run([H], 8);
}
const hidden = (p, on) => ev(p, (h) => { Object.defineProperty(document, 'hidden', { value: h, configurable: true }); Object.defineProperty(document, 'visibilityState', { value: h ? 'hidden' : 'visible', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }, on);
const me = (p) => ev(p, () => { const F = window.__frontline, G = F.G, S = F.net.session; return { role: S.role, live: !!S.live, reconnecting: !!S.reconnecting, link: !!S.link, state: G.state, team: G.player && G.player.team, scr: [...document.querySelectorAll('.screen')].filter((e) => !e.classList.contains('hidden')).map((e) => e.id).join(','), status: document.getElementById('mpStatus').textContent, banner: document.getElementById('banner').textContent.trim() }; });
const unit = (H, name) => ev(H, (n) => { const u = window.__frontline.G.units.find((q) => (q.isPlayer ? 'me' : q.name) === n); return u ? { alive: u.alive, team: u.team, kills: u.kills, deaths: u.deaths, gg: u.gg, assists: u.assists, style: u.soldier && u.soldier.style } : null; }, name);
const T1 = {}, T2 = {}, T3 = {}, T4 = {};
const H = await mk('HOST'), A = await mk('ANNA'), B = await mk('BEN'), pages = [H, A, B]; lap('pages');

// C1: ANNA's link drops, the match ends while she is away, and she gets back into the room: her old map must go away.
T1.C1 = async () => {
  await room(H, { mode: 'ffa' }, [[A, 'ANNA'], [B, 'BEN']]);
  await drop(H, A); await ev(H, () => window.__frontline.endMatch('time')); await sleep(60);
  await join(H, A, 'ANNA'); await run([H, A, B], 40); const a = await me(A);
  check('C1: back in the room after the match ended: the lobby, with the reason', a.link && a.state === 'menu' && a.scr === 'mp' && !a.reconnecting && /match ended while you were reconnecting/i.test(a.status), a);
  // still running when she is back, and her old copy is still in the room (the host drops it first and sends a lobby list before her start): straight back in
  await room(H, { mode: 'ffa' }, [[A, 'ANNA'], [B, 'BEN']]);
  await ev(H, () => { const r = window.__frontline.net.session.remotes.find((x) => x.name === 'ANNA'); r.link._recv = () => {}; r.link.heard = Date.now() - 5000; });
  await ev(A, () => { const S = window.__frontline.net.session; S.link.onclose = null; S.link = null; S.reply = null; S.live = false; S.reconnecting = true; });
  await join(H, A, 'ANNA'); await run([H, A, B], 40); const a2 = await me(A);
  check('C1: back while the match still runs: in the match, not the lobby', a2.live && a2.state === 'playing' && a2.scr === '' && !/ended while/.test(a2.status), a2);
};

// C2: ANNA, first in line, leaves (goes back to the lobby; closes the page). BEN must know he is next, and take over.
T1.C2 = async () => {
  const order = () => ev(B, () => (window.__frontline.net.session.succ || {}).order);
  await room(H, { mode: 'ffa' }, [[A, 'ANNA'], [B, 'BEN']]); const o0 = await order();
  await ev(A, () => window.__frontline.net.clientQuit()); await sleep(80); const o1 = await order();
  check('C2: a player who went back to the lobby is out of the take-over line', String(o0) === 'ANNA,BEN' && String(o1) === 'BEN', [o0, o1]);
  await room(H, { mode: 'ffa' }, [[A, 'ANNA'], [B, 'BEN']]);
  await ev(A, () => window.__frontline.net.leave()); await sleep(80); await ev(H, () => window.__frontline.net.leave()); await sleep(80); const b = await me(B);
  check('C2: the next player takes over when the first in line had already left', b.role === 'host' && b.live && b.state === 'playing', b);
};

// C3: two people called BOB. The host calls the second one BOB2, and BOB2 has to know that when it is told to take over.
T1.C3 = async () => {
  await room(H, { mode: 'ffa' }, [[A, 'BOB'], [B, 'BOB']]);
  await ev(H, () => { window.__frontline.G.units.find((u) => u.name === 'BOB2').kills = 4; }); await run([H, A, B], 20);
  check('C3: a renamed player knows its name', (await ev(B, () => window.__frontline.net.session.name)) === 'BOB2', await ev(B, () => window.__frontline.net.session.name));
  await ev(A, () => window.__frontline.net.leave()); await sleep(80); await ev(H, () => window.__frontline.net.leave()); await sleep(80);
  const b = await me(B), k = await ev(B, () => window.__frontline.G.player.kills);
  check('C3: a renamed player takes over, with its score', b.role === 'host' && b.live && k === 4, { b, k });
};

// C4: ANNA is on team 1 and leading when she takes over: same side, same score, sides still even, BEN still an enemy.
T1.C4 = async () => {
  await room(H, { mode: 'tdm', count: 3 }, [[A, 'ANNA'], [B, 'BEN']]);
  const t0 = [(await me(A)).team, (await me(B)).team]; await ev(H, () => { window.__frontline.G.match.teamScores = [2, 7]; }); await run([H, A, B], 60);
  await ev(B, () => window.__frontline.net.leave()); await sleep(60); await ev(H, () => window.__frontline.net.leave()); await sleep(80);
  const a = await ev(A, () => { const G = window.__frontline.G, n = [0, 0]; for (const u of G.units) n[u.team]++; return { role: window.__frontline.net.session.role, team: G.player.team, ts: G.match.teamScores, sides: n, kept: Object.keys(window.__frontline.net.session.liveCfg).includes('hostTeam') }; });
  check('C4: the new host stays on their side with the score, sides even', t0[0] === 1 && a.role === 'host' && a.team === 1 && String(a.ts) === '2,7' && String(a.sides) === '3,3' && !a.kept, { t0, a });
  await ev(A, () => { window.__frontline.net.session.code = 'KQXPB'; }); await join(A, B, 'BEN'); await run([A, B], 24); const b = await unit(B, 'ANNA');
  check('C4: a joiner sees the new host on that side too', b && b.team === 1, b);
};

// C5: the host leaves in the warm-up. ANNA takes over: her lobby shows the room's settings and the real match really starts.
T1.C5 = async () => {
  await room(H, { mode: 'gungame', map: 'yard' }, [[A, 'ANNA'], [B, 'BEN']], false); await ev(H, () => window.__frontline.net.hostWarmup()); await sleep(60); await run([H, A, B], 40);
  await ev(H, () => window.__frontline.net.leave()); await sleep(80); await run([A], 20);
  const w = await ev(A, () => { const m = window.__frontline.G.match; return { role: window.__frontline.net.session.role, warm: m.warmup, mode: m.mode }; });
  await ev(B, () => window.__frontline.net.leave()); await join(A, B, 'BEN'); await ready(B); await run([A, B], 20);
  await ev(A, () => document.getElementById('warmEnd').click()); await sleep(100); const lobby = await ev(A, () => document.getElementById('mpMode').value); await sleep(1000);
  const r = await ev(A, () => { const m = window.__frontline.G.match, S = window.__frontline.net.session; return { live: S.live, warm: m.warmup, mode: m.mode, cfg: S.cfg.mode }; });
  check('C5: the warm-up goes on under the new host', w.role === 'host' && w.warm && w.mode === 'ffa', w);
  check('C5: her lobby shows the match that Start runs', lobby === 'gungame' && r.cfg === 'gungame', { lobby, r });
  check('C5: ending the warm-up starts the real match', r.live && !r.warm && r.mode === 'gungame', r);
};

// C6: free for all to 10, HOST and ANNA both on 9, ANNA with fewer deaths. The winning kill must reach everybody, once.
T1.C6 = async () => {
  const end = (p) => ev(p, () => { const F = window.__frontline, G = F.G; return { state: G.state, title: document.getElementById('endTitle').textContent, board: G.units.map((u) => [u === G.player ? F.net.session.name : u.name, u.kills, u.deaths].join(' ')).sort().join(', '), xp: [...G.match.xp.values()].filter((e) => e.label === 'Elimination').reduce((a, e) => a + e.count, 0) }; });
  const last = async (winner) => { // winner lands the last kill, on BEN
    await room(H, { mode: 'ffa', limits: { ffa: { score: 10, time: 10 } } }, [[A, 'ANNA'], [B, 'BEN']]);
    await ev(H, (w) => { const F = window.__frontline, G = F.G, u = (n) => G.units.find((q) => (q.isPlayer ? 'HOST' : q.name) === n); for (const q of G.units) q.protectUntil = 0;
      window.__kills = 0; const l = u('BEN').rec.link, s = l.send.bind(l); l.send = (o) => { if (o.t === 'kill') window.__kills++; s(o); };
      Object.assign(u('HOST'), { kills: 9, deaths: 3 }); Object.assign(u('ANNA'), { kills: 9, deaths: 0 }); }, winner); await run([H, A, B], 24);
    await ev(H, (w) => { const F = window.__frontline, G = F.G, u = (n) => G.units.find((q) => (q.isPlayer ? 'HOST' : q.name) === n); F.damage(u('BEN'), 999, u(w), { weapon: 'm4', claim: true }); }, winner);
    await sleep(60); await run([H, A, B], 24); for (const p of pages) await ev(p, () => { for (let i = 0; i < 300 && window.__frontline.G.state === 'finale'; i++) window.__step(4, 50); });
    return [await end(H), await end(A), await end(B), await ev(H, () => window.__kills)];
  };
  const [h, a, b, n] = await last('HOST');
  check('C6: one winner, the same final board for all', h.title === 'Victory' && a.title === 'Defeat' && b.title === 'Defeat' && h.board === a.board && a.board === b.board && /BEN 0 1/.test(b.board), { h, a, b });
  check('C6: the last kill is sent once', n === 1, n);
  const [h2, a2] = await last('ANNA');
  check('C6: a joiner who lands the winning kill wins, with its XP', a2.title === 'Victory' && h2.title === 'Defeat' && a2.xp === 1 && a2.board === h2.board, { h2, a2 });
};

// C17: BEN joins mid-match, the match ends, the host presses Play again. And: someone who isn't ready is named, in the lobby.
T1.C17 = async () => {
  await room(H, { mode: 'ffa' }, [[A, 'ANNA']]); await join(H, B, 'BEN'); await run([H, A, B], 20);
  const again = async () => { await ev(H, () => window.__frontline.endMatch('time')); await sleep(40); for (const p of pages) await ev(p, () => { for (let i = 0; i < 300 && window.__frontline.G.state === 'finale'; i++) window.__step(4, 50); }); await ev(H, () => document.getElementById('again').click()); await sleep(60); await run([H, A, B], 20); };
  await again(); const h = await me(H), b = await me(B);
  check('C17: Play again works after a late join', h.live && h.state !== 'ended' && b.live && b.state !== 'ended', { h, b });
  await ev(B, () => window.__frontline.net.setReady(false)); await sleep(40); await again(); const h2 = await me(H);
  check('C17: Play again with someone not ready: the lobby, with the name', !h2.live && h2.scr === 'mp' && /Waiting for BEN/.test(h2.status), h2);
  await room(H, { mode: 'ffa' }, [[A, 'ANNA']], false); await ev(H, () => window.__frontline.net.hostWarmup()); await sleep(60); await run([H, A], 20);
  check('C17: a warm-up does not make anyone ready', String(await ev(H, () => window.__frontline.net.notReady())) === 'ANNA', await ev(H, () => window.__frontline.net.notReady()));
};

// C7: Gun Game. BEN is on tier 4 and reconnects: same tier, same gun. The same after a host change, for the new host and the others.
T2.C7 = async () => {
  await room(H, { mode: 'gungame' }, [[A, 'ANNA'], [B, 'BEN']]);
  await ev(H, () => { const G = window.__frontline.G, u = (n) => G.units.find((q) => q.name === n); Object.assign(u('ANNA'), { gg: 7, kills: 7 }); Object.assign(u('BEN'), { gg: 3, kills: 3 }); }); await run([H, A, B], 24);
  const mine = (p) => ev(p, () => { const P = window.__frontline.G.player; return { gg: P.gg, gun: P.weapons[0], kills: P.kills }; });
  await drop(H, B); await join(H, B, 'BEN'); await run([H, A, B], 24); const u = await unit(H, 'BEN'), b0 = await mine(B);
  check('C7: a reconnect keeps the Gun Game tier and its gun', u.gg === 3 && u.kills === 3 && b0.gg === 3 && b0.gun === 'mp5', { u, b0 });
  await ev(H, () => window.__frontline.net.leave()); await sleep(80); await run([A], 8); const a2 = { ...(await mine(A)), role: (await me(A)).role };
  check('C7: the new host keeps the tier and gun', a2.role === 'host' && a2.gg === 7 && a2.gun === 'l96', a2);
  await ev(B, () => window.__frontline.net.leave()); await join(A, B, 'BEN'); await run([A, B], 24); const b = await mine(B);
  check('C7: the others keep theirs after a host change', b.gg === 3 && b.gun === 'mp5', b);
};

// C8: Infection. A reconnect is no cure; nobody infected any more: someone new is; no survivors left: the match ends.
T2.C8 = async () => {
  const sides = (o) => ev(H, (o) => { const F = window.__frontline, G = F.G; for (const u of G.units) { const t = o[u.isPlayer ? 'HOST' : u.name]; if (t && u.remote) F.net.session.toRemote(u, { t: 'mode', inf: 1 }); u.team = t; } }, o);
  await room(H, { mode: 'infection' }, [[A, 'ANNA'], [B, 'BEN']]); await sides({ HOST: 0, ANNA: 1, BEN: 0 }); await run([H, A, B], 24);
  await drop(H, A); await run([H, B], 60); await join(H, A, 'ANNA'); await run([H, A, B], 24);
  const u = await unit(H, 'ANNA'), a = await ev(A, () => { const P = window.__frontline.G.player; return { team: P.team, guns: P.weapons.join(), fast: P.speedMul }; }), n = await ev(H, () => window.__frontline.G.units.filter((q) => q.team === 1).length);
  check('C8: an infected player who reconnects is still infected', u.team === 1 && u.style === 'infected' && a.team === 1 && a.guns === 'knife' && a.fast === 1.25 && n === 1, { u, a, n });
  await ev(A, () => window.__frontline.net.leave()); await sleep(60);
  const s0 = await ev(H, () => { window.__step(60, 50); return window.__frontline.G.units.filter((q) => q.team === 1).length; }), s1 = await ev(H, () => { window.__step(160, 50); return window.__frontline.G.units.filter((q) => q.team === 1).length; });
  check('C8: the only infected player left: someone else is infected, after a wait', s0 === 0 && s1 === 1, [s0, s1]);
  await room(H, { mode: 'infection' }, [[A, 'ANNA'], [B, 'BEN']]); await sides({ HOST: 1, ANNA: 1, BEN: 0 }); await run([H, A, B], 12);
  await ev(B, () => window.__frontline.net.leave()); await sleep(60); const e0 = await ev(H, () => { window.__step(60, 50); return window.__frontline.G.state; }), e1 = await ev(H, () => { for (let i = 0; i < 60; i++) window.__step(8, 50); return window.__frontline.G.state + ' ' + document.getElementById('endTitle').textContent; });
  check('C8: the last survivor left: the infected win, after a wait', e0 === 'playing' && e1 === 'ended Victory', [e0, e1]);
  // an infected joiner is as fast as an infected host, also after a respawn
  await room(H, { mode: 'infection' }, [[A, 'ANNA']]); await sides({ HOST: 0, ANNA: 1 }); await run([H, A], 12);
  await ev(H, () => { const F = window.__frontline, u = F.G.units.find((q) => q.name === 'ANNA'); u.protectUntil = 0; F.damage(u, 999, null, { weapon: 'fall' }); }); await sleep(40); for (let i = 0; i < 5; i++) { for (const p of [H, A]) await ev(p, () => window.__step(16, 50)); await sleep(10); }
  const f = await ev(A, () => { const P = window.__frontline.G.player; return { alive: P.alive, fast: P.speedMul, deaths: P.deaths }; });
  check('C8: an infected joiner keeps the speed after a respawn', f.alive && f.deaths === 1 && f.fast === 1.25, f);
  // a host change: ANNA (survivor) takes over, BEN (infected) comes back
  await room(H, { mode: 'infection' }, [[A, 'ANNA'], [B, 'BEN']]); await sides({ HOST: 0, ANNA: 0, BEN: 1 }); await run([H, A, B], 24);
  await ev(H, () => window.__frontline.net.leave()); await sleep(80); await ev(B, () => window.__frontline.net.leave()); await run([A], 40); await join(A, B, 'BEN'); await run([A, B], 24);
  const h = await ev(A, () => { const G = window.__frontline.G; return { state: G.state, team: G.player.team, guns: G.player.weapons.join(), ben: (G.units.find((q) => q.name === 'BEN') || {}).team }; });
  check('C8: a host change keeps who is infected', h.state === 'playing' && h.team === 0 && h.guns !== 'knife' && h.ben === 1, h);
};

// C9: Search & Destroy. ANNA is dead and reconnects in the same round: still out. In the next round she plays again.
T2.C9 = async () => {
  await room(H, { mode: 'snd', count: 2 }, [[A, 'ANNA'], [B, 'BEN']]);
  const round = () => ev(H, () => window.__frontline.G.match.hook.netState()[0]);
  await ev(H, () => { const F = window.__frontline; for (const b of F.G.bots) b.brain.stunUntil = 1e9; const u = F.G.units.find((q) => q.name === 'ANNA'); u.protectUntil = 0; F.damage(u, 999, null, { weapon: 'fall' }); }); await run([H, A, B], 12); const r0 = await round(), u0 = await unit(H, 'ANNA');
  await drop(H, A); await join(H, A, 'ANNA'); await run([H, A, B], 24); const u = await unit(H, 'ANNA'), a = await ev(A, () => { const G = window.__frontline.G; return { alive: G.player.alive, state: G.state, wait: document.getElementById('deathTimer').textContent, deaths: G.player.deaths }; }), b = await unit(B, 'ANNA');
  check('C9: dead in this round stays dead after a reconnect', !u0.alive && (await round()) === r0 && !u.alive && !a.alive && a.state === 'dead' && /next round/.test(a.wait) && a.deaths === 1 && b && !b.alive, { r0, u, a, b });
  await ev(H, () => { const G = window.__frontline.G; for (const q of G.units) if (q.team === 1 && q.alive) { q.protectUntil = 0; window.__frontline.damage(q, 999, null, { weapon: 'fall' }); } }); for (let i = 0; i < 14; i++) { for (const p of pages) await ev(p, () => window.__step(8, 50)); await sleep(8); }
  const u2 = await unit(H, 'ANNA'), a2 = await me(A); check('C9: and plays the next round', (await round()) === r0 + 1 && u2.alive && a2.state === 'playing', { r: await round(), u2, a2 });
  // someone who was alive comes back at once, as before
  await drop(H, B); await join(H, B, 'BEN'); await run([H, A, B], 12); check('C9: someone who was alive comes back alive', (await unit(H, 'BEN')).alive, await unit(H, 'BEN'));
};

// C19: a join that is given up (Back) and fails only later must not touch the room the player is in by then.
T1.C19 = async () => {
  await room(H, { mode: 'ffa' }, [], false);
  await ev(A, () => { const net = window.__frontline.net; window.__NET_OPTS.fakeRooms = { DEADX: 'down' }; net.joinCode('ANNA', 'DEADX').catch(() => {}); net.leave(); net.hostOpen('ANNA', { mode: 'ffa', map: 'yard', skill: 5, count: 0, bots: {} }); }); await sleep(60);
  const s = (await me(A)).status; check('C19: the error of a join you left stays out of your new room', /Room ready/.test(s), s);
  // ANNA loses the host in the lobby and rejoins by herself; while that try hangs she presses Back and joins another room
  await join(H, A, 'ANNA'); const inv = await ev(H, () => window.__frontline.net.hostInvite());
  await ev(A, (code) => { const net = window.__frontline.net; window.__rep = null;
    window.__NET_OPTS.fakeRooms = { get KQXPA() { queueMicrotask(() => { net.leave(); net.joinManual('ANNA', code).then((r) => { window.__rep = r; }); }); return 'down'; } }; // runs before the failure arrives
    net.session.joined = { code: 'KQXPA', spec: false }; net.session.link.close(); }, inv);
  const rep = await until(A, () => window.__rep, 8000); await ev(H, (r) => window.__frontline.net.hostAccept(r), rep || ''); await until(A, () => !!window.__frontline.net.session.link); await sleep(80);
  const a = await ev(A, () => { const S = window.__frontline.net.session; return { link: !!S.link, joined: S.joined, status: document.getElementById('mpStatus').textContent }; });
  check('C19: an old rejoin does not come back to life in another room', a.link && !a.joined && /^Connected/.test(a.status), a);
};

// C11: what already lies around must be there for someone who comes in mid-match (32 s in: their clock then jumps to the host's).
T2.C11 = async () => {
  await room(H, { mode: 'ffa', power: false }, [[A, 'ANNA'], [B, 'BEN']]); await ev(H, () => { for (let i = 0; i < 64; i++) window.__step(10, 50); }); await sleep(40); await run([A, B], 8);
  await ev(H, () => { const F = window.__frontline; F.worldprops.dropWeapon('rpg', 3, 0, 3, null, true); F.worldprops.dropWeapon('ak47', 4, 0, 3); });
  const guns = (p) => ev(p, () => window.__frontline.worldprops.drops.map((d) => d.id).join());
  await drop(H, A); await join(H, A, 'ANNA'); await run([H, A, B], 32); const g = [await guns(H), await guns(B), await guns(A)];
  check('C11: guns on the ground are there after a reconnect, once', g[0] === 'rpg,ak47' && g[1] === g[0] && g[2] === g[0], g);
  await ev(H, () => { const F = window.__frontline, D = F.worldprops; D.drops.slice().forEach(D.removeDrop); }); await run([H, A], 8); check('C11: and gone when the host says so', (await guns(A)) === '', await guns(A));
  // the power weapon stays for joiners too when many guns lie around (the host keeps the ten newest and every power weapon)
  await ev(H, () => { const D = window.__frontline.worldprops; D.dropWeapon('rpg', 3, 0, 3, null, true); for (let i = 0; i < 14; i++) D.dropWeapon('ak47', 4 + i, 0, 3); }); await sleep(40); await run([H, A], 8); const n = [await guns(H), await guns(A), await guns(B)];
  check('C11 again: a power weapon does not vanish for joiners when many guns lie around', /^rpg(,ak47){9}$/.test(n[0]) && n[1] === n[0] && n[2] === n[0], n);
  await ev(H, () => { const D = window.__frontline.worldprops; D.drops.slice().forEach(D.removeDrop); });
  // a claymore, a sentry and a falling care package; a watcher gets them too
  const set = (p) => ev(p, () => { const F = window.__frontline, s = F.streakState; return [F.claymores.length, s.sentries.length, s.crates.length].join(); });
  await ev(H, () => { const F = window.__frontline, u = F.G.units.find((q) => q.name === 'BEN'), l = u.rec.link; F.placeClaymore(F.G.player, 5, 0, 5, 0); u.sready = ['sentry', 'care']; l.onmsg({ t: 'use', id: 'sentry', x: u.x + 1, z: u.z, yaw: 0 }); l.onmsg({ t: 'use', id: 'care', x: 2, z: 2 }); }); await run([H, B], 12);
  await drop(H, A); await join(H, A, 'ANNA'); await run([H, A, B], 16); const w = [await set(H), await set(B), await set(A)];
  await ev(A, () => window.__frontline.net.leave()); await sleep(40); await join(H, A, 'ANNA', true); await run([H, A, B], 16); w.push(await set(A));
  check('C11: claymores, sentries and care packages too, also for a watcher', w.every((x) => x === '1,1,1'), w);
};

// Follow-up to C11: a snapshot can overtake the start (another channel). The page then asks for its start ('need'), as here.
// What lies around must still be there once, and a watcher must still see the players.
T2.need = async () => {
  await room(H, { mode: 'ffa', power: false }, [[A, 'ANNA']]);
  await ev(H, () => { const F = window.__frontline, u = F.G.units.find((q) => q.name === 'ANNA'), l = u.rec.link; F.worldprops.dropWeapon('ak47', 4, 0, 3); F.placeClaymore(F.G.player, 5, 0, 5, 0); u.sready = ['sentry', 'care']; l.onmsg({ t: 'use', id: 'sentry', x: u.x + 1, z: u.z, yaw: 0 }); l.onmsg({ t: 'use', id: 'care', x: 6, z: 6 }); }); await run([H, A], 8);
  const see = (p) => ev(p, () => { const F = window.__frontline, s = F.streakState; return [F.worldprops.drops.length, F.claymores.length, s.sentries.length, s.crates.length, F.G.units.filter((u) => !u.isPlayer).length].join(); });
  const ask = async (spec) => { await join(H, B, 'BEN', spec); await ev(B, () => window.__frontline.net.session.link.send({ t: 'need' })); await sleep(60); await run([H, A, B], 16); return see(B); };
  const p = await ask(false); await ev(B, () => window.__frontline.net.leave()); await sleep(60); const w = await ask(true);
  check('C11 again: asking twice for the start shows nothing twice', p === '1,1,1,1,2', p);
  check('C11 again: a watcher who asks twice still sees the players', w === '1,1,1,1,2', w);
};

// C16: BEN comes in while the host's tab is hidden: he is told why nothing moves, and when it goes on.
T2.C16 = async () => {
  await room(H, { mode: 'ffa' }, [[A, 'ANNA']]); await hidden(H, true); await sleep(40); await join(H, B, 'BEN'); await run([A, B], 24);
  const p = (q) => ev(q, () => !!window.__frontline.net.session.hostPaused), x = [await p(A), await p(B)]; await hidden(H, false); await sleep(40); x.push(await p(B));
  check('C16: joining a paused match says so', String(x) === 'true,true,false', x);
};

// C20: BEN presses Watch after the start. When the host leaves he must know where everyone goes, as watchers from the start do.
T1.C20 = async () => {
  await room(H, { mode: 'ffa' }, [[A, 'ANNA']]); await join(H, B, 'BEN', true); await run([H, A, B], 12);
  const o = await ev(B, () => window.__frontline.net.session.succ); await ev(H, () => window.__frontline.net.leave()); await sleep(80); await run([B], 8); const b = await me(B), a = await me(A);
  check('C20: a late watcher follows the players to the new host', o && String(o.order) === 'ANNA' && a.role === 'host' && b.reconnecting && /ANNA is taking over/.test(b.banner), { o, b });
};

// C15: only a watcher in the room, and the host leaves: "The host closed the room", not "undefined is taking over".
T1.C15 = async () => {
  await room(H, { mode: 'ffa', count: 3 }, [[A, 'ANNA', true]]); await ev(H, () => window.__frontline.net.leave()); await sleep(80); await run([A], 8); const a = await me(A);
  check('C15: a watcher left alone is told the host closed the room', a.scr === 'mp' && !a.reconnecting && /host closed the room/i.test(a.status) && !/undefined/.test(a.banner), a);
};

// C22: flag captures and captured zones are told to joiners, once, not only to the host.
const listen = (p) => ev(p, () => { window.__seen = []; window.__last = {}; for (const id of ['banner', 'notice']) window.__last[id] = document.getElementById(id).textContent.trim(); });
const hear = async (ps, n) => { for (let i = 0; i < n; i += 4) { for (const p of ps) await ev(p, () => { window.__step(4, 33); for (const id of ['banner', 'notice']) { const t = document.getElementById(id).textContent.trim(); if (t && t !== window.__last[id]) { window.__last[id] = t; window.__seen.push(t); } } }); await sleep(4); } return Promise.all(ps.map((p) => ev(p, () => window.__seen))); };
T3.C22 = async () => {
  await room(H, { mode: 'ctf' }, [[A, 'ANNA'], [B, 'BEN']]); for (const p of pages) await listen(p); // ANNA is on team 1, BEN on the host's
  const f = await ev(H, () => { const G = window.__frontline.G, f = G.match.hook.netState().map((q) => ({ x: q[2], y: q[3], z: q[4] })); Object.assign(G.player, f[1]); return f; }); await hear(pages, 16);
  await ev(H, (q) => Object.assign(window.__frontline.G.player, q), f[0]); const s = await hear(pages, 60); check('C22: who has which flag reads right', s[1].some((t) => t === 'HOST has your flag') && s[2].some((t) => t === 'HOST has the enemy flag'), s); const n = s.map((l) => l.filter((t) => /captured/.test(t)));
  check('C22: a flag capture is told to everyone, from their side', n.every((l) => l.length === 1) && /^Flag captured/.test(n[0]) && /^Enemy captured/.test(n[1]) && /^Flag captured/.test(n[2]), n);
  await room(H, { mode: 'dom' }, [[A, 'ANNA']]); for (const p of [H, A]) await listen(p);
  const stand = () => ev(H, () => { const F = window.__frontline; Object.assign(F.G.player, F.zones(3)[0]); }); await stand(); let z = []; for (let i = 0; i < 6; i++) { await stand(); z = await hear([H, A], 40); }
  check('C22: a captured zone is told to everyone', z.every((l) => l.filter((t) => /captured A/.test(t)).length === 1) && /Your team captured A/.test(z[0]) && !/Your team captured A/.test(z[1]), z); // (a bot may take another zone meanwhile)
  await join(H, B, 'BEN'); await listen(B); const [b] = (await hear([B, H], 20)); check('C22: a late joiner is not told what was captured before', !b.some((t) => /captured/.test(t)), b);
};

// C23: everyone hears that a power weapon is up, once each, not only the host; not someone who comes in later.
T3.C23 = async () => {
  await room(H, { mode: 'ffa' }, [[A, 'ANNA']]); for (const p of [H, A]) await listen(p);
  await ev(H, () => { const s = window.__frontline.G.match.powerSpots; s[0].next = window.__frontline.G.now + 0.3; s[1].next = 1e9; }); const s = (await hear([H, A], 40)).map((l) => l.filter((t) => /Power weapon up/.test(t)));
  await join(H, B, 'BEN'); await listen(B); const [b] = await hear([B, H], 16), gun = await ev(B, () => window.__frontline.worldprops.drops.length);
  check('C23: everyone is told that a power weapon is up', s[0].length === 1 && String(s[1]) === String(s[0]) && !b.some((t) => /Power/.test(t)) && gun === 1, { s, b, gun });
};

// C10: ANNA helps with a kill: everyone's board shows it and she gets the XP, once; a reconnect keeps the number without new XP.
T3.C10 = async () => {
  const hurt = () => ev(H, () => { const F = window.__frontline, G = F.G, u = (n) => G.units.find((q) => q.name === n); for (const q of G.units) q.protectUntil = 0; F.damage(G.player, 60, u('ANNA'), { weapon: 'm4', claim: true }); F.damage(G.player, 60, u('BEN'), { weapon: 'm4', claim: true }); });
  const got = (p) => ev(p, () => { const G = window.__frontline.G, u = G.units.find((q) => q.name === 'ANNA') || G.player, x = G.match.xp.get('Assist'); return [u.assists, x ? x.count : 0].join(); });
  await room(H, { mode: 'ffa' }, [[A, 'ANNA'], [B, 'BEN']]); await hurt(); for (let i = 0; i < 6; i++) { for (const p of pages) await ev(p, () => window.__step(8, 50)); await sleep(6); }
  const x = [await got(H), await got(A), await got(B)]; check('C10: assists show on every board, with the XP for the helper', String(x) === '1,0,1,1,1,0', x);
  await drop(H, A); await join(H, A, 'ANNA'); for (let i = 0; i < 4; i++) { for (const p of pages) await ev(p, () => window.__step(8, 50)); await sleep(6); } const y = [await got(H), await got(A)]; check('C10: a reconnect keeps the assists, without new XP', String(y) === '1,0,1,0', y);
  await run([H, A, B], 200); await hurt(); await ev(H, () => window.__frontline.endMatch('time')); await sleep(60); const z = await got(A); check('C10: an assist in the last second counts too', z === '2,1', z);
};

// C25: on a joiner every bot wears exactly what it wears on the host: team, operator, wave type, zombie, infected. Also after
// a late join, and the host in person when infected.
T3.C25 = async () => {
  const looks = (p) => ev(p, () => { const o = {}; for (const u of window.__frontline.G.units) if (u.soldier && !u.human) { const k = u.soldier.opts, g = u.soldier.geo.hi; let sum = 0; const c = g.attributes.color.array; for (let i = 0; i < c.length; i += 7) sum += c[i] * (i % 97); o[u.hid || u.id] = [u.name, u.soldier.style, k.uniform, k.accent, k.helmet, !!k.noHelmet, k.body, k.hairStyle, u.soldier.root.scale.x, u.soldier.style === 'zombie' && u.soldier.gunId, c.length, sum.toFixed(3)].join(); } return o; });
  const same = async (id, ps, n, kinds) => { const l = []; for (const p of ps) l.push(await looks(p)); const h = Object.keys(l[0]); check(id, h.length >= n && new Set(Object.values(l[0]).map((v) => v.split(',').slice(1).join())).size >= kinds && l.slice(1).every((x) => JSON.stringify(x) === JSON.stringify(l[0])), l.map((x) => Object.values(x).slice(0, 4))); };
  await room(H, { mode: 'tdm', count: 4 }, [[A, 'ANNA']]); await join(H, B, 'BEN'); await run([H, A, B], 16);
  // 4 v 4 with three people. Blue is your own side (Brian, 2026-12-24): only the armband differs, and it is exactly swapped for the other side.
  const seen = []; for (const p of [H, A, B]) seen.push(Object.entries(await looks(p)).map(([id, v]) => { const f = v.split(','); return { id, band: f[3], rest: [...f.slice(0, 3), ...f.slice(4, -1)].join() }; }));
  const mine = []; for (const p of [H, A, B]) mine.push(await ev(p, () => window.__frontline.G.player.team));
  const bands = [...new Set(seen[0].map((x) => x.band))], swap = (b) => bands[1 - bands.indexOf(b)];
  check('C25: Team Deathmatch bots look the same on a joiner and a late joiner, but for the armband', seen[0].length >= 5 && new Set(seen[0].map((x) => x.rest.split(',').slice(1).join())).size >= 3 && seen.every((l) => JSON.stringify(l.map((x) => [x.id, x.rest])) === JSON.stringify(seen[0].map((x) => [x.id, x.rest]))), seen);
  check('C25: blue armbands are your own side on every screen', bands.length === 2 && new Set(mine).size === 2 && seen.every((l, i) => l.every((x, j) => x.band === (mine[i] === mine[0] ? seen[0][j].band : swap(seen[0][j].band)))), { mine, seen });
  await room(H, { mode: 'zombies' }, [[A, 'ANNA']]); for (let i = 0; i < 26; i++) { for (const p of [H, A]) await ev(p, () => window.__step(8, 50)); await sleep(4); }
  await same('C25: zombies are zombies from the moment they appear', [H, A], 3, 1);
  await room(H, { mode: 'infection', count: 3 }, [[A, 'ANNA']]); await ev(H, () => { const G = window.__frontline.G, b = G.bots.filter((q) => q.team === 0)[0]; G.player.team = 0; b.protectUntil = 0; const z = G.units.find((q) => q.team === 1) || b; window.__frontline.damage(b, 999, z, { weapon: 'knife' }); }); await run([H, A], 24); await join(H, B, 'BEN'); await run([H, A, B], 16);
  await same('C25: infected bots too', [H, A, B], 3, 2);
  await ev(H, () => { window.__frontline.G.player.team = 1; }); await run([H, A], 12); const h = (await unit(A, 'HOST')).style; check('C25: an infected host looks infected', h === 'infected', h);
};

// C12: a watcher and a host who only watches: no match, no win, no XP in Career, a neutral end screen without themselves on
// the board. The players' match counts as before. D11: a joiner's time played counts.
const career = (p) => ev(p, () => { const q = window.__frontline.G.profile; return [q.xp, q.career.matches, q.career.wins, q.career.seconds]; });
const endScreen = (p) => ev(p, () => { for (let i = 0; i < 300 && window.__frontline.G.state === 'finale'; i++) window.__step(4, 50); return { title: document.getElementById('endTitle').textContent, detail: document.getElementById('endDetail').textContent, board: document.getElementById('endBoard').textContent }; });
T3.C12 = async () => {
  await room(H, { mode: 'ctf', hostWatch: true }, [[A, 'ANNA'], [B, 'WES', true]]); const c0 = [await career(H), await career(B), await career(A)];
  await ev(H, () => { window.__frontline.G.match.teamScores = [1, 5]; window.__frontline.endMatch('time'); }); await sleep(60); const e = [await endScreen(H), await endScreen(B), await endScreen(A)], c1 = [await career(H), await career(B), await career(A)];
  check('C12: watching counts for nothing', String(c1.slice(0, 2)) === String(c0.slice(0, 2)) && e[0].title === 'Match over' && e[1].title === 'Match over' && /1.*5/.test(e[1].detail) && !/WES/.test(e[1].board), { c0, c1, e });
  check('C12: playing still does', c1[2][1] === c0[2][1] + 1 && c1[2][2] === c0[2][2] + 1 && c1[2][0] > c0[2][0] && e[2].title === 'Victory', { c0, c1 });
};
// C26: the only friend leaves during the warm-up: no win, no career match, no XP.
T3.C26 = async () => {
  await room(H, { mode: 'ffa' }, [[A, 'ANNA']], false); await ev(H, () => window.__frontline.net.hostWarmup()); await sleep(40); await run([H, A], 40); await ev(H, () => { for (let i = 0; i < 9; i++) window.__step(8, 50); window.__frontline.G.player.kills = 2; }); const c0 = await career(H);
  await ev(A, () => window.__frontline.net.leave()); await sleep(80); const e = await endScreen(H), c1 = await career(H); check('C26: a warm-up never counts', String(c0) === String(c1) && e.title === 'Warm-up over', { c0, c1, e });
};

// C13: co-op range: the host opens the gun rack (B). Everyone else's range goes on; picking and closing work as before.
T3.C13 = async () => {
  const key = (p, c) => ev(p, (c) => document.dispatchEvent(new KeyboardEvent('keydown', { code: c, key: c, bubbles: true, cancelable: true })), c), vis = (p) => ev(p, () => !document.getElementById('armory').classList.contains('hidden'));
  await room(H, { mode: 'range' }, [[A, 'ANNA']]); const x = () => ev(A, () => [...window.__frontline.net.session.proxies.values()].filter((q) => / mover/.test(q.name)).map((q) => q.x.toFixed(2)).join());
  await key(H, 'KeyB'); await run([H, A], 80); const open = await vis(H), x0 = await x(); await run([H, A], 80); const x1 = await x();
  check('C13: the range goes on while the host picks guns', open && x0 !== '' && x0 !== x1, { open, x0, x1 });
  await key(H, 'KeyB'); await run([H, A], 8); const s = await ev(H, () => ({ open: !document.getElementById('armory').classList.contains('hidden'), state: window.__frontline.G.state, paused: !!window.__frontline.G.netPaused }));
  check('C13: closing the rack puts the host back in the game', !s.open && s.state === 'playing' && !s.paused, s);
};

// C14: a surrender vote belongs to its match. C14b / D12: only people in the match count, not those back in the lobby.
T2.C14 = async () => {
  const say = async (p, t) => { await ev(p, (t) => window.__frontline.net.sendChat(t), t); await sleep(50); await run([H], 8); };
  await room(H, { mode: 'survival' }, [[A, 'ANNA'], [B, 'BEN']]); await say(A, '/surrender'); const v = await ev(H, () => !!window.__frontline.net.session.vote);
  await ev(H, () => window.__frontline.endMatch('time')); await sleep(40); await start(H, pages); await say(B, '/yes'); const h = await me(H);
  check('C14: a vote from the last match does not end the next one', v && h.live && h.state === 'playing', { v, h });
  for (const p of [A, B]) await ev(p, () => window.__frontline.net.clientQuit()); await sleep(60); await say(A, '/surrender'); const h1 = await me(H);
  await run([H], 40); await say(H, '/surrender'); const h2 = await ev(H, () => { for (let i = 0; i < 99 && window.__frontline.G.state === 'finale'; i++) window.__step(4, 50); return window.__frontline.G.state; });
  check('C14: people back in the lobby neither count nor start a vote', h1.live && h2 === 'ended', { h1, h2 });
  // D12: team mode, sameTeam: HOST, ANNA and BEN together; BEN goes back to the lobby; two votes are all there are
  await room(H, { mode: 'tdm', count: 3, sameTeam: true }, [[A, 'ANNA'], [B, 'BEN']]); await ev(B, () => window.__frontline.net.clientQuit()); await ev(A, () => window.__frontline.net.clientQuit()); await sleep(60);
  await say(H, '/surrender'); const d = await me(H); check('D12: a surrender passes without the ones who quit to the lobby', !d.live && d.state !== 'playing', d);
  // a kick vote is about the room: people in the lobby still count
  await room(H, { mode: 'ffa' }, [[A, 'ANNA'], [B, 'BEN']], false); await say(A, '/votekick BEN'); await say(H, '/yes'); check('C14: a kick vote still works in the lobby', String(await ev(H, () => window.__frontline.net.session.remotes.map((r) => r.name))) === 'ANNA', 0);
};

// C18: End warm-up, then Start in the lobby at once: the match starts once.
T1.C18 = async () => {
  await room(H, { mode: 'ffa' }, [[A, 'ANNA']], false); await ready(A); await ev(H, () => window.__frontline.net.hostWarmup()); await sleep(40); await run([H, A], 12);
  await ev(H, () => { window.__n = 0; const l = window.__frontline.net.session.remotes[0].link, s = l.send.bind(l); l.send = (o) => { if (o.t === 'start') window.__n++; s(o); }; document.getElementById('warmEnd').click(); });
  await sleep(200); await ev(H, () => document.getElementById('mpStart').click()); await sleep(900); const n = await ev(H, () => window.__n), h = await me(H);
  check('C18: the match after a warm-up starts once', n === 1 && h.live, { n, h });
};

// C21: ANNA is kicked while she waits in the lobby: the first screen with the reason, not a room with a working Ready button.
T1.C21 = async () => {
  await room(H, { mode: 'ffa' }, [[B, 'BEN']], false); await ev(A, () => { window.__frontline.net.leave(); window.__frontline.openMp(); }); const inv = await ev(H, () => window.__frontline.net.hostInvite());
  await ev(A, (c) => { document.getElementById('mpReplyOut').value = ''; document.getElementById('mpInviteIn').value = c; document.getElementById('mpReply').click(); }, inv); const rep = await until(A, () => document.getElementById('mpReplyOut').value);
  await ev(H, (r) => window.__frontline.net.hostAccept(r), rep); await until(A, () => !!window.__frontline.net.session.slot); await sleep(40);
  const st = () => ev(A, () => ({ role: window.__frontline.net.session.role, panel: document.querySelector('#mp .panel').dataset.state, status: document.getElementById('mpStatus').textContent })), a0 = await st();
  await ev(H, () => window.__frontline.net.kick(window.__frontline.net.session.remotes.find((r) => r.name !== 'BEN').slot)); await sleep(80); const a1 = await st();
  check('C21: kicked in the lobby: back to the first screen, with the reason', a0.panel === 'client' && a1.role === null && a1.panel === 'choose' && /removed you/.test(a1.status), { a0, a1 });
};

// F3: ANNA switches apps for a while: shots, grenades and mortars from then don't all go off together when she is back.
T3.F3 = async () => {
  await room(H, { mode: 'ffa' }, [[A, 'ANNA'], [B, 'BEN']]); await run([H, A, B], 12);
  const fire = () => ev(H, () => { const F = window.__frontline, S = F.net.session, P = F.G.player; for (let i = 0; i < 6; i++) { F.throwGrenade(P, P.x + i, 1.6, P.z, 1, 2, 1, 2.5); S.shot(P, 'm4', P.x, 1.5, P.z, P.x + 9, 1.5, P.z); window.__step(4); } S.toRemote(F.G.units.find((u) => u.name === 'ANNA'), { t: 'mor', s: [[3, 3, F.G.now + 2]] }); });
  const st = () => ev(A, () => ({ g: window.__frontline.grenades.length, m: window.__frontline.streakState.shells.length, s: window.__gains }));
  const v0 = await st(); await fire(); await sleep(60); const v1 = await st(); await run([H, A], 280); // seen: they are drawn and heard as ever
  await hidden(A, true); const h0 = await st(); await fire(); await sleep(60); const h1 = await st(); await hidden(A, false);
  check('F3: shots and grenades while the page shows are played', v1.g - v0.g === 6 && v1.m === 1 && v1.s > v0.s, { v0, v1 });
  check('F3: nothing piles up while the page is hidden', h1.g === 0 && h1.m === 0 && h1.s === h0.s, { h0, h1 });
  // the other way round: the host's tab is hidden while ANNA shoots; on return BEN doesn't get the old shots in one go
  await hidden(H, true); await sleep(30); await ev(A, () => { const P = window.__frontline.G.player, S = window.__frontline.net.session; for (let i = 0; i < 20; i++) S.shot(P, 'm4', P.x, P.y + 1.5, P.z, P.x + 9, 1.5, P.z); }); await sleep(60); const q = await ev(H, () => window.__frontline.net.session.shots.length); await hidden(H, false);
  check('F3: a hidden host does not save up old shots for everyone', q === 0, q);
};
// D11: a joiner's time played counts.
T3.D11 = async () => {
  await room(H, { mode: 'ffa' }, [[A, 'ANNA']]); const c0 = await career(A); for (let i = 0; i < 12; i++) { for (const p of [H, A]) await ev(p, () => window.__step(10, 50)); await sleep(4); }
  await ev(H, () => window.__frontline.endMatch('time')); await sleep(60); await endScreen(A); const s = (await career(A))[3] - c0[3]; check('D11: a match you joined adds to Time played', s >= 6 && s < 10, s);
};

// ---- 4: choices of 2026-12-22 ----
const size = (p) => ev(p, () => { const F = window.__frontline, n = [0, 0], h = [0, 0]; for (const u of F.G.units) { n[u.team] = (n[u.team] || 0) + 1; if (!u.brain) h[u.team] = (h[u.team] || 0) + 1; } return { n, h, all: F.G.units.length, bots: F.G.bots.length }; });
const secs = async (ps, s) => { for (let i = 0; i < s * 20; i += 8) { for (const p of ps) await ev(p, () => window.__step(8, 50)); await sleep(6); } }; // game seconds
const still = (H) => ev(H, () => { for (const b of window.__frontline.G.bots) b.brain.stunUntil = 1e9; window.__frontline.G.player.protectUntil = 1e9; });
const wipe = (H, t) => ev(H, (t) => { const F = window.__frontline; for (const q of F.G.units.slice()) if (q.team === t && q.alive) { q.protectUntil = 0; F.damage(q, 999, null, { weapon: 'fall' }); } }, t);

// 13B: a joiner who is infected has no grenades or claymore either, and the host refuses them
T4['13B'] = async () => {
  await room(H, { mode: 'infection' }, [[A, 'ANNA'], [B, 'BEN']]); await still(H);
  const who = await ev(H, () => { const F = window.__frontline, u = F.G.units.find((q) => q.remote && q.team === 0); u.protectUntil = 0; F.damage(u, 999, null, { weapon: 'fall' }); return u.name; }), J = who === 'ANNA' ? A : B;
  await secs(pages, 4.4); const a = await ev(J, () => { const F = window.__frontline, P = F.G.player; return { team: P.team, alive: P.alive, n: P.grenades, eq: P.equipLeft }; });
  await ev(J, () => { const F = window.__frontline, P = F.G.player; F.throwGrenade(P, P.x, P.y + 1.5, P.z, 0, 3, 5, 3, 'frag'); F.net.session.link.send({ t: 'clay', x: P.x, y: P.y, z: P.z, yaw: 0 }); }); await sleep(60);
  const h = await ev(H, () => ({ g: window.__frontline.grenades.length, c: window.__frontline.claymores.length }));
  check('13B: an infected joiner has none, and the host refuses theirs', a.team === 1 && a.alive && a.n === 0 && a.eq === 0 && h.g === 0 && h.c === 0, { a, h, who });
};
// 14B: a joiner's screen loses the chopper too
T4['14B'] = async () => {
  await room(H, { mode: 'snd', count: 2 }, [[A, 'ANNA']]); await still(H);
  await ev(H, () => { const F = window.__frontline; F.streakState.ready.push('chopper', 'gunship'); for (let i = 0; i < 2; i++) { dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF' })); dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyF' })); } });
  await run([H, A], 12);
  const air = (p) => ev(p, () => { const s = window.__frontline.streakState; return [s.choppers.length, s.gunships.length]; }), was = [await air(H), await air(A)];
  await wipe(H, 1); await secs([H, A], 5); const now = [await air(H), await air(A)];
  check('14B: chopper and gunship leave on every screen', was[0][0] === 1 && was[1][0] === 1 && was[0][1] === 1 && now.flat().join() === '0,0,0,0', { was, now });
};
// 16A for a joiner: the seat next to the host (an enemy in Free for all) is refused, by their own game and by the host
T4['16A'] = async () => {
  await room(H, { mode: 'ffa', map: 'radar', vehicles: true }, [[A, 'ANNA']]);
  const v = await ev(H, () => { const F = window.__frontline, i = F.vehicles.findIndex((q) => q.seats.length > 1); F.enterVehicle(F.G.player, F.vehicles[i], 0); return i; }); await run([H, A], 24);
  const a = await ev(A, (i) => { const F = window.__frontline, P = F.G.player, v = F.vehicles[i]; Object.assign(P, { x: v.x + v.spec.hw + 1, y: v.y, z: v.z, vx: 0, vy: 0, vz: 0 }); window.__step(3); const prompt = document.getElementById('prompt').textContent; dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE' })); dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE' })); F.net.session.link.send({ t: 'ven', i: v.vid, s: 1, x: P.x, z: P.z }); return prompt; }, v);
  await run([H, A], 24); const h = await ev(H, (i) => !!window.__frontline.vehicles[i].seats[1], v), r = await ev(A, () => !!window.__frontline.G.player.vehicle);
  check('16A: refused for a joiner', /^Enemies are in this/.test(a) && !h && !r, { a, h, r });
};
// 18B: the only other player drops: 15 s to come back; Leave ends the match at once
T4['18B'] = async () => {
  const st = () => ev(H, () => { const G = window.__frontline.G; return { state: G.state, ended: G.match.ended, wait: !!G.match.waiting, now: G.now }; });
  await room(H, { mode: 'ffa' }, [[A, 'ANNA']]); await ev(H, () => { window.__frontline.G.units.find((u) => u.remote).kills = 4; });
  await drop(H, A); const a = await st(); await secs([H], 12); const b = await st(); await join(H, A, 'ANNA'); await run([H, A], 24); await secs([H, A], 6); const c = await st(), k = await unit(H, 'ANNA');
  check('18B: back within 15 s: the match goes on with their score', !a.ended && a.wait && !b.ended && !c.ended && !c.wait && k.kills === 4, { a, b, c, k });
  await drop(H, A); const t0 = (await st()).now; await secs([H], 13.5); const d = await st(); await secs([H], 2.5); const e = await st();
  check('18B: not back after 15 s: the match is over', !d.ended && e.ended, { t0, d, e });
  await room(H, { mode: 'ffa' }, [[A, 'ANNA']]); await ev(A, () => window.__frontline.net.leave()); await until(H, () => !window.__frontline.net.session.remotes.length); await run([H], 8); check('18B: Leave still ends it at once', (await st()).ended, await st());
  // one against one in Search & Destroy: the empty side doesn't lose the round while we wait
  await room(H, { mode: 'snd', count: 0 }, [[A, 'ANNA']]); await drop(H, A); await secs([H], 10); const s = await ev(H, () => { const m = window.__frontline.G.match; return { ts: m.teamScores.join(), r: m.hook.roundNo(), ended: m.ended }; });
  await join(H, A, 'ANNA'); await run([H, A], 24); const u = await unit(H, 'ANNA'); check('18B: Search & Destroy holds the round, and they are back in it', s.ts === '0,0' && s.r === 1 && !s.ended && u.alive && (await me(A)).state === 'playing', { s, u });
};
// 20B: late joiners in team modes were added on top of the bots
T4['20B'] = async () => {
  await room(H, { mode: 'tdm', count: 3 }, [[A, 'ANNA']]); await still(H); const a = await size(H); await join(H, B, 'BEN'); await run(pages, 24); const b = await size(H), c = await size(A);
  check('20B: Team Deathmatch stays 3 v 3', a.n.join() === '3,3' && b.n.join() === '3,3' && b.h[0] + b.h[1] === 3 && b.bots === 3 && c.n.join() === '3,3', { a, b, c });
  await drop(H, B); await join(H, B, 'BEN'); await run(pages, 24); const d = await size(H); check('20B: coming back takes no second bot', d.n.join() === '3,3' && d.bots === 3, d);
  await room(H, { mode: 'ctf', count: 1 }, [[A, 'ANNA']]); const e = await size(H); await join(H, B, 'BEN'); await run(pages, 12); const f = await size(H); check('20B: no bots left to go: people are never removed', e.bots === 0 && f.all === 3, { e, f });
  await room(H, { mode: 'ffa', count: 18 }, [[A, 'ANNA']]); const g = await size(H); await join(H, B, 'BEN'); await run(pages, 12); const h = await size(H); check('20B: never more than 20 in a match', g.all === 20 && h.all === 20 && h.bots === 17, { g, h });
};
// 21B: somebody who joins Search & Destroy in the middle of a round watches, and plays from the next
T4['21B'] = async () => {
  await room(H, { mode: 'snd', count: 3 }, [[A, 'ANNA']]); await still(H); const n0 = await size(H); await join(H, B, 'BEN'); await run(pages, 24);
  const see = () => ev(B, () => { const G = window.__frontline.G; return { alive: G.player.alive, watch: !!G.spectating, state: G.state, tag: document.getElementById('specTag').textContent }; });
  const u = await unit(H, 'BEN'), b = await see(), n1 = await size(H), r0 = await ev(H, () => window.__frontline.G.match.hook.roundNo());
  check('21B: watches first; nobody who is alive vanishes', !u.alive && !b.alive && b.watch && b.state === 'playing' && /^Spectating/.test(b.tag) && n1.bots === n0.bots, { u, b, n0, n1 });
  await wipe(H, 1); await secs(pages, 5); const u2 = await unit(H, 'BEN'), b2 = await see(), n2 = await size(H), r1 = await ev(H, () => window.__frontline.G.match.hook.roundNo());
  check('21B: plays from the next round, and a bot has made way', r1 === r0 + 1 && u2.alive && b2.alive && !b2.watch && n2.n.join() === '3,3' && n2.bots === n0.bots - 1, { r0, r1, u2, b2, n2 });
};
// 23A in a match: Esc in Settings goes back to the pause menu, and in the room it leaves nothing
T4['23A'] = async () => {
  await room(H, { mode: 'ffa' }, [[A, 'ANNA']], false); await ev(A, () => { window.__frontline.G.state = 'menu'; document.querySelector('#mp .panel').dataset.state = 'client'; /* as the Join button does */ }); const esc = () => ev(A, () => { dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape' })); return [...document.querySelectorAll('.screen')].filter((e) => !e.classList.contains('hidden')).map((e) => e.id).join(); });
  const lob = await esc(), link = (await me(A)).link; await ev(A, () => document.getElementById('mpLoadout').click()); const lo = await esc();
  await ready(A); await start(H, [H, A]); const p = await esc(); await ev(A, () => document.getElementById('pauseSettings').click()); const s = await esc(), live = (await me(A)).live;
  check('23A: in a room Esc never leaves it; from the match\'s Settings it goes back to the pause menu', lob === 'mp' && link && lo === 'mp' && p === 'pause' && s === 'pause' && live, { lob, link, lo, p, s, live });
};

//--- end of checks
const list = [T1, T2, T3, T4][part - 1];
for (const id of Object.keys(list)) { if (only.length && !only.includes(id)) continue; try { await list[id](); } catch (e) { check(id + ' ran', false, String(e.stack || e).slice(0, 300)); } }
check('no page errors', !errors.length, errors.slice(0, 4));
console.log(fail.length ? 'FAILED: ' + fail.join(', ') : 'ALL OK review-session ' + part);
process.exitCode = fail.length ? 1 : 0;
await browser.close();
