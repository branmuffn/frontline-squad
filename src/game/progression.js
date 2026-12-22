import { G } from '../core/state.js';
import { XP, RANKS , WEAPONS, MEDALS, isBigMedal} from '../core/config.js';
import { saveProfile } from '../core/storage.js';
import { play } from '../engine/audio.js';
import * as hud from '../ui/hud.js';

export function rankFor(xp) { let r = 0; for (const k of RANKS) if (xp >= k.xp) r = k.i; return r; }
export function rankProgress(xp) {
  const r = rankFor(xp), cur = RANKS[r], next = RANKS[r + 1];
  return { rank: r, name: cur.name, next: next ? next.name : null, into: xp - cur.xp, span: next ? next.xp - cur.xp : 1, pct: next ? (xp - cur.xp) / (next.xp - cur.xp) : 1 };
}

export function resetMatchXp() {
  const m = G.match;
  m.xp = new Map(); m.xpTotal = 0; m.multiCount = 0; m.multiLast = -10;
  m.career = { headshots: 0, knifeKills: 0, grenadeKills: 0, medals: {} }; // DR-A19: added to Career when the match counts (finishMatch), like kills and XP
}

export function award(key, label, amount = XP[key], quiet = false) {
  const m = G.match; if (!m || !amount || m.mode === 'sandbox' || m.mode === 'range') return;
  const before = rankFor(G.profile.xp + m.xpTotal);
  m.xpTotal += amount;
  const e = m.xp.get(label) || { label, count: 0, xp: 0 }; e.count++; e.xp += amount; m.xp.set(label, e);
  if (m.mode === 'survival') m.points += amount;
  if (!quiet) hud.xpPopup(label, amount);
  const after = rankFor(G.profile.xp + m.xpTotal);
  if (after > before) { hud.banner('Promoted', RANKS[after].name); play('rankup', null, { important: true, delay: 0.2 }); }
}

function medal(k) {
  if (G.match && G.match.warmup) return; // warm-up counts for nothing
  award(k, MEDALS[k] || k);
  const md = G.match.career.medals; md[k] = (md[k] || 0) + 1;
  if (isBigMedal(k)) { hud.banner(MEDALS[k].toUpperCase() + '!', `+${XP[k]} XP`); play('rankup', null, { gain: 0.5 }); }
}
export function awardKill(victim, info, victimStreak) {
  const m = G.match, p = G.player;
  if (m.mode === 'sandbox' || m.mode === 'range' || m.warmup) return;
  award('kill', info.weapon === 'sentry' ? 'Sentry kill' : info.weapon === 'mortar' ? 'Mortar kill' : 'Elimination');
  if (info.headshot && !info.explosive) { medal('headshot'); m.career.headshots++; }
  if (info.melee) { award('melee', info.backstab ? 'Backstab' : 'Knife kill'); m.career.knifeKills++; }
  if (info.weapon === 'frag' || info.weapon === 'sticky') { award('grenade', 'Grenade kill'); m.career.grenadeKills++; }
  if (info.dist > 40 && !info.melee && !info.explosive) medal('longshot');
  const w = WEAPONS[info.weapon], sh = info.shot;
  if (sh && w && w.scope) { // sniper fun
    if (sh.ads < 0.35) medal(sh.spin > 4.6 ? 'spin' : 'noscope');
    else if (sh.scopedFor < 0.45) medal('quickscope');
  }
  if (info.zone === 'groin') { medal('nutcracker'); play('squeak', null, { important: true }); }
  if (info.pen && !info.explosive) medal('wallbang');
  if (sh) { sh.kills++; if (sh.kills === 2) medal('collateral'); }
  if (info.dist < 2.2 && !info.melee && !info.explosive) medal('pointBlank');
  if (p.alive && p.health < 20) medal('lastStand');
  if (sh && sh.air) medal('airborne');
  if (m.killsTotal === 0) award('firstBlood', 'First blood');
  if (victim === p.lastKiller) { medal('revenge'); p.lastKiller = null; }
  if (victimStreak >= 3) medal('streakEnd');
  m.multiCount = G.now - m.multiLast < 4 ? m.multiCount + 1 : 1; m.multiLast = G.now;
  if (m.multiCount === 2) award('double', 'Double kill'); else if (m.multiCount === 3) award('triple', 'Triple kill'); else if (m.multiCount >= 4) award('multi', 'Multi kill');
}

// DR-D3: as a joiner, your kills, deaths, streak, wave and points come from the host. Something that isn't a real number
// used to spoil the saved totals for good (the next load threw them away: back to 0). The tops are far past any real
// match: 65535 is the most a snapshot carries (codec.js).
const real = (v, top = 65535) => (Number.isFinite(v) && v > 0 ? Math.min(v, top) : 0);
// Called once when a match ends normally. Returns a summary for the end screen.
export function finishMatch(result) {
  const m = G.match, pr = G.profile, c = pr.career, p = G.player, kills = real(p.kills), points = real(m.points, 1e9), round = real(m.round);
  if (m.mode === 'sandbox' || m.mode === 'range' || m.warmup || G.spectating) return { xpBefore: pr.xp, xpAfter: pr.xp, lines: [], total: 0, newBest: false }; // count for nothing (DR-C12: nor does watching; DR-C26: nor a warm-up)
  if (m.mode !== 'survival') award('complete', 'Match completed', XP.complete, true);
  if (result === 'victory') award('win', 'Victory', XP.win, true);
  const xpBefore = pr.xp;
  pr.xp += m.xpTotal;
  c.kills += kills; c.deaths += real(p.deaths); c.shots += m.stats.shots; c.hits += m.stats.hits; c.matches++;
  for (const k of ['headshots', 'knifeKills', 'grenadeKills']) c[k] += m.career[k];
  c.medals = c.medals || {}; for (const k in m.career.medals) c.medals[k] = (c.medals[k] || 0) + m.career.medals[k];
  if (result === 'victory') c.wins++;
  c.bestStreak = Math.max(c.bestStreak, real(p.bestStreak)); c.seconds += Math.round(m.elapsed);
  let newBest = false;
  if (m.mode === 'ffa' && kills > pr.best.ffa) { pr.best.ffa = kills; newBest = true; }
  if (m.mode === 'tdm' && kills > pr.best.tdm) { pr.best.tdm = kills; newBest = true; }
  if (m.mode === 'zombies' && round > (pr.best.zombies || 0)) { pr.best.zombies = round; newBest = true; }
  if (['gungame', 'ctf', 'infection', 'dom', 'koth', 'snd'].includes(m.mode) && kills > (pr.best[m.mode] || 0)) { pr.best[m.mode] = kills; newBest = true; }
  if (m.mode === 'survival') {
    if (points > (pr.best.survival[m.difficulty] || 0)) { pr.best.survival[m.difficulty] = points; newBest = true; }
    pr.best.wave = Math.max(pr.best.wave, real(m.wave));
  }
  saveProfile();
  return { xpBefore, xpAfter: pr.xp, lines: [...m.xp.values()].sort((a, b) => b.xp - a.xp), total: m.xpTotal, newBest };
}
