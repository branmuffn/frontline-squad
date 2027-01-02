// node run.mjs <chromium|firefox> <part> <of> [only,these]: runs its part of the list, one test at a time, whole output in out/
import { spawn } from 'child_process'; import fs from 'fs';
const [browser, part, of, only = ''] = process.argv.slice(2);
const ONE = 15 * 60e3;
const list = fs.readFileSync('.github/browser-run/list.txt', 'utf8').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
const want = only.split(',').filter(Boolean);
const mine = want.length ? list.filter((l) => want.includes(l.split(' ')[0])) : list;
const times = +(process.env.TIMES || 1);
const jobs = mine.flatMap((l) => Array(times).fill(l)).filter((_, i) => i % +of === +part - 1);
fs.mkdirSync('out', { recursive: true }); const rows = [];
for (const line of jobs) {
  const own = line.includes('BROWSER'), args = line.replace('BROWSER', browser).split(' '), name = args[0];
  const t0 = Date.now(); let text = '', late = false;
  const code = await new Promise((done) => {
    const c = spawn('node', [...(browser === 'firefox' && !own ? ['--import', process.cwd() + (fs.existsSync('tools/in-firefox.mjs') ? '/tools/in-firefox.mjs' : '/.github/browser-run/firefox.mjs')] : []), `tests/${name}.mjs`, ...args.slice(1)], { detached: true });
    const timer = setTimeout(() => { late = true; try { process.kill(-c.pid, 'SIGKILL'); } catch {} }, ONE);
    c.stdout.on('data', (d) => (text += d)); c.stderr.on('data', (d) => (text += d));
    c.on('close', (k) => { clearTimeout(timer); try { process.kill(-c.pid, 'SIGKILL'); } catch {} done(k ?? 1); });
  });
  const secs = Math.round((Date.now() - t0) / 1000), ok = code === 0 && !late;
  rows.push({ test: line, browser, ok, code, late, secs }); const file = args.join('_').replace(/[^\w.-]/g, '-');
  fs.writeFileSync(`out/${browser}-${file}.txt`, text);
  console.log(`@@ ${ok ? 'PASS' : late ? 'LATE' : 'FAIL'} ${browser} ${line.replace('BROWSER', browser)} ${secs}s`);
  if (!ok) console.log(text.split('\n').filter(Boolean).slice(-(+process.env.LINES || 12)).map((l) => '   | ' + l.slice(0, 1500)).join('\n'));
}
fs.writeFileSync(`out/rows-${browser}-${part}.json`, JSON.stringify(rows));
console.log(`@@ SUM ${browser} part ${part}: ${rows.filter((r) => r.ok).length} passed, ${rows.filter((r) => !r.ok).length} failed`);
