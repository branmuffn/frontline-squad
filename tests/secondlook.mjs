// Second look design fixes (Claude Duet, 2026-12), checked in plain node with no browser and no packages:
//   node tests/secondlook.mjs
// Point 1: phones get Controls in the pause menu (no longer hidden); Settings and Controls share a row on phones only.
// Point 2: phones show the hint box ("Host paused", "Host is back", killstreak tips) in the banner's spot, and hud.js
//          makes the hint and the banner take turns on phones.
// Point 3: Quit / End match / Leave match / Restart ask once ("Tap again to ..."), the ask runs out after a few seconds,
//          the button ids stay; the multiplayer pause title says the match is still running; "Play without mouse lock"
//          shows only after a mouse-lock problem.
// Point 4: while joining, the status changes once the host answers; a failed join names the relay only when this try
//          had no relay and the code knows why (off, failed or slow).
// Point 5: wording: "Hold the score" on the phone death screen, Standard / Overkill in Controls, "Back" (not "Leave")
//          on the Multiplayer first screen.
// The browser checks for the same points are in tests/phoneui.mjs (needs Playwright).
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { makeConfirm, CONFIRM_MS } from '../src/ui/confirm.js';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const read = (f) => fs.readFileSync(path.join(HERE, '..', f), 'utf8');
const fails = [], out = {};
const check = (n, ok, info) => { out[n] = ok ? 'ok' : 'FAIL ' + JSON.stringify(info); if (!ok) fails.push(n); };
const css = read('src/styles.css').replace(/\/\*[\s\S]*?\*\//g, ''), html = read('index.html');
const menus = read('src/ui/menus.js'), hud = read('src/ui/hud.js'), lobby = read('src/net/lobby.js');
const transport = read('src/net/transport.js'), net = read('src/net/net.js');
// the declarations of the top-level rules whose selector list names `sel` exactly (later rules win)
const rule = (sel) => {
  const d = {};
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!m[1].split(',').map((x) => x.trim().replace(/\s+/g, ' ')).includes(sel)) continue;
    for (const part of m[2].split(';')) { const k = part.indexOf(':'); if (k > 0) d[part.slice(0, k).trim()] = part.slice(k + 1).trim().replace(/\s+/g, ' '); }
  }
  return d;
};
const hiddenOnPhones = (id) => [...css.matchAll(/([^{}]+)\{[^{}]*display:\s*none[^{}]*\}/g)].some((m) => m[1].split(',').some((x) => x.trim() === 'body.touch #' + id));

// ---- point 1 ----
check('1: Controls is not hidden in the phone pause menu', !hiddenOnPhones('pauseControls'));
check('1: the other computer-only pause items stay hidden on phones', ['freeLook', 'relock', 'lockMsg'].every(hiddenOnPhones));
check('1: Settings and Controls share a row on phones', rule('body.touch .pause-pair').display === 'grid' && /1fr 1fr/.test(rule('body.touch .pause-pair')['grid-template-columns'] || ''), rule('body.touch .pause-pair'));
check('1: computers unchanged (the row wrapper is invisible there)', rule('.pause-pair').display === 'contents', rule('.pause-pair'));
check('1: both buttons are inside the wrapper, ids kept', /<div class="pause-pair"><button id="pauseSettings"[^>]*>Settings<\/button><button id="pauseControls"[^>]*>Controls<\/button><\/div>/.test(html));
check('1: no first-match overlay was added (Brian: pause menu only)', !/first-?match|onboard|overlay/i.test(html.slice(html.indexOf('<section id="pause"'), html.indexOf('<section id="end"'))));

