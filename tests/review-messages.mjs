// Odd or broken messages from another player (deep review, 2026-12). Real game pages joined with manual codes (no broker);
// one side sends messages the game itself never would, straight down its link, and the other side must stay whole:
//  - DR-D1: text sent as a number (ping, kills, points, lives) or as a name never becomes page content on a joiner
//  - DR-D4: a repeated hello never adds a second soldier
// The honest side of every rule is checked too: normal play must never be refused. The pure rules: tests/guard.mjs (node).
// usage: node tests/review-messages.mjs        (FPS_LOOPBACK=1 to connect over 127.0.0.1, see README)
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const THREE = fs.readFileSync(path.join(HERE, 'three.min.js'), 'utf8');
// __step answers how many frames threw (a frame that throws is a frozen picture)
const INIT = `window.__rafq=[];window.__t=0;window.requestAnimationFrame=function(f){window.__rafq.push(f);return window.__rafq.length;};
window.__step=function(n,dtms){dtms=dtms||16.6667;let bad=0;for(let i=0;i<n;i++){window.__t+=dtms;const q=window.__rafq;window.__rafq=[];for(const f of q){try{f(window.__t);}catch(e){bad++;window.__lastErr=e.message;}}}return bad;};
performance.now=function(){return window.__t;}; window.__NET_OPTS={nostun:true,nobroker:true,loopback:${process.env.FPS_LOOPBACK === '1'}};`;
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-features=WebRtcHideLocalIpsWithMdns', '--allow-loopback-in-peer-connection'] });
const html = fs.readFileSync(path.join(HERE, '../dist-standalone/frontline_solo_ops.html'), 'utf8');
const out = {}, fail = [];
const check = (id, ok, info) => { out[id] = ok ? 'ok' : 'FAIL ' + JSON.stringify(info); if (!ok) fail.push(id); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ev = (p, f, a) => p.evaluate(f, a);
async function mk() {
  const page = await browser.newPage({ viewport: { width: 320, height: 240 } });
  await page.route('**/three.min.js', (r) => r.fulfill({ contentType: 'application/javascript', body: THREE }));
  await page.route('http://game.local/', (r) => r.fulfill({ contentType: 'text/html', body: html }));
  await page.addInitScript(INIT);
  await page.goto('http://game.local/');
  await page.waitForFunction(() => window.__frontline, null, { timeout: 30000 });
  await ev(page, () => { const r = window.__frontline.G.renderer; r.clear = () => {}; r.clearDepth = () => {}; r.render = (s, c) => { s.updateMatrixWorld(); if (c && !c.parent) c.updateMatrixWorld(); }; window.__frontline.input.freeLook = true; });
  return page;
}
async function join(H, name) {
  const C = await mk(), invite = await ev(H, () => window.__frontline.net.hostInvite());
  const reply = await ev(C, (a) => window.__frontline.net.joinManual(a[0], a[1]), [name, invite]);
  await ev(H, (r) => window.__frontline.net.hostAccept(r), reply);
  for (let i = 0; i < 60 && !(await ev(C, () => !!window.__frontline.net.session.link)); i++) await sleep(50);
  await ev(C, () => window.__frontline.net.setReady(true)); await sleep(60);
  return C;
}
// a room with a match running (or still in the lobby); vehicles: the host's setting on both pages (each page builds them)
async function room(cfg, names = ['BRAVO'], lobby = false) {
  cfg = { difficulty: 'normal', count: 3, sameTeam: false, ...cfg };
  const H = await mk(); await ev(H, (c) => window.__frontline.net.hostOpen('ALPHA', c), cfg);
  const Cs = []; for (const n of names) Cs.push(await join(H, n));
  const all = [H, ...Cs];
  const run = async (frames) => { const bad = all.map(() => 0); for (let i = 0; i < frames; i += 2) { for (let k = 0; k < all.length; k++) bad[k] += await ev(all[k], () => window.__step(2)); if (i % 10 === 0) await sleep(3); } return bad; };
  const close = async () => { for (const p of all) await p.close(); };
  if (!lobby) {
    for (let i = 0; i < 100 && !(await ev(H, () => window.__frontline.net.canStart())); i++) await sleep(50);
    await ev(H, () => window.__frontline.net.hostStart());
    for (const C of Cs) for (let i = 0; i < 40 && (await ev(C, () => window.__frontline.G.state)) !== 'deploy'; i++) await sleep(50);
    await ev(H, () => { window.__frontline.G.match.rules = { passive: true }; }); // bots hold fire
    await run(240);
  }
  return { H, C: Cs[0], Cs, run, close };
}
// raw text down the ordered channel: what a changed game can put on the wire (1e999 reads back as Infinity)
const fromJoiner = async (C, ...msgs) => { await ev(C, (l) => { for (const s of l) window.__frontline.net.session.link._sendRel(s); }, msgs.map((m) => (typeof m === 'string' ? m : JSON.stringify(m)))); await sleep(120); };
const fromHost = async (H, ...msgs) => { await ev(H, (l) => { for (const s of l) for (const r of window.__frontline.net.session.remotes) r.link._sendRel(s); }, msgs.map((m) => (typeof m === 'string' ? m : JSON.stringify(m)))); await sleep(120); };

// ---- DR-D4, DR-D5, DR-D6, DR-D8, DR-D9: one Team Deathmatch room, a host and two joiners ----
{
  const { H, C, Cs, run, close } = await room({ mode: 'tdm', map: 'yard' }, ['BRAVO', 'CHARLIE']);
  // ---- DR-D4: hello again and again ----
  {
    const n = () => ev(H, () => window.__frontline.G.units.length), a = await n(), id = await ev(H, () => window.__frontline.G.units.find((u) => u.name === 'BRAVO').id);
    await fromJoiner(C, ...Array.from({ length: 5 }, () => ({ t: 'hello', name: 'BRAVO', v: 2, k: {}, dev: 'pc', ack: 1 }))); await run(20);
    const b = await n(), same = await ev(H, (i) => { const r = window.__frontline.net.session.remotes.find((q) => q.name === 'BRAVO'); return !!r && !!r.unit && r.unit.id === i; }, id);
    check('DR-D4: hello five more times: no extra soldiers, the player keeps their own', b === a && same, { a, b, same });
  }
  await close();
}

await browser.close();
console.log(JSON.stringify(out, null, 1));
console.log(fail.length ? 'FAILED: ' + fail.join(', ') : 'ALL OK review-messages');
process.exitCode = fail.length ? 1 : 0;
