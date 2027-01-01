// Every test file is started by a command, or is named in README.md as a helper or a maker of pictures (found 2026-12-31: 95 of 132 were
// started by none, so a red one stayed unseen). No browser: node tests/listed.mjs
import fs from 'fs';
const here = new URL('.', import.meta.url), read = (f) => fs.readFileSync(new URL(f, here), 'utf8');
const commands = ['node.sh', 'quick.sh', 'review.sh', 'all.sh'].map((f) => read(f).replace(/^\s*#.*$/gm, '')).join('\n');
const spare = /^Started by no command: (.*)$/m.exec(read('README.md'))?.[1] ?? '';
const words = new Set(commands.replace(/tests\/|\.mjs/g, ' ').split(/[\s;"]+/)), named = new Set([...spare.matchAll(/`([\w-]+)\.mjs`/g)].map((m) => m[1]));
const files = fs.readdirSync(here).filter((f) => f.endsWith('.mjs')).map((f) => f.slice(0, -4));
const lost = files.filter((f) => !words.has(f) && !named.has(f)), twice = files.filter((f) => words.has(f) && named.has(f)), gone = [...named].filter((f) => !files.includes(f));
const ok = !lost.length && !twice.length && !gone.length;
console.log(ok ? `PASS listed: ${files.length} files` : `FAIL listed: ${JSON.stringify({ lost, twice, gone })}`);
process.exit(ok ? 0 : 1);
