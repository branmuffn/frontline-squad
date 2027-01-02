// Search & Destroy bots plant and defuse at every bot skill (Brian, 2026-12-22: on an easy setting he never saw a bot plant
// the bomb). Whole matches in fast time with a slow defender by the sites who hits whoever is in sight every 1.5 s, and
// matches of bots only: node tests/sndplant.mjs [matches per skill, default 4]
import { open } from './harness.mjs';
const N = +process.argv[2] || 4, fail = [];
const check = (id, ok, info) => { console.log(`${ok ? 'ok   ' : 'FAIL '}${id} ${JSON.stringify(info)}`); if (!ok) fail.push(id); };
const { browser, page, errors } = await open({ w: 320, h: 240 });
// one match -> its rounds: { you: you defended, planted, wiped: one side all died before a plant, defused, timeout }
const play = (skill, map, camp) => page.evaluate(([skill, map, camp]) => {
  const F = window.__frontline, G = F.G, out = []; F.input.freeLook = true; G.profile.settings.killcam = false; G.profile.settings.touchGuide = 1;
  F.deploy({ mode: 'snd', map, skill, count: 4, limits: { snd: { score: 4 } } }); window.__step(95, 33);
  const P = G.player, H = G.match.hook; if (!camp) { P.alive = false; P.y = -50; G.units.splice(G.units.indexOf(P), 1); G.spectating = { i: 0, fp: false }; }
  const sites = () => { const c = []; H.radar(new Proxy({}, { get: (o, k) => (k === 'arc' ? (x, z) => c.push({ x, z }) : () => {}), set: () => true })); return c; };
  let c = null, ts = [0, 0];
  while (!G.match.ended && G.now < 1200) {
    const [r, att, over, , b] = H.netState();
    if (!c || c.r !== r) { c = { r, you: camp && P.team !== att, planted: false, t0: G.now }; ts = G.match.teamScores.slice(); if (c.you && P.alive) { const z = sites()[r % 2]; Object.assign(P, { x: z.x + 6, z: z.z, y: F.physics.supportHeight(z.x + 6, z.z, 0.2, 2) }); } }
    if (b) c.planted = true;
    if (over && !c.done) { c.done = true; const def = G.match.teamScores[1 - att] > ts[1 - att], left = G.units.some((u) => u.team === att && u.alive), right = G.units.some((u) => u.team !== att && u.alive); out.push({ you: c.you, planted: c.planted, wiped: !c.planted && !(left && right), defused: c.planted && def && left, timeout: !c.planted && left && right }); }
    if (c.you && P.alive) {
      const foe = G.units.find((u) => u.team === att && u.alive && Math.hypot(u.x - P.x, u.z - P.z) < 35 && F.physics.losClear(P.x, P.y + 1.6, P.z, u.x, u.y + 1.2, u.z));
      if (!foe) c.aim = 0; else if (!c.aim) c.aim = G.now; else if (G.now - c.aim > 1.5) { c.aim = G.now; F.damage(foe, 40, P, { weapon: 'm4' }); }
    }
    window.__step(4, 33);
  }
  return out;
}, [skill, map, camp]);
const maps = ['yard', 'harbour', 'outpost', 'radar'];
for (const [name, skill] of [['recruit', 1], ['easy', 3], ['normal', 5], ['elite', 9]]) {
  const you = [], bots = []; let a, b, okYou, okBots, n = 0;
  const more = async (to) => {
    for (; n < to; n++) { you.push(...(await play(skill, maps[n % 4], true)).filter((r) => r.you)); bots.push(...await play(skill, maps[n % 4], false)); }
    const sum = (l) => ({ rounds: l.length, planted: l.filter((r) => r.planted).length, wiped: l.filter((r) => r.wiped).length, defused: l.filter((r) => r.defused).length, timeouts: l.filter((r) => r.timeout).length }); a = sum(you); b = sum(bots);
    okYou = a.rounds > 3 && a.planted >= 0.75 * (a.rounds - a.wiped) && a.planted >= 0.25 * a.rounds; okBots = b.planted >= 0.7 * (b.rounds - b.wiped) && (skill > 5 || b.defused > 0) && b.timeouts <= 0.15 * b.rounds;
  };
  await more(N); if (!okYou || !okBots) await more(3 * N); // about ten rounds are few: by chance one in four runs said no, so a no is asked again over three times as many
  check(`${name}: with you defending, bots plant unless a side is wiped out first`, okYou, a);
  check(`${name}: bots only: planted, defused too, and hardly a round runs out`, okBots, b);
}
check('no page errors', !errors.length, errors.slice(0, 2));
console.log(fail.length ? 'FAILED: ' + fail.join(', ') : 'ALL OK sndplant'); process.exitCode = fail.length ? 1 : 0; await browser.close();
