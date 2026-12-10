// LK-2 (Duet find pass, 2026-12): the docs match the code. ARCHITECTURE.md said PeerJS's free TURN relay is always
// offered (it was shut down; the game's own /api/turn replaced it, src/net/transport.js) and called the zip from
// tests/ship.sh the master record (CLAUDE.md: don't use ship.sh; git + Vercel are the record); ONE_PAGER.md still said
// Netlify auto-deploys (Vercel since 2026-11-15). No browser: node tests/docsfresh.mjs
import fs from 'fs';
const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const fails = [], out = {};
const check = (n, ok, info) => { out[n] = ok ? 'ok' : 'FAIL ' + JSON.stringify(info); if (!ok) fails.push(n); };
const arch = read('docs/ARCHITECTURE.md'), one = read('docs/ONE_PAGER.md'), tr = read('src/net/transport.js') + (fs.existsSync(new URL('../src/net/ice.js', import.meta.url)) ? read('src/net/ice.js') : ''), vercel = read('vercel.json');

// relay: what the code does
check('code: the relay comes from /api/turn', /fetch\('\/api\/turn'/.test(tr), 'transport.js + ice.js');
check('code: no PeerJS relay host in the ICE list', !/turn\.peerjs\.com['"`]/.test(tr), 'transport.js + ice.js');
check('ARCHITECTURE: no "free TURN relay is always offered"', !/free TURN relay is always offered/i.test(arch), 'ARCHITECTURE.md');
check('ARCHITECTURE: names /api/turn', /\/api\/turn/.test(arch), 'ARCHITECTURE.md');
// master record: git + Vercel, not the ship.sh zip
check('ARCHITECTURE: the zip is not the master record', !/zip as the master record/i.test(arch) && !/\|\s*`sh tests\/ship\.sh/.test(arch), 'ARCHITECTURE.md');
check('ARCHITECTURE: says not to use ship.sh locally', /ship\.sh[^\n]*don't use it locally/.test(arch), 'ARCHITECTURE.md');
check('ARCHITECTURE: names the Vercel build (site.sh, vercel.json)', /scripts\/site\.sh/.test(arch) && /vercel\.json/.test(arch) && /"buildCommand": "sh scripts\/site\.sh"/.test(vercel), 'ARCHITECTURE.md');
// hosting: Vercel now; Netlify only as history
check('ONE_PAGER: no "with Netlify auto-deploys"', !/with Netlify auto-deploys/i.test(one), 'ONE_PAGER.md');
for (const f of ['README.md', 'docs/ONE_PAGER.md', 'docs/ARCHITECTURE.md', 'docs/overview.html']) {
  const bad = read(f).split('\n').filter((l) => /netlify/i.test(l) && !/vercel/i.test(l));
  check(`${f}: every Netlify mention also names Vercel (history only)`, !bad.length, bad.map((l) => l.slice(0, 120)));
}
console.log(JSON.stringify(out, null, 1)); console.log(fails.length ? 'FAILED: ' + fails.join(', ') : 'ALL OK docsfresh');
process.exitCode = fails.length ? 1 : 0;
