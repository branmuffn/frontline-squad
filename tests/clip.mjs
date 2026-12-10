// MP-8 (Duet find pass, 2026-12): manual codes said "Invite copied" / "Reply copied" even when the clipboard refused the
// write (Firefox and Safari refuse a write that comes seconds after the tap). copyText resolves true only on a real copy,
// and the lobby says "Tap the code box and copy it" otherwise. Node, no browser: node tests/clip.mjs
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { copyText } from '../src/ui/clip.js';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const fails = [], out = {};
const check = (n, ok, info) => { out[n] = ok ? 'ok' : 'FAIL ' + JSON.stringify(info); if (!ok) fails.push(n); };
const nav = (fn) => ({ clipboard: { writeText: fn } });
const doc = (ret) => { const d = { added: 0, removed: 0, createElement: () => ({ value: '', select() {}, remove() { d.removed++; } }), body: { appendChild() { d.added++; } }, execCommand: () => { if (ret === 'throw') throw new Error('no'); return ret; } }; return d; };

check('copied: the clipboard took it', (await copyText('FL1.x', nav(() => Promise.resolve()))) === true);
check('not copied: the clipboard refused (Firefox / Safari, late write)', (await copyText('FL1.x', nav(() => Promise.reject(new DOMException('not allowed'))))) === false);
check('not copied: writeText throws', (await copyText('FL1.x', nav(() => { throw new Error('x'); }))) === false);
{ const d = doc(true); check('old browsers: execCommand worked', (await copyText('FL1.x', {}, d)) === true && d.removed === 1, d); }
{ const d = doc(false); check('old browsers: execCommand said no', (await copyText('FL1.x', {}, d)) === false && d.removed === 1, d); }
{ const d = doc('throw'); check('old browsers: execCommand threw (textarea still removed)', (await copyText('FL1.x', {}, d)) === false && d.removed === 1, d); }
{
  const src = fs.readFileSync(path.join(HERE, '../src/net/lobby.js'), 'utf8');
  const inv = src.slice(src.indexOf("$('mpInvite').addEventListener"), src.indexOf("$('mpInviteOut').addEventListener"));
  const rep = src.slice(src.indexOf('const reply = async (watch)'), src.indexOf("$('mpReply').addEventListener"));
  check('lobby: "Invite copied" only when the copy worked, else "Tap the code box"', /await copy\(c\) \? 'Invite copied\.[^']*' : 'Tap the code box and copy it\./.test(inv), inv);
  check('lobby: "Reply copied" only when the copy worked, else "Tap the code box"', /await copy\(c\) \? 'Reply copied\.[^']*' : 'Tap the code box and copy it\./.test(rep), rep);
  check('lobby: copy() reports the result', /return copyText\(text\)\.then\(\(ok\) =>/.test(src));
}
console.log(JSON.stringify(out, null, 1));
console.log(fails.length ? 'FAIL ' + fails.join(', ') : 'ALL OK clip');
process.exit(fails.length ? 1 : 0);
