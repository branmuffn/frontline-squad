// The room lobby on small laptops (Brian picked layout A, 2026-12-22): in every mode the host's settings fit without
// scrolling, no choice is cut off, and Start match stays on screen. Someone who joined sees the same settings.
import { open } from './harness.mjs';
const SIZES = (process.env.SIZES || '1024x768 1280x720 1366x768 1440x900 1920x1080').split(' ').map((s) => s.split('x').map(Number));
const fails = [];
for (const [w, h] of SIZES) {
  const { browser, page, errors } = await open({ w, h, touch: false });
  const r = await page.evaluate(() => {
    const $ = (i) => document.getElementById(i), out = {}, F = window.__frontline;
    window.__NET_OPTS = { nobroker: true }; F.ui.showScreen('menu'); F.openMp(); $('mpHost').click();
    const panel = document.querySelector('#mp .panel'), body = document.querySelector('#mp .pbody');
    const set = (id, v) => { const e = $(id); e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); };
    const pen = document.createElement('canvas').getContext('2d');
    const cut = () => [...document.querySelectorAll('#mp .mp-settings select')].filter((e) => { if (!e.offsetWidth) return false;
      const s = getComputedStyle(e); pen.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
      return pen.measureText(e.selectedOptions[0]?.text || '').width > e.clientWidth - parseFloat(s.paddingLeft) - 18; }).map((e) => `${e.id}: ${e.selectedOptions[0].text}`);
    out.modes = {};
    for (const m of [...$('mpMode').options].map((o) => o.value)) { set('mpMode', m);
      const b = $('mpStart').getBoundingClientRect();
      out.modes[m] = { over: body.scrollHeight - body.clientHeight, side: body.scrollWidth - body.clientWidth, cut: cut(), start: b.width > 0 && b.bottom <= innerHeight && b.right <= innerWidth }; }
    set('mpMode', 'tdm'); const was = panel.dataset.state; panel.dataset.state = 'client';
    out.guest = { over: body.scrollHeight - body.clientHeight, cols: getComputedStyle(document.querySelector('#mp .mp-settings')).gridTemplateColumns.split(' ').length };
    panel.dataset.state = was; return out;
  });
  for (const [m, v] of Object.entries(r.modes)) if (v.over > 1 || v.side > 1 || v.cut.length || !v.start) fails.push(`${w}x${h} ${m} ${JSON.stringify(v)}`);
  if (r.guest.over > 1) fails.push(`${w}x${h} joined ${JSON.stringify(r.guest)}`);
  if (errors.length) fails.push(`${w}x${h} errors ${errors[0]}`);
  console.log(`${w}x${h}: ${Object.keys(r.modes).length} modes, ${r.guest.cols} columns`);
  if (process.env.SHOT) { await page.evaluate(() => { document.getElementById('mpRoomCode').textContent = 'K7Q2M'; }); await page.waitForTimeout(250); await page.screenshot({ path: `${process.env.SHOT}/lobby_${w}x${h}.png` }); }
  await browser.close();
}
console.log(fails.length ? 'FAIL lobbyfit\n' + fails.join('\n') : 'ALL OK lobbyfit');
process.exit(fails.length ? 1 : 0);
