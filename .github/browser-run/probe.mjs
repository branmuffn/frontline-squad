import { createRequire } from 'module'; import { execSync } from 'child_process';
const pw = createRequire(process.cwd() + '/package.json')('playwright');
const t = async (n, prefs) => { const b = await pw.firefox.launch({ firefoxUserPrefs: prefs }), p = await b.newPage(); await p.goto('about:blank'); await p.mouse.click(3, 3);
  console.log('@@ audio', n, JSON.stringify(await p.evaluate(async () => { const c = new AudioContext(); c.resume().catch(() => {}); await new Promise((r) => setTimeout(r, 1500)); return [c.state, +c.currentTime.toFixed(2), c.sampleRate]; }))); await b.close(); };
const A = { 'media.autoplay.default': 0, 'media.autoplay.blocking_policy': 0 };
await t('plain', {}); await t('allowed', A); await t('allowed, no sandbox', { ...A, 'media.cubeb.sandbox': false });
try { execSync('sudo apt-get update -q > /dev/null; sudo apt-get install -y -q pulseaudio pulseaudio-utils > /dev/null; pulseaudio --start --exit-idle-time=-1; sleep 1; pactl load-module module-null-sink; pactl info | tail -4', { stdio: 'inherit' }); } catch (e) { console.log('@@', String(e).slice(0, 300)); }
await t('card', {}); await t('card, allowed', A); await t('card, allowed, no sandbox', { ...A, 'media.cubeb.sandbox': false });
