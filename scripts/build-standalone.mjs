// Bundles the same source into one fully offline HTML file: three.js r128 and the Barlow Condensed font are inlined.
import { build } from 'esbuild';
import fs from 'node:fs';
import { buildLabel } from './build-label.mjs';

const res = await build({
  entryPoints: ['src/main.js'], bundle: true, format: 'iife', minify: true, write: false,
  alias: { three: './src/vendor/three-global.cjs' }, target: 'es2019', legalComments: 'none',
});
const js = res.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
// only spaces and comments go: 6 KB less to download, the rules stay as written
const css = (await build({ entryPoints: ['src/styles.css'], write: false, minifyWhitespace: true })).outputFiles[0].text;
const fonts = fs.readFileSync('src/fonts.css', 'utf8').replace(/url\('\.\/(vendor\/fonts\/[^']+\.woff2)'\)/g, (_, f) => `url(data:font/woff2;base64,${fs.readFileSync('src/' + f).toString('base64')})`);
const three = fs.readFileSync('node_modules/three/build/three.min.js', 'utf8').replace(/<\/script/gi, '<\\/script');
let html = fs.readFileSync('index.html', 'utf8');
html = html.replace('<link rel="stylesheet" href="/src/fonts.css">\n', '');
html = html.replace('<link rel="stylesheet" href="/src/styles.css">', () => `<style>\n${css}</style>`);
// plain <a href> links and link-preview <meta> tags load nothing, so they don't break offline play
if (/https?:\/\//.test(html.replace(/http:\/\/www\.w3\.org\/[^"']*/g, '').replace(/<a [^>]*href="https?:\/\/[^"]*"/g, '').replace(/<meta [^>]*content="https?:\/\/[^"]*">/g, ''))) console.warn('WARNING: external URL left in the standalone build');
// build label (menu + lobby): lets friends check they run the same version (scripts/build-label.mjs)
const BUILD = buildLabel();
// the font (a fifth of the download) comes after the page itself, so "Building the compound" shows after the first few KB
html = html.replace('<script type="module" src="/src/main.js"></script>', () =>
  `<style>\n${fonts}</style>\n<script>window.__BUILD=${JSON.stringify(BUILD)};</script>\n<script>\n${three}\n</script>\n<script>\n${js}\n</script>`);
fs.mkdirSync('dist-standalone', { recursive: true });
fs.writeFileSync('dist-standalone/frontline_solo_ops.html', html);
console.log(`dist-standalone/frontline_solo_ops.html  ${(html.length / 1024).toFixed(1)} KB`);
