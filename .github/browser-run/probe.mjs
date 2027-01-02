import { createRequire } from 'module'; import './firefox.mjs'; import { execSync } from 'child_process';
const { open } = await import(process.cwd() + '/tests/harness.mjs');
const audio = async (n) => { const { browser, page } = await open({ w: 640, h: 360 }); await page.mouse.click(3, 3); await page.waitForTimeout(300);
  console.log('@@ audio', n, JSON.stringify(await page.evaluate(async () => { const c = new AudioContext(), a = [c.state, c.currentTime]; c.resume().catch(() => {}); await new Promise((r) => setTimeout(r, 1500)); return [...a, c.state, c.currentTime, c.sampleRate]; }))); await browser.close(); };
await audio('as it is');
{ const { browser, page } = await open({ w: 640, h: 360, touch: true }); const z = () => page.evaluate(() => [innerWidth, innerHeight, !!document.fullscreenElement, navigator.userActivation && navigator.userActivation.isActive]); console.log('@@ size', JSON.stringify(await z()));
  await page.evaluate(() => { window.__frontline.deploy({ mode: 'ffa', map: 'yard', skill: 1, count: 2 }); window.__step(60); }); await page.waitForTimeout(400); console.log('@@ size after deploy', JSON.stringify(await z())); await browser.close(); }
try { execSync('sudo apt-get install -y -q pulseaudio > /dev/null 2>&1; pulseaudio --start --exit-idle-time=-1; pactl load-module module-null-sink', { stdio: 'inherit' }); await audio('with a pretend sound card'); } catch (e) { console.log('@@ no sound card', String(e).slice(0, 300)); }
