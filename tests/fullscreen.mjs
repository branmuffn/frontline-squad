// PH-2 (Duet find pass, 2026-12): phones ask for full screen (which also locks landscape) from every tap that leads into a
// match: Join and Watch (once a room code is typed), Ready, Deploy (before the slow map and nav build, while the tap still
// counts) and Resume (Android's Back gesture leaves full screen mid-match). A joiner's match starts from a network message,
// where the browser refuses, so phone joiners used to never get full screen. Computers never ask.
// node tests/fullscreen.mjs
import { open } from './harness.mjs';
const fails = [], out = {};
const check = (n, ok, info) => { out[n] = ok ? 'ok' : 'FAIL ' + JSON.stringify(info); if (!ok) fails.push(n); };
// every request is logged with the game state at that moment, then refused, so the next tap asks again
const spy = () => { window.__fs = []; Element.prototype.requestFullscreen = function () { window.__fs.push(window.__frontline.G.state); return Promise.reject(new Error('test: refused')); }; };
const errs = [];

// ---- phone (Pixel 7 held sideways) ----
{
  const { browser, page, errors } = await open({ w: 915, h: 412, touch: true });
  const cdp = await page.context().newCDPSession(page);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const fs = () => ev(() => window.__fs.slice());
  // finger events reach the page on the next real frame (the game clock is fake), so wait a moment after each
  const touch = async (type, x, y) => { await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] }); await page.waitForTimeout(35); };
  const tapAt = async ([x, y]) => { await touch('touchStart', x, y); await ev(() => window.__step(2)); await touch('touchEnd'); await ev(() => window.__step(2)); };
  await ev(spy);

  // multiplayer lobby: Join with no code yet asks nothing; Join, Watch and Ready each ask
  await ev(() => { window.__NET_OPTS = { nobroker: true, fakeRooms: { ABCDE: 'gone' } }; window.__frontline.openMp(); window.__step(2); });
  await ev(() => { document.getElementById('mpCode').value = ''; document.getElementById('mpJoin').click(); });
  check('Join without a code: no request', (await fs()).length === 0, await fs());
  await ev(() => { document.getElementById('mpCode').value = 'ABCDE'; document.getElementById('mpJoin').click(); });
  check('Join asks', (await fs()).length === 1, await fs());
  await page.waitForTimeout(150);
  await ev(() => { document.getElementById('mpCode').value = 'ABCDE'; document.getElementById('mpWatch').click(); });
  check('Watch asks', (await fs()).length === 2, await fs());
  await page.waitForTimeout(150);
  await ev(() => document.getElementById('mpReady').click());
  check('Ready asks', (await fs()).length === 3, await fs());
  await ev(() => { const b = document.getElementById('mpBack'); b.click(); b.click(); window.__frontline.ui.showScreen('menu'); window.__frontline.G.mp = null; window.__fs = []; });

  // solo: Deploy asks before the match is built (the state is still 'menu'), Resume asks again
  await ev(() => { const F = window.__frontline; F.deploy({ mode: 'tdm', map: 'yard', skill: 5, count: 2 }); window.__step(240);
    F.G.match.rules = { passive: true }; for (const b of F.G.bots) { b.x = 999; b.z = 999; } });
  const d = await fs();
  check('Deploy asks once, before the map is built', d.length === 1 && d[0] === 'menu', d);
  const pz = await ev(() => { const b = document.querySelector('.t-pause').getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; });
  await tapAt(pz);
  check('paused by the Pause button', await ev(() => window.__frontline.G.state === 'paused'));
  await ev(() => document.getElementById('resume').click()); await ev(() => window.__step(3));
  const r = await fs();
  check('Resume asks again', r.length === 2 && r[1] === 'paused', r);
  check('back in play', await ev(() => window.__frontline.G.state === 'playing'));
  errs.push(...errors); await browser.close();
}

// ---- computer: never asks ----
{
  const { browser, page, errors } = await open({ w: 1280, h: 720 });
  await page.evaluate(spy);
  const n = await page.evaluate(() => { const F = window.__frontline; F.input.freeLook = true; F.deploy({ mode: 'tdm', map: 'yard', skill: 5, count: 2 }); window.__step(60); return window.__fs.length; });
  check('computer: no full screen request', n === 0, n);
  errs.push(...errors); await browser.close();
}

check('no page errors', !errs.length, errs.slice(0, 3));
console.log(JSON.stringify(out, null, 1)); console.log(fails.length ? 'FAILED: ' + fails.join(', ') : 'ALL OK fullscreen');
process.exitCode = fails.length ? 1 : 0;
