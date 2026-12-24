// Brian's look choices of 2026-12-24 (C1 to C5), measured: node tests/looks2.mjs
// C1 scoreboard on phones: every row of both sides on screen in every mode, up to 10 against 10 and 16 in Free for All, the
//    buttons step aside but keep the touch. On computers the board is in two halves only when it would be too tall.
// C2 all 8 map tiles on screen at once (menu and phone room). C3 the signs for A, B, C, the hill and the bomb sites.
// C4 contrast of the numbers and messages in front of a white sky. C5 all 8 killstreaks without scrolling.
import { open } from './harness.mjs';
const fail = [], check = (id, ok, info) => { console.log(`${ok ? 'ok   ' : 'FAIL '}${id} ${JSON.stringify(info)}`); if (!ok) fail.push(id); };
const BOARDS = [['dom', 5, 5], ['dom', 10, 10], ['tdm', 10, 10, true], ['snd', 6, 6], ['ffa', 6], ['ffa', 16], ['ffa', 16, 0, true], ['infection', 11, 1], ['survival', 1], ['zombies', 12, 0, true]];
// Fills the match with made-up people (only for one drawing of the board), opens it and measures it.
const board = ([mode, a, b = 0, net = false]) => {
  const F = window.__frontline, G = F.G, key = (t) => window.dispatchEvent(new KeyboardEvent(t, { code: 'Tab', key: 'Tab', bubbles: true }));
  G.state = 'menu'; F.deploy({ mode, map: 'yard', skill: 1, count: mode === 'survival' || mode === 'zombies' ? 0 : 5 }); window.__step(20, 33);
  const P = G.player, keep = [...G.units], mp = G.mp, teams = !!G.match.teams, list = [P]; P.team = teams ? 0 : P.team;
  const one = (team, i) => ({ ...P, isPlayer: false, remote: net, human: net, ping: 188, name: net ? 'WWMaximilian_W' + i : 'VIPER' + i, team, kills: 30 - i, deaths: i, assists: 12, streak: 11, alive: i % 3 > 0, mesh: null });
  for (let i = 1; i < a; i++) list.push(one(teams ? 0 : 100 + i, i)); for (let i = 0; i < b; i++) list.push(one(1, i));
  G.units.length = 0; G.units.push(...list); if (net) G.mp = { live: true };
  key('keydown');
  const e = document.getElementById('board'), r = e.getBoundingClientRect(), rows = [...e.querySelectorAll('tr')].map((t) => t.getBoundingClientRect()), nums = [...e.querySelectorAll('td:not(:first-child), th')];
  const seen = (s) => { const x = document.querySelector(s); return !!x && getComputedStyle(x).visibility === 'visible' && getComputedStyle(x).opacity !== '0'; };
  const o = { people: e.querySelectorAll('td:first-child').length, two: e.classList.contains('two'), out: rows.filter((t) => t.bottom > Math.min(r.bottom, innerHeight) + 1).length, bottom: Math.round(r.bottom), over: e.scrollHeight - e.clientHeight, wide: e.scrollWidth - e.clientWidth, cut: nums.filter((t) => t.scrollWidth > t.clientWidth + 1).length, buttons: seen('.t-fire') || seen('.t-stick') || seen('.t-pause'), hud: seen('.score') || seen('.hud-health') || seen('#radar') };
  key('keyup'); o.after = document.body.classList.contains('board-open'); G.units.length = 0; G.units.push(...keep); G.mp = mp;
  return o;
};
const tiles = (sel) => { const b = [...document.querySelectorAll(sel)], r = b.map((e) => e.getBoundingClientRect()); return { n: b.length, rows: new Set(r.map((x) => Math.round(x.top))).size, seen: r.filter((x) => x.left >= 0 && x.right <= innerWidth && x.top >= 0 && x.bottom <= innerHeight).length, h: Math.round(Math.min(...r.map((x) => x.height))), cut: b.filter((e) => { const s = e.querySelector('span'); return s.scrollWidth > s.clientWidth + 1 || s.getBoundingClientRect().height > e.getBoundingClientRect().height + 1; }).map((e) => e.textContent) }; };

