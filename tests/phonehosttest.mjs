// Q14 (Brian, 2026-12-10): a hidden test link lets Brian try phone hosting on the live site before the K11 layout.
// Phone without the link: no Host button, note "Host from a computer; phones can join." (the 11-19 behaviour).
// Phone with ?phonehost=1: Host shows with the keep-this-tab-open note, and it stays on after reloads in that tab.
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
const go = async (page, q) => { await page.goto('http://game.local/' + q); await page.waitForFunction(() => window.__frontline, null, { timeout: 30000 }); await page.waitForTimeout(300); };
let errs = [];
for (const [dev, opts] of [['phone', { touch: true, w: 915, h: 412 }], ['computer', { w: 1280, h: 720 }]]) {
  const { browser, page, errors } = await open({ stub: true, ...opts });
  await page.route('http://game.local/?*', (r) => r.fulfill({ contentType: 'text/html', body: fs.readFileSync(HTML, 'utf8') }));
  const plain = await look(page);
  await go(page, '?phonehost=1'); const withLink = await look(page);
  await go(page, ''); const afterReload = await look(page); // same tab: still on
  if (dev === 'phone') {
    check('phone-plain', !plain.host && /Host from a computer/.test(plain.note || '') && plain.join, plain);
    check('phone-link', withLink.host && /keep this tab open/.test(withLink.note || '') && withLink.join, withLink);
    check('phone-same-tab', afterReload.host && /keep this tab open/.test(afterReload.note || ''), afterReload);
  } else {
    check('computer', [plain, withLink, afterReload].every((v) => v.host && v.note === null), [plain, withLink, afterReload]);
  }
  errs = errs.concat(errors); await browser.close();
}
{ // a new tab (fresh browser) without the link is back to normal
  const { browser, page, errors } = await open({ stub: true, touch: true, w: 915, h: 412 });
  const v = await look(page); check('phone-new-tab', !v.host, v); errs = errs.concat(errors); await browser.close();
}
check('noErrors', !errs.length, errs.slice(0, 3));
console.log(JSON.stringify(out));
console.log(fails.length ? 'FAIL phonehosttest: ' + fails.join(', ') : 'PASS phonehosttest');
process.exitCode = fails.length ? 1 : 0;
