// heights in the menu column at 1280x720, and which fonts draw it
import './firefox-or-not.mjs'; const { open } = await import(process.cwd() + '/tests/harness.mjs');
const { browser, page } = await open({ w: 1280, h: 720 }); await page.evaluate(() => window.__frontline.ui.showScreen('menu')); await page.waitForTimeout(300);
console.log('@@ menu', process.env.BROWSER, JSON.stringify(await page.evaluate(() => { const c = document.querySelector('#menu .menu-col'), walk = (e, d) => [...e.children].filter((x) => x.getBoundingClientRect().height).map((x) => { const r = x.getBoundingClientRect(); return [(x.id || x.className || x.tagName).toString().slice(0, 22), +r.height.toFixed(1), ...(d ? [walk(x, d - 1)] : [])]; }); return [c.scrollHeight, c.clientHeight, walk(c, 2)]; })));
await browser.close();
