// PH-8 (option C, Brian 2026-12-10): the "keep my data" storage request never pops a question at the first tap.
// Firefox (which asks while the permission is open) waits for Export profile; Chromium/Safari (silent) ask at the
// first tap; a 'denied' answer is never asked again; an already-kept profile is left alone.
// Part 1 is the rule itself (no browser); part 2 drives the real build with a fake navigator.storage/permissions.
import { persistPlan, isGecko } from '../src/engine/persist.js';
import { open } from './harness.mjs';
const out = {}, fails = [];
const check = (n, ok, info) => { out[n] = ok ? 'ok' : 'FAIL ' + JSON.stringify(info); if (!ok) fails.push(n); };

// part 1: the rule
const rule = [['prompt', true, 'export'], ['prompt', false, 'now'], ['unknown', true, 'export'], ['unknown', false, 'now'],
  ['granted', true, 'now'], ['granted', false, 'now'], ['denied', true, 'never'], ['denied', false, 'never']];
check('rule', rule.every(([s, g, want]) => persistPlan(s, g) === want), rule.map(([s, g]) => persistPlan(s, g)));
const uas = {
  'Mozilla/5.0 (Android 14; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0': true, // Firefox on the Pixel
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:133.0) Gecko/20100101 Firefox/133.0': true,
  'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36': false,
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/133.0 Mobile/15E148 Safari/605.1.15': false,
};
check('gecko', Object.entries(uas).every(([ua, want]) => isGecko(ua) === want), Object.keys(uas).map(isGecko));

// part 2: the real build. Each case: fake browser, first tap, then Export profile; count persist() calls after each.
const { browser, page, errors } = await open({ stub: true, w: 1280, h: 720 });
const cases = [
  { n: 'firefox-prompt', ua: 'Mozilla/5.0 (Android 14; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0', state: 'prompt', kept: false, tap: 0, exp: 1 },
  { n: 'chrome-prompt', ua: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36', state: 'prompt', kept: false, tap: 1, exp: 2 },
  { n: 'firefox-granted', ua: 'Mozilla/5.0 (Android 14; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0', state: 'granted', kept: false, tap: 1, exp: 2 },
  { n: 'firefox-denied', ua: 'Mozilla/5.0 (Android 14; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0', state: 'denied', kept: false, tap: 0, exp: 0 },
  { n: 'already-kept', ua: 'Mozilla/5.0 (Android 14; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0', state: 'granted', kept: true, tap: 0, exp: 0 },
  { n: 'firefox-no-permissions-api', ua: 'Mozilla/5.0 (Android 14; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0', state: null, kept: false, tap: 0, exp: 1 },
];
for (const c of cases) {
  await page.addInitScript((c) => {
    window.__persistCalls = 0;
    Object.defineProperty(navigator, 'userAgent', { value: c.ua, configurable: true });
    Object.defineProperty(navigator, 'storage', { configurable: true, value: {
      persisted: () => Promise.resolve(c.kept), persist: () => { window.__persistCalls++; return Promise.resolve(false); },
      estimate: () => Promise.resolve({ usage: 0, quota: 1e9 }) } });
    Object.defineProperty(navigator, 'permissions', { configurable: true, value: c.state === null ? undefined
      : { query: (d) => d && d.name === 'persistent-storage' ? Promise.resolve({ state: c.state }) : Promise.reject(new Error('no')) } });
  }, c);
  await page.reload(); await page.waitForFunction(() => window.__frontline && window.__frontline.ready, null, { polling: 50 });
  await page.mouse.click(5, 5); await page.waitForTimeout(400); // the first tap (pointerdown)
  const tap = await page.evaluate(() => window.__persistCalls);
  await page.evaluate(() => document.getElementById('exportProfile').click()); await page.waitForTimeout(400);
  const exp = await page.evaluate(() => window.__persistCalls);
  check(c.n, tap === c.tap && exp === c.exp, { tap, exp, want: [c.tap, c.exp] });
}
check('noErrors', !errors.length, errors.slice(0, 3));
console.log(JSON.stringify(out));
console.log(fails.length ? 'FAIL persist: ' + fails.join(', ') : 'PASS persist');
process.exitCode = fails.length ? 1 : 0;
await browser.close();
