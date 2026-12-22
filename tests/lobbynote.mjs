// Phones: the lobby's rule line (choices 11A, 19A) takes no height on the Rules tab, is not cut off and covers nothing: node tests/lobbynote.mjs
import { open } from './harness.mjs';
const fail = [];
for (const [w, h] of [[915, 412], [740, 360], [667, 320]]) {
  const { browser, page, errors } = await open({ w, h, touch: true });
  for (const mode of ['tdm', 'ffa', 'snd', 'survival']) {
    const r = await page.evaluate((mode) => { window.__NET_OPTS = { nobroker: true }; const $ = (i) => document.getElementById(i); window.__frontline.ui.showScreen('menu'); window.__frontline.openMp(); $('mpHost').click();
      const set = (id, v) => { $(id).value = v; $(id).dispatchEvent(new Event('change', { bubbles: true })); }; set('mpMode', mode); if (mode === 'tdm' || mode === 'ffa') { set('mpScore', '0'); set('mpTime', '0'); }
      document.querySelector('.mpp-tabs [data-tab=rules]').click(); const n = $('mpRuleNote'), b = n.getBoundingClientRect(), box = $('mppRules'), a = box.offsetHeight, words = document.createRange(); words.selectNodeContents(document.querySelector('.mp-botrules .flabel')); const l = words.getBoundingClientRect(), c = $('mpBotRules').getBoundingClientRect(), hidden = n.classList.contains('hidden') || !b.height;
      n.classList.add('hidden'); const without = box.offsetHeight; n.classList.remove('hidden'); return { shown: !hidden, adds: a - without, apart: b.left >= l.right + 4 && b.bottom <= c.top + 2, inside: b.right <= innerWidth, gap: Math.round(b.left - l.right), below: Math.round(c.top - b.bottom) }; }, mode);
    const ok = r.shown && r.adds === 0 && r.apart && r.inside; console.log(`${ok ? 'ok   ' : 'FAIL '}${w}x${h} ${mode} ${JSON.stringify(r)}`); if (!ok) fail.push(`${w} ${mode}`);
    if (process.argv[2] && mode === 'tdm') await page.screenshot({ path: `${process.argv[2]}/note_${w}.png` });
  }
  if (errors.length) fail.push('errors ' + errors[0]); await browser.close();
}
console.log(fail.length ? 'FAILED: ' + fail.join(', ') : 'ALL OK lobbynote'); process.exitCode = fail.length ? 1 : 0;