for (const [w, h] of [[915, 412], [915, 330], [800, 360], [667, 320]]) {
  const { browser, page, errors } = await open({ w, h, touch: true }), id = `${w}x${h}`;
  const menu = await page.evaluate(`(() => { const F = window.__frontline; F.G.profile.lobby.mode = 'ffa'; F.ui.showScreen('menu'); window.__step(3); return (${tiles})('#mapSel button'); })()`);
  check(`C2 ${id}: the menu shows all 8 maps in two rows`, menu.n === 8 && menu.rows === 2 && menu.seen === 8 && menu.h >= 44 && !menu.cut.length, menu);
  const room = await page.evaluate(`(() => { const F = window.__frontline; window.__NET_OPTS = { nobroker: true }; F.openMp(); document.getElementById('mpHost').click(); const o = (${tiles})('#mpMapTiles button'); F.ui.showScreen('menu'); return o; })()`);
  check(`C2 ${id}: the phone room shows its 7 maps in two rows`, room.n === 7 && room.rows === 2 && room.h >= 44 && !room.cut.length, room);
  for (const b of BOARDS) {
    const o = await page.evaluate(board, b), n = b[1] + (b[2] || 0);
    check(`C1 ${id} ${b.join(' ')}: everyone on screen, nothing on top`, (b[0] === 'survival' || o.people === n) && !o.out && o.over <= 1 && o.wide <= 1 && !o.cut && o.bottom <= h && !o.buttons && !o.hud && !o.after, o);
  }
  // the finger that holds the score keeps its touch: the board closes when it lifts, and the buttons are back
  if (w === 915) {
    await page.evaluate(() => { const F = window.__frontline; F.G.state = 'menu'; F.deploy({ mode: 'dom', map: 'yard', skill: 1, count: 5 }); window.__step(260); });
    const cdp = await page.context().newCDPSession(page), touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
    const look = () => page.evaluate(() => { window.__step(3); return [!document.getElementById('board').classList.contains('hidden'), getComputedStyle(document.querySelector('.t-fire')).opacity]; });
    await touch('touchStart', [{ x: w / 2, y: 20, id: 1 }]); await page.waitForTimeout(60); const on = await look(); await page.waitForTimeout(60); const still = await look();
    await touch('touchEnd', []); await page.waitForTimeout(60); const off = await look();
    check(`C1 ${id}: hold the score to see the board, let go to close it`, on.join() === 'true,0' && still.join() === 'true,0' && off.join() === 'false,1', { on, still, off });
  }
  check(`${id}: no page errors`, !errors.length, errors.slice(0, 2)); await browser.close();
}
for (const [w, h] of [[1024, 640], [1280, 720], [1440, 900], [1920, 1080]]) {
  const { browser, page, errors } = await open({ w, h }), id = `${w}x${h}`;
  const menu = await page.evaluate(`(() => { const F = window.__frontline; F.ui.showScreen('menu'); window.__step(3); return (${tiles})('#mapSel button'); })()`);
  check(`C2 ${id}: the menu shows all 8 maps in two rows`, menu.n === 8 && menu.rows === 2 && menu.seen === 8 && !menu.cut.length, menu);
  const st = await page.evaluate(() => { document.getElementById('openStreaks').click(); window.__step(2); const e = document.getElementById('streakCards'), c = [...e.querySelectorAll('.streak-card')].map((x) => x.getBoundingClientRect()); const o = { n: c.length, rows: new Set(c.map((x) => Math.round(x.top))).size, over: e.scrollHeight - e.clientHeight, cut: [...e.querySelectorAll('h3')].filter((x) => x.scrollWidth > x.clientWidth + 1).length }; document.getElementById('streaksDone').click(); return o; });
  check(`C5 ${id}: all 8 killstreaks on one screen, three beside each other`, st.n === 8 && st.rows === 3 && st.over <= 1 && !st.cut, st);
  for (const b of BOARDS) {
    const o = await page.evaluate(board, b), n = b[1] + (b[2] || 0);
    check(`C1 ${id} ${b.join(' ')}: everyone on screen (computers can't scroll it either)`, (b[0] === 'survival' || o.people === n) && !o.out && o.over <= 1 && !o.cut, o);
    if (h >= 720 && b[0] === 'dom' && b[1] === 5) check(`C1 ${id}: a short board stays one column on computers`, !o.two, o.two);
  }
  check(`${id}: no page errors`, !errors.length, errors.slice(0, 2)); await browser.close();
}
{ // C3 and C4
  const { browser, page, errors } = await open({ w: 1280, h: 720 });
  const signs = await page.evaluate(() => {
    const F = window.__frontline, G = F.G, o = {}, score = document.getElementById('score');
    const read = () => { window.__step(40); return [...document.querySelectorAll('#scSub .zs')].map((e) => e.className.replace('zs ', '')).join(); };
    const side = () => [...score.querySelectorAll('.sc-side b')].map((e) => getComputedStyle(e).color);
    const go = (mode) => { G.state = 'menu'; F.deploy({ mode, map: 'yard', skill: 1, count: 3 }); window.__step(260); for (const u of G.units) { u.x = 900 + u.id; u.z = 900; } return G.match.hook; };
    let H = go('dom'); H.netApply([[0, 100], [-1, 0], [1, -100]]); o.dom = read(); o.names = [...document.querySelectorAll('#scSub .zs')].map((e) => e.getAttribute('aria-label')); o.text = document.getElementById('scSub').textContent;
    const shape = (s) => getComputedStyle(document.querySelector('#scSub ' + s), '::before').transform; o.shape = shape('.ours') !== shape('.theirs');
    const mine = side(); G.player.team = 1; o.dom1 = read(); o.flip = side().join() === [...mine].reverse().join(); G.player.team = 0;
    H = go('koth'); o.koth0 = read(); const p = H.netState(); for (const t of [0, 1]) { G.player.team = t; H.netApply([p[0], 1, 41]); window.__frontline.G.match.hook.update = () => {}; o['koth' + (t + 1)] = read(); } G.player.team = 0; delete H.update;
    // the armbands say the same as the signs, also when you play in team 1 (a host change can put the host there)
    for (const mode of ['dom', 'koth', 'snd', 'ctf', 'tdm']) o['band_' + mode] = [0, 1].map((hostTeam) => { G.state = 'menu'; F.deploy({ mode, map: 'yard', skill: 1, count: 3, hostTeam }); window.__step(10); return [0, 1].map((t) => [...new Set(G.bots.filter((b) => b.team === t).map((b) => b.soldier.opts.accent.toString(16)))].join()).join('/'); });
    // the score box too, and the flags: with the host in team 1 its own number (the right one) is blue
    const blueAt = () => side().map((c) => { const [r, , b] = c.match(/\d+/g).map(Number); return b > r ? 'blue' : 'red'; }).join('/');
    for (const mode of ['tdm', 'ctf']) o['score_' + mode] = [0, 1].map((hostTeam) => { G.state = 'menu'; F.deploy({ mode, map: 'yard', skill: 1, count: 3, hostTeam }); window.__step(10); return blueAt(); }).join();
    const rings = (hostTeam) => { G.state = 'menu'; F.deploy({ mode: 'ctf', map: 'yard', skill: 1, count: 3, hostTeam }); window.__step(10); return G.scene.children.filter((c) => c.geometry && c.geometry.type === 'RingGeometry' && c.geometry.parameters.innerRadius === 0.9).map((c) => c.material.color.getHexString()).join('/'); };
    o.flags = [0, 1].map(rings).join();
    return o;
  });
  check('C3 Domination: yours, nobody’s, theirs; the enemy sign has its own shape', signs.dom === 'ours,open,theirs' && signs.shape && signs.names.join() === 'A: yours,B: nobody’s,C: theirs' && /First to 150/.test(signs.text), signs);
  check('C3 in team 1 blue is still yours, in the signs and the score', signs.dom1 === 'theirs,open,ours' && signs.flip, signs);
  check('C3 King of the Hill: one sign for the hill', signs.koth0 === 'open' && signs.koth1 === 'theirs' && signs.koth2 === 'ours', signs);
  const [blue, red] = signs.band_tdm[0].split('/');
  check('C3 armbands: blue yours, red theirs in every mode with two sides, also in team 1', blue && red && blue !== red && ['dom', 'koth', 'snd', 'ctf', 'tdm'].every((m) => signs['band_' + m].join() === `${blue}/${red},${red}/${blue}`), signs);
  check('C3 the score and the flags too: in team 1 your own number and flag are blue', ['tdm', 'ctf'].every((m) => signs['score_' + m] === 'blue/red,red/blue') && signs.flags === `${blue}/${red},${red}/${blue}`, signs);
  await browser.close();
  const two = await open({ w: 1280, h: 720 });
  const snd = await two.page.evaluate(() => {
    const F = window.__frontline, G = F.G, o = {}, read = () => { window.__step(30); return [...document.querySelectorAll('#scSub .zs')].map((e) => e.className.replace('zs ', '')).join(); };
    F.deploy({ mode: 'snd', map: 'yard', skill: 1, count: 3 }); window.__step(260); const H = G.match.hook, bots = [...G.bots]; for (const b of bots) { b.x = 900; b.z = 900; b.y = 0; }
    o.attack = read(); const s = H.netState(), at = [...G.scene.children].length; H.netApply([s[0], 1, 0, 90, 0]); o.defend = read(); H.netApply([s[0], 0, 0, 90, [G.player.x, 0, G.player.z, 30]]); o.bomb = read(); o.at = at > 0; return o;
  });
  check('C3 Search & Destroy: the sites are theirs when you attack, yours when you defend, the one with the bomb is gold', snd.attack === 'theirs,theirs' && snd.defend === 'ours,ours' && /^(bomb,theirs|theirs,bomb)$/.test(snd.bomb), snd);
  const ink = await two.page.evaluate(() => {
    const $ = (i) => document.getElementById(i), rgb = (v) => v.match(/[\d.]+/g).map(Number), lum = (c) => c.slice(0, 3).map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }).reduce((a, x, i) => a + x * [0.2126, 0.7152, 0.0722][i], 0), out = {};
    $('notice').textContent = $('prompt').textContent = $('streakCount').textContent = $('streakReady').textContent = $('netPing').textContent = 'x'; $('netPing').classList.remove('hidden'); $('fps').classList.remove('hidden'); $('protect').style.display = 'block'; $('wMag').style.color = 'var(--red-hud)';
    for (const s of ['#hpNum', '.hp-row span', '#protect', '#wName', '#wCls', '#wMag', '#wRes', '#mapLabel', '#notice', '#prompt', '#streakCount', '#streakReady', '#netPing', '#fps', '#bannerTitle', '#bannerSub']) {
      const e = document.querySelector(s); let b = null; for (let a = e; a && !b; a = a.parentElement) { const c = getComputedStyle(a), m = rgb(c.backgroundColor); if (m.length === 4 && m[3] > 0) b = m; else if (c.backgroundImage.includes('rgba(14, 19, 21')) b = [14, 19, 21, +c.backgroundImage.match(/rgba\(14, 19, 21, ([\d.]+)\)/)[1]]; if (a.id === 'hud') break; }
      const back = b ? b.slice(0, 3).map((x) => x * b[3] + 255 * (1 - b[3])) : [255, 255, 255], t = lum(rgb(getComputedStyle(e).color)), k = lum(back); out[s] = +((Math.max(t, k) + 0.05) / (Math.min(t, k) + 0.05)).toFixed(1);
    } return out; });
  const big = ['#hpNum', '#wMag', '#wName', '#bannerTitle', '#streakReady', '#protect']; // large or bold: 3:1 is enough
  check('C4 every number and message reads in front of a white sky', Object.entries(ink).every(([s, v]) => v >= (big.includes(s) ? 3 : 4.5)), ink);
  check('no page errors', !errors.length && !two.errors.length, [...errors, ...two.errors].slice(0, 2)); await two.browser.close();
}
console.log(fail.length ? 'FAILED: ' + fail.join(' | ') : 'ALL OK looks2'); process.exitCode = fail.length ? 1 : 0;
