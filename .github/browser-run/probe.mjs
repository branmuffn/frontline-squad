// does Firefox draw 3D here, and with which switches?
import { createRequire } from 'module'; import { spawn } from 'child_process'; import { execSync } from 'child_process';
const pw = createRequire(process.cwd() + '/package.json')('playwright');
console.log(execSync('which Xvfb; ls /usr/lib/x86_64-linux-gnu/dri | head -5; ls /usr/lib/x86_64-linux-gnu/libEGL*; true').toString());
const x = spawn('Xvfb', [':77', '-screen', '0', '1920x1080x24'], { stdio: 'ignore' }); await new Promise((r) => setTimeout(r, 1500));
const base = { 'webgl.force-enabled': true };
for (const [n, headless, prefs, env] of [
  ['headless', true, base, {}], ['headless, software', true, base, { LIBGL_ALWAYS_SOFTWARE: '1', MOZ_WEBRENDER: '0' }],
  ['headless, in the page process', true, { ...base, 'webgl.out-of-process': false }, { LIBGL_ALWAYS_SOFTWARE: '1' }],
  ['screen', false, base, {}], ['screen, software', false, base, { LIBGL_ALWAYS_SOFTWARE: '1' }],
  ['screen, glx', false, { ...base, 'gfx.x11-egl.force-disabled': true }, { LIBGL_ALWAYS_SOFTWARE: '1' }],
]) {
  try {
    const b = await pw.firefox.launch({ headless, firefoxUserPrefs: prefs, env: { ...process.env, DISPLAY: ':77', ...env } }), p = await b.newPage(); const log = [];
    p.on('console', (m) => log.push(m.text().slice(0, 300)));
    await p.goto('http://127.0.0.1:1/').catch(() => {}); await p.setContent('<canvas></canvas>');
    const r = await p.evaluate(() => { const why = [], c = document.querySelector('canvas'); c.addEventListener('webglcontextcreationerror', (e) => why.push(e.statusMessage)); const g = c.getContext('webgl2') || c.getContext('webgl'); const i = g && g.getExtension('WEBGL_debug_renderer_info'); return { ok: !!g, by: g && (i ? g.getParameter(i.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER)), why }; });
    console.log('@@', n, JSON.stringify(r), log.slice(0, 3).join(' / ')); await b.close();
  } catch (e) { console.log('@@', n, 'ERR', String(e).slice(0, 400)); }
}
x.kill();
