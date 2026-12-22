// DR-F12: nothing in src/ imports a name it never uses. Plain node, no packages: node tests/deadcode.mjs
// Comments, strings, regexes and template text don't count as uses; ${...} in a template does. A name that only shows up
// as a property (x.play) isn't a use of the import either. When in doubt (an object key, a local with the same name) it
// counts as used, so this can miss one but never cries wolf.
import fs from 'fs';
const fails = [], check = (id, ok, info) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${id}${ok || info === undefined ? '' : ' ' + JSON.stringify(info)}`); if (!ok) fails.push(id); };

// the code with comments, strings, regexes and template text blanked out
function codeOnly(s) {
  let out = '', i = 0;
  const regexNext = () => { const p = out.trimEnd(); return !p || /[(,=:[!&|?{};+*%~^<>-]$/.test(p) || /(^|[^\w$.])(return|typeof|case|in|of|do|else|void|delete)$/.test(p); };
  const run = (inTemplate) => {
    for (let depth = 0; i < s.length;) {
      const c = s[i], d = s[i + 1];
      if (c === '/' && d === '/') { while (i < s.length && s[i] !== '\n') i++; }
      else if (c === '/' && d === '*') { const e = s.indexOf('*/', i + 2); i = e < 0 ? s.length : e + 2; out += ' '; }
      else if (c === '\'' || c === '"') { for (i++; i < s.length && s[i] !== c; i++) if (s[i] === '\\') i++; i++; out += '""'; }
      else if (c === '`') {
        for (i++; i < s.length && s[i] !== '`';) {
          if (s[i] === '\\') i += 2; else if (s[i] === '$' && s[i + 1] === '{') { i += 2; out += '('; run(true); out += ')'; } else i++;
        }
        i++; out += '""';
      } else if (c === '/' && regexNext()) {
        i++; for (let set = false; i < s.length && (set || s[i] !== '/') && s[i] !== '\n'; i++) if (s[i] === '\\') i++; else if (s[i] === '[') set = true; else if (s[i] === ']') set = false;
        for (i++; /[a-z]/.test(s[i] || ''); i++); out += '""';
      } else {
        if (inTemplate) { if (c === '{') depth++; else if (c === '}' && !depth--) { i++; return; } }
        out += c; i++;
      }
    }
  };
  run(false); return out;
}
// imported names (as this file calls them) that the rest of the file never uses
function unusedImports(src) {
  const names = [], rest = codeOnly(src).replace(/(^|[;\n])\s*import\s+([\w$*{][^"()]*?)\s*from\s*""/g, (_, pre, what) => {
    const all = /\{([^}]*)\}/.exec(what), head = what.replace(/\{[^}]*\}/, '');
    for (const part of head.split(',').concat(all ? all[1].split(',') : [])) { const n = part.trim().split(/\s+as\s+/).pop().trim(); if (n) names.push(n); }
    return pre;
  });
  return names.filter((n) => !new RegExp('(?:^|[^\\w$.]|\\.\\.\\.)' + n.replace(/\$/g, '\\$') + '(?![\\w$])').test(rest));
}

// the check itself: it finds the unused ones and only those
const sample = "import D, { a, b as c, play } from './x.js';\nimport * as NS from './y.js';\nimport './z.js';\n";
const T = (body) => unusedImports(sample + body).join();
check('finds names used only in a comment, a string, template text or as a property', T('// a\n/* c */ const s = "D NS", t = `play a`; s.play(); s?.a;') === 'D,a,c,play,NS', T('// a\n/* c */ const s = "D NS", t = `play a`; s.play(); s?.a;'));
check('sees uses in ${...}, spreads, exports, after a regex with quotes, and after a // inside a string', T("const r = /['\"`/]/g.test(D) && 'http://x'; f(`n ${a ? `${c}` : '}'}`, [...play]); export { NS };") === '', T("const r = /['\"`/]/g.test(D) && 'http://x'; f(`n ${a ? `${c}` : '}'}`, [...play]); export { NS };"));

const root = new URL('../src/', import.meta.url), files = fs.readdirSync(root, { recursive: true }).map((f) => String(f).replace(/\\/g, '/')).filter((f) => f.endsWith('.js')).sort();
const bad = []; let seen = 0;
for (const f of files) { const s = fs.readFileSync(new URL(f, root), 'utf8'); seen += (s.match(/^import /gm) || []).length; for (const n of unusedImports(s)) bad.push(`${f}: ${n}`); }
check('src/ was read', files.length > 40 && seen > 200, [files.length, seen]);
check('no import in src/ goes unused', !bad.length, bad);
console.log(fails.length ? 'FAILED: ' + fails.join(', ') : 'ALL OK deadcode'); process.exitCode = fails.length ? 1 : 0;
