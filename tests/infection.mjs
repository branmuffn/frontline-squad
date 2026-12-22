// Infection by bot skill (Brian, 2026-12-22: "far too hard", all infected within a minute on the easiest setting). Plays
// whole matches in fast time with a player who only walks about: node tests/infection.mjs [matches per skill, default 6]
// Drawn at random like a real match, so the limits are wide; the usual numbers are in brackets below.
import { open } from './harness.mjs';
const N = +process.argv[2] || 6, fail = [];
const check = (id, ok, info) => { console.log(`${ok ? 'ok   ' : 'FAIL '}${id} ${JSON.stringify(info)}`); if (!ok) fail.push(id); };
const { browser, page, errors } = await open({ w: 320, h: 240 });
const play = (skill, count, map) => page.evaluate(([skill, count, map]) => {
  const F = window.__frontline, G = F.G; F.input.freeLook = true; G.profile.settings.killcam = false; G.profile.settings.touchGuide = 1;
  do F.deploy({ mode: 'infection', map, skill, count }); while (G.player.team === 1); // you start as a survivor
  window.__step(100, 33); const P = G.player, t0 = G.now, was = new Map(G.units.map((u) => [u, [u.team, u.deaths]])); let turn = 0, first = 0, deaths = 0;
  while (!G.match.ended && G.now - t0 < 320) {
    if (G.now > turn) { turn = G.now + 2.5; P.yaw = Math.random() * 6.28; } F.input.keys.KeyW = true; window.__step(8, 33);
    for (const u of G.units) { const w = was.get(u); if (u.team === 1 && !w[0] && !first) first = Math.round(G.now - t0); if (w[0] === 1) deaths += u.deaths - w[1]; w[0] = u.team; w[1] = u.deaths; }
  }
  F.input.keys.KeyW = false; return { first: first || 300, deaths, won: G.units.some((u) => u.team === 0) };
}, [skill, count, map]);
const maps = ['yard', 'harbour', 'outpost', 'radar'], out = {};
for (const [name, skill, count] of [['recruit', 1, 7], ['recruit, 5 bots', 1, 5], ['easy', 3, 7], ['normal', 5, 7], ['hard', 7, 7], ['elite', 9, 7]]) {
  const r = []; for (let i = 0; i < N; i++) r.push(await play(skill, count, maps[i % 4]));
  out[name] = { won: r.filter((x) => x.won).length / N, first: r.map((x) => x.first).sort((a, b) => a - b)[N >> 1], infectedDeaths: +(r.reduce((a, x) => a + x.deaths, 0) / N).toFixed(1) };
}
for (const k of ['recruit', 'recruit, 5 bots']) check(`${k}: survivors usually hold to the timer, the infected die often [95%, 100 s, 25]`, out[k].won >= 0.6 && out[k].first >= 30 && out[k].infectedDeaths >= 10, out[k]);
check('easy: survivors win more often than not [75%]', out.easy.won >= 0.35 && out.easy.infectedDeaths >= 10, out.easy);
check('normal: survivors can win [50-60%]', out.normal.won > 0 && out.normal.infectedDeaths >= 10, out.normal);
check('hard: hard but possible [25-30%]', out.hard.won <= 0.7 && out.hard.infectedDeaths >= 15, out.hard);
check('elite: a win is rare [10%]', out.elite.won <= 0.5 && out.elite.infectedDeaths >= 15, out.elite);
check('no page errors', !errors.length, errors.slice(0, 2));
console.log(fail.length ? 'FAILED: ' + fail.join(', ') : 'ALL OK infection'); process.exitCode = fail.length ? 1 : 0; await browser.close();
