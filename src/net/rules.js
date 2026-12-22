// Small multiplayer session rules kept free of the page and PeerJS, so tests/mpnode.mjs can check them in node.
import { PHONE_HOST_BOTS } from '../core/config.js';

// MP-2 (Duet find pass, 2026-12): who takes over when the host leaves mid-match. Computers first (phones don't host,
// Brian 2026-11-19), then join order (slot). players: [{ name, slot, dev: 'phone' | 'pc' | '' }]
export const succOrder = (players) => players.slice().sort((a, b) => (a.dev === 'phone') - (b.dev === 'phone') || a.slot - b.slot).map((p) => p.name);
// the bot count a phone host gets (team modes: per side), or null when the cap doesn't lower it
export function phoneBotCap(cfg) { const cap = PHONE_HOST_BOTS[cfg.mode]; return cap !== undefined && +cfg.count > cap ? cap : null; }

// MP-5: a joiner's clock follows the host's. When it jumps (the host's tab was hidden, so its clock stood still while
// ours ran on), our own timers move with it, so a reload or fire cooldown keeps the time it had left instead of
// stalling. These are the player's timestamps on G.now (player.js); -1 / 0 mean 'off' and stay as they are.
export const CLOCK_KEYS = ['switchStart', 'reloadStart', 'reloadEnd', 'shellNext', 'pumpStart', 'boltStart', 'dryAt', 'lastShotAt', 'adsBlockUntil', 'autoReloadAt',
  'meleeStart', 'meleeHitAt', 'jumpRequest', 'cookStart', 'throwStart', 'staminaRestAt', 'noSprintUntil', 'scopedAt', 'lowHpBeat', 'lastHitAt', 'protectUntil'];
export function shiftTimers(P, d) {
  if (!P || !d) return;
  const move = (o, k) => { const v = o[k]; if (typeof v === 'number' && v > 0) o[k] = Math.max(0, v + d); };
  for (const k of CLOCK_KEYS) move(P, k);
  for (const id in P.nextFire) move(P.nextFire, id); // one per gun
}

// Kill feed on a joiner (Brian 2026-12-15): the host's 'kill' message also names both sides (kn, vn). A killer who just
// left the room has no unit here any more: the line used to turn into a suicide ("VICTIM gun self"); now it shows the
// killer's name. A victim the roster hasn't brought yet still gets a line. k / v are the real units (or null): only
// those drive the death screen and kill cam. killer / victim are what the feed shows.
export function killParties(m, find) {
  const k = m.k ? find(m.k) : null, v = find(m.v);
  const killer = k || (m.k ? { name: m.kn, team: -1, gone: true } : null);
  const victim = v || (m.vn != null ? { name: m.vn, team: -1, gone: true } : null);
  return { k, v, killer, victim, suicide: !m.k };
}
