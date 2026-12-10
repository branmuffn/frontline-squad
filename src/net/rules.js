// Small multiplayer session rules kept free of the page and PeerJS, so tests/mpnode.mjs can check them in node.
import { PHONE_HOST_BOTS } from '../core/config.js';

// MP-2 (Duet find pass, 2026-12): who takes over when the host leaves mid-match. Computers first (a computer runs the bots more
// smoothly; phones host again since K11, 2026-12-10), then join order (slot). players: [{ name, slot, dev: 'phone' | 'pc' | '' }]
export const succOrder = (players) => players.slice().sort((a, b) => (a.dev === 'phone') - (b.dev === 'phone') || a.slot - b.slot).map((p) => p.name);
// the bot count a phone host gets (team modes: per side), or null when the cap doesn't lower it
export function phoneBotCap(cfg) { const cap = PHONE_HOST_BOTS[cfg.mode]; return cap !== undefined && +cfg.count > cap ? cap : null; }

// MP-5: a joiner's clock follows the host's. When it jumps (the host's tab was hidden, so its clock stood still while
// ours ran on), our own timers move with it, so a reload or fire cooldown keeps the time it had left instead of
// stalling. These are the player's timestamps on G.now (player.js); -1 / 0 mean 'off' and stay as they are.
export const CLOCK_KEYS = ['switchStart', 'reloadStart', 'reloadEnd', 'shellNext', 'pumpStart', 'boltStart', 'dryAt', 'lastShotAt', 'adsBlockUntil', 'autoReloadAt',
  'meleeStart', 'meleeHitAt', 'nextFire', 'jumpRequest', 'cookStart', 'throwStart', 'staminaRestAt', 'noSprintUntil', 'scopedAt', 'lowHpBeat', 'lastHitAt', 'protectUntil'];
export function shiftTimers(P, d) {
  if (!P || !d) return;
  for (const k of CLOCK_KEYS) { const v = P[k]; if (typeof v === 'number' && v > 0) P[k] = Math.max(0, v + d); }
}