// ---- point 2 ----
check('2: the hint box is no longer hidden on phones', !hiddenOnPhones('hint'));
{
  const h = rule('body.touch #hint');
  check('2: phone hint sits top centre in the banner spot, small', /^calc\(60px/.test(h.top || '') && h.bottom === 'auto' && h['font-size'] === '13px' && /60vw/.test(h['max-width'] || ''), h);
  check('2: computers keep the hint where it was', rule('.hint').bottom === '150px', rule('.hint'));
  // Brian 12-24: right under the score, clear of the crosshair; the chat log steps below it meanwhile
  check('2: the phone chat log steps below the hint and the banner', /body\.touch #hud:has\(> #banner\.show\) \.chatlog \{ top: calc\(110px/.test(css) && /body\.touch #hud:has\(> #hint\.show\) \.chatlog \{ top: calc\(126px/.test(css) && /nth-last-child\(n\+3\)/.test(css));
}
check('2: on phones the hint waits while a banner is up', /if \(input\.touch && bannerBusy\(\)\) \{ hintWait = w; return; \}/.test(hud));
check('2: a waiting hint shows once the banner is done', /if \(hintWait && !bannerBusy\(\)\) \{ const w = hintWait; hintWait = null; showHint\(w\); \}/.test(hud));
check('2: on phones a new banner waits while the hint shows', /if \(bannerQ\.length && input\.touch && rt <= hintUntil\) b\.classList\.remove\('show'\);/.test(hud));
check('2: a new match clears a waiting hint', /hintWait = null; hintUntil = 0;/.test(hud));
check('2: the three messages still go through hud.hint', /hud\.hint\('Host is back'/.test(net) && /hud\.hint\('Host paused'/.test(net) && /hud\.hint\(`New: \$\{s\.name\}`/.test(read('src/entities/streaks.js')));

// ---- point 3 ----
{
  let t = 0; const c = makeConfirm(() => t, 4000);
  const first = c.tap('quit'); t = 1000; const second = c.tap('quit');
  check('3: the first tap only asks, the second tap in time does it', first === false && second === true, { first, second });
  t = 5000; c.tap('quit'); t = 5000 + 4001; const late = c.tap('quit');
  check('3: the ask runs out after a few seconds (a late second tap only asks again)', late === false && c.isArmed('quit'), late);
  c.reset(); t = 20000; c.tap('quit'); t = 20500; const other = c.tap('restart'); t = 21000; const back = c.tap('quit');
  check('3: a tap on another button does not confirm the first one', other === false && back === false, { other, back });
  check('3: the time-out is a few seconds', CONFIRM_MS >= 2000 && CONFIRM_MS <= 6000, CONFIRM_MS);
}
check('3: Quit and Restart go through the ask, ids kept', /\$\('restart'\)\.addEventListener\('click', \(\) => confirmPause\('restart', \(\) => cb\.onRestart\(\)\)\)/.test(menus)
  && /\$\('quit'\)\.addEventListener\('click', \(\) => confirmPause\('quit', \(\) => cb\.onQuit\(\)\)\)/.test(menus) && /<button id="restart"/.test(html) && /<button id="quit"/.test(html));
check('3: the asking label names the action, Tap on phones and Click on computers', /\$\{input\.touch \? 'Tap' : 'Click'\} again to/.test(menus)
  && ['restart the match', 'end the match for everyone', 'leave the match', 'quit to the main menu'].every((w) => menus.includes(w)));
check('3: the label goes back after the time-out', /setTimeout\(\(\) => \{ pauseConfirm\.reset\(\); pauseLabels\(\); \}, CONFIRM_MS\)/.test(menus));
check('3: opening the pause menu starts with no ask pending', /clearTimeout\(confirmTimer\); pauseConfirm\.reset\(\); pauseLabels\(\);/.test(menus));
check('3: multiplayer title says the match is still running', /running \? 'Menu: the match is still running' : 'Paused'/.test(menus) && /<h2 id="pauseTitle">Paused<\/h2>/.test(html));
check('3: Play without mouse lock only after a mouse-lock problem', /\$\('freeLook'\)\.classList\.toggle\('hidden', !lockError \|\| input\.freeLook\)/.test(menus));
check('3: the asking button looks different', /#pause \.btn-ghost\.confirm/.test(css));
for (const f of ['mplobby', 'mpmatrix']) check(`3: tests/${f}.mjs taps Quit twice`, !/getElementById\('quit'\)\.click\(\)/.test(read(`tests/${f}.mjs`)));

// ---- point 4 ----
{
  const store = new Map();
  globalThis.sessionStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)) };
  let answer = null; globalThis.fetch = () => answer();
  const res = (status, body, note) => ({ status, json: async () => body, headers: { get: (k) => (k === 'X-Relay' ? note || null : null) } });
  let n = 0; const fresh = () => import('../src/net/ice.js?sl=' + ++n);
  const later = (ms, v) => new Promise((r) => setTimeout(() => r(v), ms));
  const TURN = { iceServers: [{ urls: ['turn:turn.example.test:3478?transport=udp'], username: 'u', credential: 'c' }], expires: Date.now() + 3600e3 };
  const whyAfter = async (a) => { store.clear(); answer = a; const M = await fresh(); await M.loadRelay(false, 30); return { why: M.relayWhy(), M }; };
  check('4: relay on: no cause', (await whyAfter(() => Promise.resolve(res(200, TURN)))).why === '');
  check('4: 204 with no note: this copy has no relay', (await whyAfter(() => Promise.resolve(res(204, null)))).why === 'unset');
  check('4: 204 with an "off" note: switched off for now', (await whyAfter(() => Promise.resolve(res(204, null, 'off, free limit reached')))).why === 'off');
  check('4: a failed ask (busy, down)', (await whyAfter(() => Promise.resolve(res(429, {})))).why === 'failed');
  const slow = await whyAfter(() => later(200, res(200, TURN)));
  check('4: still waiting for the answer', slow.why === 'slow', slow.why);
  await later(220);
  check('4: a slow answer that lands means relay on', slow.M.relayWhy() === '', slow.M.relayWhy());
  const M = await fresh(), gen = M.NO_ROUTE;
  check('4: relay on for this try: the general message, as before', M.noRouteMsg(true, 'failed') === gen && /same Wi-Fi/.test(gen));
  check('4: no relay set up: the general message', M.noRouteMsg(false, 'unset') === gen && M.noRouteMsg(false, '') === gen);
  check('4: relay failed or slow: names it and says to try again', /relay wasn’t available just now/.test(M.noRouteMsg(false, 'failed')) && /Try again in a minute/.test(M.noRouteMsg(false, 'slow')));
  check('4: relay off: names it', /relay is switched off for now/.test(M.noRouteMsg(false, 'off')));
}
check('4: the join reads relay on / off for THIS try when it connects', /const relayOn = hasTurn\(iceServers\(\)\), why = relayWhy\(\);\s*const conn = peer\.connect/.test(transport)
  && /fromPeerConn\(conn, noRouteMsg\(relayOn, why\)\)/.test(transport));
check('4: the host\'s answer counts as "found the room"', /pc\.signalingState === 'stable' && pc\.remoteDescription/.test(transport) && /onStep\('found'\)/.test(transport));
check('4: the status changes once the room is found', /joinRoom\(code, \(step\) => \{ if \(step === 'found' && S\.tok === tok && !S\.link\) status\('Found the room, connecting… this can take up to 20 s\.'\); \}\)/.test(net));
check('4: hosting still uses the general message', /peer\.on\('connection', \(conn\) => \{ loadRelay\(\); fromPeerConn\(conn\)\./.test(transport));

// ---- point 5 ----
check('5: phone death screen says Hold the score', /content: 'Hold the score at the top for the scoreboard'/.test(css) && !/Tap the score at the top/.test(css));
check('5: Controls names the slot rules that exist (Standard, Overkill)', /Standard: primary, sidearm, knife\. Overkill: three guns, knife on 4/.test(html) && !/Classic:|Two-Gun/.test(html));
check('5: Multiplayer first screen says Back, Leave only once in a room', /<button id="mpBack" class="btn-ghost" type="button">Back<\/button>/.test(html) && /\$\('mpBack'\)\.textContent = s === 'choose' \? 'Back' : 'Leave';/.test(lobby));

// ---- no long dashes in what this change wrote ----
const mine = [read('src/ui/confirm.js'), read('tests/secondlook.mjs')].join('\n');
check('no long dashes in the new files', !mine.includes(String.fromCharCode(0x2014)));

console.log(JSON.stringify(out, null, 1)); console.log(fails.length ? 'FAILED: ' + fails.join(', ') : 'ALL OK secondlook');
process.exitCode = fails.length ? 1 : 0;
