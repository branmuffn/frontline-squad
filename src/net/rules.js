// Small multiplayer session rules kept free of the page and PeerJS, so tests/mpnode.mjs can check them in node.
import { PHONE_HOST_BOTS } from '../core/config.js';

// MP-2 (Duet find pass, 2026-12): who takes over when the host leaves mid-match. Computers first (phones don't host,
// Brian 2026-11-19), then join order (slot). players: [{ name, slot, dev: 'phone' | 'pc' | '' }]
export const succOrder = (players) => players.slice().sort((a, b) => (a.dev === 'phone') - (b.dev === 'phone') || a.slot - b.slot).map((p) => p.name);
// the bot count a phone host gets (team modes: per side), or null when the cap doesn't lower it
export function phoneBotCap(cfg) { const cap = PHONE_HOST_BOTS[cfg.mode]; return cap !== undefined && +cfg.count > cap ? cap : null; }
