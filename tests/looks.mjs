// Brian's look choices of 2026-12-22 (1 A, 2 A, 3 A, 4 A, 5 B, 6 B, 7 B, 26 A), measured: node tests/looks.mjs
// Phone sizes 915x412, 800x360 and 640x360: no box covers another. Then the contrast of small text, the team accent and the chopper.
import { open } from './harness.mjs';
const fail = [], check = (id, ok, info) => { console.log(`${ok ? 'ok   ' : 'FAIL '}${id} ${JSON.stringify(info)}`); if (!ok) fail.push(id); };
export const setUp = () => { // in the page: a multiplayer-like HUD (ping, Chat, spawn protection) with nobody else needed
  for (let i = 0; i < 9999; i++) clearInterval(i); // lobby.js would hide the ping again
  const F = window.__frontline, G = F.G; F.input.freeLook = true; G.profile.settings.touchGuide = 1; G.profile.settings.killcam = false;
  G.profile.lobby.vehicles = true; F.deploy({ mode: 'sandbox', map: 'radar', skill: 1, count: 0, vehicles: true }); window.__step(220, 33); const $ = (i) => document.getElementById(i);
  window.__mpHud = () => { $('netPing').classList.remove('hidden'); $('netPing').textContent = 'PING 128 ms'; $('protect').style.display = 'block'; const c = document.querySelector('.t-chat'); if (c) c.classList.add('show'); document.querySelectorAll('.t-armory').forEach((e) => e.classList.remove('show')); };
  window.__box = (s) => { const e = document.querySelector(s); if (!e) return null; const r = document.createRange(); const b = s === '#protect' || s === '#netPing' ? (r.selectNodeContents(e), r.getBoundingClientRect()) : e.getBoundingClientRect(); const c = getComputedStyle(e); return b.width && b.height && c.visibility !== 'hidden' && c.display !== 'none' ? { l: Math.round(b.left), t: Math.round(b.top), r: Math.round(b.right), b: Math.round(b.bottom) } : null; };
  window.__drive = (type) => { const v = F.vehicles.find((q) => q.type === type.split(' ')[0]) || F.vehicles[0]; const u = G.player; if (u.vehicle) { u.vehicle.seats[u.seat] = null; u.vehicle = null; } F.enterVehicle(u, v, type === 'jeep gun' ? 1 : 0); window.__step(12, 33); return type; };
};
const BTN = ['.t-fire', '.t-crouch', '.t-jump', '.t-board', '.t-use', '.t-streak', '.t-pause', '.t-chat', '.t-turn', '.t-equip', '.t-stick'];
const OTHER = ['#radar', '#hpNum', '.hp-bar', '.st-bar', '.score', '.hud-streak .pips', '.hud-ammo', ...BTN];
const hits = (a, list) => list.filter(([, b]) => a && b && a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t).map(([n]) => n);
if (!process.env.NORUN) {
  for (const [w, h] of [[915, 412], [800, 360], [640, 360]]) {
    const { browser, page, errors } = await open({ w, h, touch: true });
    const menu = await page.evaluate(() => { window.__frontline.ui.showScreen('menu'); const x = document.getElementById('exitFull'); x.classList.remove('hidden'); const r = document.createRange(); r.selectNodeContents(document.querySelector('#menu .brand h1')); const words = r.getClientRects(), b = x.getBoundingClientRect(); const gaps = [...words].map((q) => Math.max(b.left - q.right, q.top - b.bottom, q.left - b.right)); const bg = getComputedStyle(document.getElementById('menu')).backgroundImage; const a = [...bg.matchAll(/rgba\([^)]*?([\d.]+)\)/g)].map((m) => +m[1]); x.classList.add('hidden'); return { gap: Math.round(Math.min(...gaps)), right: a[a.length - 1] }; });
    check(`26A ${w}x${h}: Exit full screen keeps 6 px from the title, the menu is dark at the right edge`, menu.gap >= 6 && menu.right >= 0.85, menu);
    await page.evaluate(setUp);
    const boxes = (sel) => page.evaluate((sel) => { window.__mpHud(); return sel.map((s) => [s, window.__box(s)]); }, sel);
    let all = await boxes(['#netPing', '#protect', '#killfeed', ...OTHER]), get = (n) => all.find(([s]) => s === n)[1], rest = all.filter(([s]) => OTHER.includes(s) && s !== '.t-board'); // (.t-board is only the invisible area to hold for the scoreboard)
    const ping = get('#netPing'), prot = get('#protect'), pause = get('.t-pause'), chat = get('.t-chat');
    check(`2A ${w}x${h}: the ping is left of Pause and covers nothing`, ping && pause && ping.r <= pause.l && !hits(ping, rest).length, { ping, pause, hits: hits(ping, rest) });
    check(`3A ${w}x${h}: Spawn protection is clear of Chat and the rest`, prot && chat && !hits(prot, rest).length && !hits(prot, [['#netPing', ping]]).length, { prot, chat, hits: hits(prot, rest) });
    const low = await page.evaluate(() => { window.__mpHud(); document.querySelector('.t-tip').classList.add('show'); document.getElementById('killfeed').innerHTML = '<div class="kf"><b>Viper</b> M4A1 <b>Brian</b></div>'; return { tip: window.__box('.t-tip'), feed: window.__box('#killfeed') }; });
    all = await boxes(OTHER); rest = all.filter(([s]) => s !== '.t-board'); await page.evaluate(() => { document.querySelector('.t-tip').classList.remove('show'); document.getElementById('killfeed').innerHTML = ''; });
    check(`${w}x${h}: the sprint tip is clear of 180° Turn and the stick, the kill feed of Chat`, low.tip && low.feed && !hits(low.tip, rest).length && !hits(low.feed, [...rest, ['#protect', prot]]).length, { ...low, hits: [hits(low.tip, rest), hits(low.feed, rest)] });
    for (const type of ['jeep', 'jeep gun', 'atv', 'heli', 'kestrel']) {
      const got = await page.evaluate((t) => window.__drive(t), type); all = await boxes(['#vehHud', '#netPing', '#protect', ...OTHER]); const v = get('#vehHud'); rest = all.filter(([s]) => s !== '#vehHud');
      check(`1A ${w}x${h} ${got}: the vehicle panel is at the bottom centre and covers nothing`, v && Math.abs((v.l + v.r) / 2 - w / 2) < w * 0.06 && h - v.b <= 16 && v.t >= 0 && !hits(v, rest).length, { v, hits: hits(v, rest) });
    }
    check(`${w}x${h}: no page errors`, !errors.length, errors.slice(0, 2)); await browser.close();
  }
  const { browser, page, errors } = await open({ w: 1366, h: 768 });
  const ink = await page.evaluate(() => { const cs = getComputedStyle(document.documentElement), probe = document.createElement('i'); document.body.append(probe); const rgb = (v) => { probe.style.color = v; return getComputedStyle(probe).color.match(/[\d.]+/g).map(Number); }; const lum = (c) => c.slice(0, 3).map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }).reduce((a, x, i) => a + x * [0.2126, 0.7152, 0.0722][i], 0);
    const f = lum(rgb(cs.getPropertyValue('--ink-faint'))), out = {}; for (const k of ['--panel', '--panel-2', '--panel-3', '--bg']) { const b = lum(rgb(cs.getPropertyValue(k))); out[k] = +((f + 0.05) / (b + 0.05)).toFixed(2); } const d = lum(rgb(cs.getPropertyValue('--ink-dim'))); out.dimmerThanDim = f < d; return out; });
  check('4A small text: 4.5:1 on the panel, still fainter than --ink-dim', ink['--panel'] >= 4.5 && ink['--panel-2'] >= 4.5 && ink.dimmerThanDim, ink);
  await page.evaluate(setUp);
  const feed = await page.evaluate(() => { const k = document.getElementById('killfeed'); k.innerHTML = '<div class="kf"><b>Viper</b> M4A1 <b>Brian</b></div>'; const p = document.getElementById('netPing'); p.classList.add('hidden'); const alone = window.__box('#killfeed'); window.__mpHud(); return { alone, feed: window.__box('#killfeed'), ping: window.__box('#netPing') }; });
  check('5B computer: the kill feed starts under the ping, and where it was without one', feed.ping.b <= feed.feed.t && feed.alone.t < feed.feed.t && feed.alone.t <= 16, feed);
  const team = await page.evaluate(() => { const F = window.__frontline, G = F.G, out = {}; for (const mode of ['tdm', 'ctf', 'dom', 'koth', 'snd']) { F.deploy({ mode, map: 'yard', skill: 1, count: 3 }); window.__step(10, 33); const T = [0, 1].map((t) => [...new Set(G.bots.filter((b) => b.team === t).map((b) => b.look.accent))]); const L = [0, 1].map((t) => [F.net.lookFor(t, 3, mode, null), F.net.lookFor(t, 5, mode, G.profile.skin)].map((l) => l.accent)); out[mode] = [T.flat().join(), L.flat().join()]; }
    out.same = F.net.lookFor(0, 1, 'ctf', null).accent === F.net.lookFor(0, 7, 'ctf', null).accent; out.ffa = F.net.lookFor(100, 1, 'ffa', null).accent !== F.net.lookFor(101, 2, 'ffa', null).accent; return out; });
  check('6B the team accent in all five team modes, bots and people, same as Team Deathmatch', ['ctf', 'dom', 'koth', 'snd'].every((m) => team[m].join() === team.tdm.join()) && new Set(team.tdm[1].split(',')).size === 2 && team.ffa, team);
  const air = await page.evaluate(() => { const F = window.__frontline, G = F.G, st = F.streakState; F.deploy({ mode: 'sandbox', map: 'yard', skill: 1, count: 0 }); window.__step(150, 33); const before = G.renderer.info.memory.geometries; st.ready.push('chopper'); window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF' })); window.__step(30, 33); const c = st.choppers[0]; return { up: !!c, blob: !!(c && c.m.blob), before }; });
  check('7B the chopper comes without the shadow nobody saw', air.up && !air.blob, air);
  check('no page errors', !errors.length, errors.slice(0, 2)); await browser.close();
  console.log(fail.length ? 'FAILED: ' + fail.join(' | ') : 'ALL OK looks'); process.exitCode = fail.length ? 1 : 0;
}
