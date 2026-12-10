// LK-1 (Duet find pass, 2026-12): the page has a tab icon, inlined as a data-URI SVG, so browsers stop asking for
// /favicon.ico (a 404 in the console on every visit) and the one-file build still loads nothing from the network.
// Checks index.html, then builds and checks dist-standalone/frontline_solo_ops.html. No browser: node tests/favicon.mjs
import fs from 'fs';
import { spawnSync } from 'child_process';
const root = new URL('..', import.meta.url), read = (f) => fs.readFileSync(new URL(f, root), 'utf8');
const fails = [], out = {};
const check = (n, ok, info) => { out[n] = ok ? 'ok' : 'FAIL ' + JSON.stringify(info); if (!ok) fails.push(n); };
const icon = (html) => { const m = html.match(/<link rel="icon"[^>]*href="([^"]*)"/); return m && m[1]; };
function checkIcon(where, html) {
  const href = icon(html);
  check(`${where}: has <link rel="icon">`, !!href, href);
  if (!href) return;
  check(`${where}: icon is an inline SVG (no file to fetch)`, href.startsWith('data:image/svg+xml,'), href.slice(0, 40));
  const svg = decodeURIComponent(href.slice('data:image/svg+xml,'.length));
  check(`${where}: icon decodes to one <svg> with a viewBox`, /^<svg [^>]*xmlns='http:\/\/www\.w3\.org\/2000\/svg'[^>]*viewBox=/.test(svg) && svg.endsWith('</svg>'), svg.slice(0, 80));
  check(`${where}: icon has no raw # or quote that would cut the data URI`, !/[#"]/.test(href), href);
  check(`${where}: icon loads nothing from the network`, !/https?:\/\/(?!www\.w3\.org\/2000\/svg)/.test(svg), svg);
  check(`${where}: only one icon link`, (html.match(/<link rel="icon"/g) || []).length === 1, (html.match(/<link rel="icon"/g) || []).length);
}
checkIcon('index.html', read('index.html'));
const b = spawnSync(process.execPath, ['scripts/build-standalone.mjs'], { cwd: new URL('..', import.meta.url), encoding: 'utf8' });
check('build: succeeds with no external URL warning', b.status === 0 && !/WARNING/.test(b.stdout + b.stderr), [b.status, b.stdout, b.stderr]);
checkIcon('dist-standalone', read('dist-standalone/frontline_solo_ops.html'));
console.log(JSON.stringify(out, null, 1)); console.log(fails.length ? 'FAILED: ' + fails.join(', ') : 'ALL OK favicon');
process.exitCode = fails.length ? 1 : 0;
