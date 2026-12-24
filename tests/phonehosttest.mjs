// Phone hosting is on for every phone (Brian 2026-12-16, after his real Pixel host test), on the two-card layout.
// Phone, with or without the old ?phonehost=1 link: Host shows with the keep-this-tab-open note, Join and Watch too.
// Computer: Host always shows, no note, link or not.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { open } from './harness.mjs';
const HTML = path.join(path.dirname(fileURLToPath(import.meta.url)), '../dist-standalone/frontline_solo_ops.html');
const out = {}, fails = [];
const check = (n, ok, info) => { out[n] = ok ? 'ok' : 'FAIL ' + JSON.stringify(info); if (!ok) fails.push(n); };
const look = (page) => page.evaluate(() => {
  document.getElementById('openMp').click();
  const vis = (id) => { const e = document.getElementById(id); return !e.classList.contains('hidden') && e.offsetParent !== null; };
  return { host: vis('mpHost'), note: vis('mpPhoneHostNote') ? document.getElementById('mpPhoneHostNote').textContent : null, join: vis('mpJoin') };
});
const go = async (page, q) => { await page.goto('http://game.local/' + q); await page.waitForFunction(() => window.__frontline && window.__frontline.ready, null, { timeout: 30000, polling: 50 }); await page.waitForTimeout(300); };
let errs = [];
for (const [dev, opts] of [['phone', { touch: true, w: 915, h: 412 }], ['computer', { w: 1280, h: 720 }]]) {
  const { browser, page, errors } = await open({ stub: true, ...opts });
  await page.route('http://game.local/?*', (r) => r.fulfill({ contentType: 'text/html', body: fs.readFileSync(HTML, 'utf8') }));
  const plain = await look(page);
  await go(page, '?phonehost=1'); const withLink = await look(page);
  await go(page, ''); const afterReload = await look(page); // same tab: still on
  if (dev === 'phone') {
    check('phone-plain', plain.host && /keep this tab open/.test(plain.note || '') && plain.join, plain);
    check('phone-link', withLink.host && /keep this tab open/.test(withLink.note || '') && withLink.join, withLink);
    check('phone-same-tab', afterReload.host && /keep this tab open/.test(afterReload.note || ''), afterReload);
  } else {
    check('computer', [plain, withLink, afterReload].every((v) => v.host && v.note === null), [plain, withLink, afterReload]);
  }
  errs = errs.concat(errors); await browser.close();
}
{ // a new tab (fresh browser) without the link: still hosts
  const { browser, page, errors } = await open({ stub: true, touch: true, w: 915, h: 412 });
  const v = await look(page); check('phone-new-tab', v.host && v.join, v); errs = errs.concat(errors); await browser.close();
}
// K11-C fit (Brian 2026-12-16): at the Pixel's size with the address bar (915 x 356) and a small phone (640 x 360),
// Host, its note, the code box, Join, Watch, copy-paste and Back are all on screen, nothing overlaps, no scrolling.
for (const [w, h] of [[915, 356], [640, 360], [915, 412]]) {
  const { browser, page, errors } = await open({ stub: true, touch: true, w, h });
  const f = await page.evaluate(() => {
    document.getElementById('openMp').click();
    const ids = ['mpHost', 'mpPhoneHostNote', 'mpCode', 'mpJoin', 'mpWatch', 'mpBack', 'mpBuild'];
    const rs = ids.map((id) => [id, document.getElementById(id).getBoundingClientRect()]);
    rs.push(['manual', document.querySelector('#mp .mp-manual summary').getBoundingClientRect()]);
    const off = rs.filter(([, r]) => !r.height || r.top < 0 || r.bottom > innerHeight || r.right > innerWidth).map(([id]) => id);
    const hit = []; for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) { const a = rs[i][1], b = rs[j][1]; if (a.right > b.left + 1 && b.right > a.left + 1 && a.bottom > b.top + 1 && b.bottom > a.top + 1) hit.push(rs[i][0] + '/' + rs[j][0]); }
    const b = document.querySelector('#mp .pbody'); return { off, hit, scroll: b.scrollHeight - b.clientHeight, cards: document.querySelectorAll('#mp .mp-card').length };
  });
  check(`fit-${w}x${h}`, !f.off.length && !f.hit.length && f.scroll <= 2 && f.cards === 2, f);
  errs = errs.concat(errors); await browser.close();
}
check('noErrors', !errs.length, errs.slice(0, 3));
console.log(JSON.stringify(out));
console.log(fails.length ? 'FAIL phonehosttest: ' + fails.join(', ') : 'PASS phonehosttest');
process.exitCode = fails.length ? 1 : 0;
