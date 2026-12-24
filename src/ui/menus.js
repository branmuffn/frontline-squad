import { VEHICLE_MODES } from '../entities/vehicles.js';
import { MapBuilder } from '../world/builder.js';
import { G } from '../core/state.js';
import { ATTACH, ATTACH_OK, MODES, WEAPONS, PRIMARIES, SECONDARIES, ALL_PRIMARIES, CAMOS, RANKS, TEAMS, DIFFICULTY, LIMITS, limitDefault, scoreLimitLabel, ruleNote, MEDALS, NADES, EQUIPMENT, VESTS, BELTS, OPERATORS, SKINS, skinLook, SANDBOX_RULES, SKILL_BANDS, skillBand, BOT_RULES, STREAKS, STREAK_RULES, weaponPower, SLOT_MODES, ALL_GUNS, loadoutGuns } from '../core/config.js';
import { $, esc } from '../core/util.js';
import { saveProfile, resetSettings, KEY_LABELS, DEFAULT_KEYS, exportProfile, importProfile, applyQuality, detectQuality } from '../core/storage.js';
import { input, binding } from '../core/input.js';
import { myPicks, killsFor } from '../entities/streaks.js';
import { touchCapable, phoneGraphics } from '../core/touch.js';
import { MAP_LIST } from '../world/maps/index.js';
import { rankProgress, rankFor } from '../game/progression.js';
import { redeployCosts, prepareNav } from '../game/match.js';
import { badgeSVG } from './badges.js';
import { showPreview, gunThumb } from './preview.js';
import { setScene, stinger } from '../engine/music.js';
import { codeName, keyName } from './hud.js';
import * as hud from './hud.js';
import { copyText } from './clip.js';
import { requestPersist } from '../engine/persist.js';
import { lookOnline, offerNew } from './offline.js';
import { makeConfirm, CONFIRM_MS } from './confirm.js';
import { initFocus, leaveScreen, enterScreen, keepFocus, markSel } from './focus.js';

const SCREENS = ['menu', 'streaks', 'loadout', 'settings', 'career', 'controls', 'pause', 'end', 'armory', 'mp'];
let cb = null, back = 'menu';

export function showScreen(id) {
  leaveScreen(); input.capture = null; // DR-E16: however a screen changes (the host may end the match meanwhile), "Press a key" is over
  for (const s of SCREENS) $(s).classList.toggle('hidden', s !== id);
  document.body.classList.toggle('in-menu', !!id);
  if (id === 'menu') { refreshMenu(); lookOnline(); offerNew(); }
  enterScreen(id); // DR-E7: the keyboard focus moves along
}
// Esc in the menus (choice 23A): out of a text box first, then shut an open pop-up, then what the screen's Back button does.
// Not in the pause and end screens, nor inside a multiplayer room (there it would leave the room). True = Esc was used.
export function escBack() {
  const at = document.activeElement;
  if (at && at.matches('.screen input:not([type=range]):not([type=checkbox]), .screen textarea')) { at.blur(); return true; }
  const pop = ['xhPop', 'matchOpts', 'botOpts'].map($).find((p) => !p.closest('.hidden'));
  if (pop) { pop.querySelector('.pop-x').click(); $({ xhPop: 'xhEdit', matchOpts: 'matchRulesBtn', botOpts: 'botRulesBtn' }[pop.id]).focus(); return true; } // the focus goes back to the button that opened it
  const id = ['streaks', 'loadout', 'settings', 'career', 'controls', 'mp'].find((s) => !$(s).classList.contains('hidden'));
  if (!id || (id === 'mp' && $('mp').querySelector('.panel').dataset.state !== 'choose')) return false;
  $(id).querySelector('.back-top').click(); return true;
}
const open = (id, from) => { back = from || 'menu'; showScreen(id); };

// ---------- map previews (collider-only build) ----------
function previewColliders(def) {
  const mb = new MapBuilder(true); def.build(mb);
  const cols = mb.colliders.filter((c) => !c.rayOnly).map((c) => ({ x0: c.minX, x1: c.maxX, z0: c.minZ, z1: c.maxZ, top: c.maxY, pass: c.pass }));
  const ramps = mb.ramps.map((r) => ({ x0: r.minX, x1: r.maxX, z0: r.minZ, z1: r.maxZ }));
  return { cols, ramps };
}
// Long maps (Harbour, Cascade Gorge, Snowbound Radar Base) fill the square (Brian picked C, 2026-11-15): half by
// trimming the long sides a little, half by squashing them a little (k = sqrt of the side ratio each). Square maps are
// drawn whole, as before. Canvases are 256 px: on phones the picture fills the whole tile (about 140 x 90 px at 2.6x sharpness).
function drawPreview(canvas, def) {
  const ctx = canvas.getContext('2d'), S = canvas.width, b = def.bounds, px = S / 96; // thinnest line, as at 96 px
  const w = b.maxX - b.minX + 4, h = b.maxZ - b.minZ + 4, k = Math.sqrt(Math.max(w, h) / Math.min(w, h));
  const sx = S / (w > h ? w / k : w), sz = S / (w > h ? h : h / k), cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2;
  const X = (x) => (x - cx) * sx + S / 2, Z = (z) => (z - cz) * sz + S / 2;
  const { cols, ramps } = previewColliders(def);
  ctx.fillStyle = def.id === 'outpost' ? '#3b342a' : '#262d30'; ctx.fillRect(0, 0, S, S);
  for (const c of cols) {
    if (c.x1 < b.minX - 3 || c.x0 > b.maxX + 3 || c.z1 < b.minZ - 3 || c.z0 > b.maxZ + 3) continue;
    ctx.fillStyle = c.pass ? 'rgba(232,227,211,.25)' : c.top > 2.5 ? 'rgba(232,227,211,.75)' : 'rgba(232,227,211,.4)';
    ctx.fillRect(X(c.x0), Z(c.z0), Math.max(px, (c.x1 - c.x0) * sx), Math.max(px, (c.z1 - c.z0) * sz));
  }
  ctx.fillStyle = 'rgba(217,164,65,.6)';
  for (const r of ramps) ctx.fillRect(X(r.x0), Z(r.z0), (r.x1 - r.x0) * sx, (r.z1 - r.z0) * sz);
}

// ---------- main menu ----------
function seg(container, items, current, onPick) {
  container.innerHTML = items.map((it) => `<button type="button" data-v="${esc(it.v)}" class="${String(it.v) === String(current) ? 'sel' : ''}" aria-pressed="${String(it.v) === String(current)}">${it.html}</button>`).join('');
  container.querySelectorAll('button').forEach((bt) => bt.addEventListener('click', () => {
    container.querySelectorAll('button').forEach((q) => markSel(q, q === bt));
    onPick(bt.dataset.v);
  }));
}

function refreshMenu() {
  const pr = G.profile, L = pr.lobby, rp = rankProgress(pr.xp);
  $('rankPlate').innerHTML = `${badgeSVG(rp.rank, 52)}<div class="rp-text"><b>${esc(rp.name)}</b><div class="rp-bar"><i style="width:${(rp.pct * 100).toFixed(1)}%"></i></div><small>${rp.next ? `${(rp.span - rp.into).toLocaleString()} XP to ${esc(rp.next)}` : 'Highest rank reached'}</small></div>`;
  seg($('modeSel'), Object.values(MODES).map((m) => ({ v: m.id, html: `<b>${m.name}</b><small>${esc(hud.phoneText(m.desc))}</small>` })), L.mode, (v) => { L.mode = v; saveProfile(); refreshMatchOpts(); refreshSkill(); refreshSkillVis(); $('mapSel').parentElement.classList.toggle('hidden', v === 'range'); refreshCounts(); refreshBest(); refreshSandbox(); refreshVehicles(); $('modeDesc').textContent = hud.phoneText(MODES[v].desc); });
  $('modeDesc').textContent = hud.phoneText(MODES[L.mode].desc);
  refreshSkill(); refreshSkillVis();
  if (!$('matchRulesBtn').dataset.on) { $('matchRulesBtn').dataset.on = '1'; $('matchRulesBtn').addEventListener('click', () => { $('matchOpts').classList.toggle('hidden'); $('botOpts').classList.add('hidden'); refreshMatchOpts(); }); $('matchOptsX').addEventListener('click', () => $('matchOpts').classList.add('hidden')); }
  if (!$('botRulesBtn').dataset.on) { $('botRulesBtn').dataset.on = '1'; $('botRulesBtn').addEventListener('click', () => { $('botOpts').classList.toggle('hidden'); $('matchOpts').classList.add('hidden'); refreshBotOpts(); }); $('botOptsX').addEventListener('click', () => $('botOpts').classList.add('hidden')); }
  $('mapSel').parentElement.classList.toggle('hidden', L.mode === 'range'); // the range is its own map
  const mapSel = $('mapSel');
  if (!mapSel.dataset.built) {
    mapSel.dataset.built = '1';
    mapSel.innerHTML = MAP_LIST.map((d) => `<button type="button" data-v="${d.id}" title="${esc(d.blurb)}"><canvas width="256" height="256"></canvas><span>${esc(d.name)}</span></button>`).join('');
    mapSel.querySelectorAll('button').forEach((bt, i) => {
      drawPreview(bt.querySelector('canvas'), MAP_LIST[i]);
      bt.addEventListener('click', () => { L.map = bt.dataset.v; saveProfile(); refreshVehicles(); mapSel.querySelectorAll('button').forEach((q) => markSel(q, q === bt)); cb.onMapPreview(L.map); });
    });
  }
  else drawPreview(mapSel.querySelector('[data-v="custom"] canvas'), MAP_LIST.find((d) => d.id === 'custom')); // DR-A21: your map may have changed in the editor
  mapSel.querySelectorAll('button').forEach((q) => markSel(q, q.dataset.v === L.map));
  refreshCounts(); refreshBest(); refreshSandbox(); refreshVehicles();
}
// Vehicles: On/Off (default Off), only for maps with vehicle spots and modes that use them
function refreshVehicles() {
  const L = G.profile.lobby, def = MAP_LIST.find((m) => m.id === L.map), show = !!(def && def.vehicles) && VEHICLE_MODES.includes(L.mode);
  $('vehRow').classList.toggle('hidden', !show);
  document.querySelector('#menu .row2').classList.toggle('three', show);
  if (show) seg($('vehSel'), [{ v: 'off', html: 'Off' }, { v: 'on', html: 'On' }], L.vehicles ? 'on' : 'off', (v) => { L.vehicles = v === 'on'; saveProfile(); });
}
// Bot skill: five named bands on the main menu, 1-10 fine tune and what bots may do under "Rules"
const ZD = [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard'], ['nightmare', 'Nightmare']];
function refreshSkill() {
  const L = G.profile.lobby, z = L.mode === 'zombies';
  $('diffLabel').textContent = z ? 'Zombies difficulty' : 'Bot skill'; $('botRulesBtn').classList.toggle('hidden', z);
  if (z) { seg($('diffSel'), ZD.map(([v, html]) => ({ v, html })), L.zdiff || 'normal', (v) => { L.zdiff = v; saveProfile(); }); $('botOpts').classList.add('hidden'); return; }
  seg($('diffSel'), SKILL_BANDS.map(([k, a]) => ({ v: k, html: DIFFICULTY[k].label })), skillBand(L.skill), (v) => { L.skill = SKILL_BANDS.find((b) => b[0] === v)[1]; L.difficulty = v; saveProfile(); refreshBest(); refreshBotOpts(); });
}
const refreshBotOpts = keepFocus(() => {
  const L = G.profile.lobby, box = $('botOpts'); if (box.classList.contains('hidden')) return;
  $('skillVal').textContent = `${L.skill} · ${DIFFICULTY[skillBand(L.skill)].label}`; $('skillRange').value = L.skill;
  $('botRuleSel').innerHTML = BOT_RULES.map(([k, label]) => `<button type="button" data-k="${k}" class="${L.bots[k] ? 'on' : ''}" aria-pressed="${!!L.bots[k]}">${label}</button>`).join('');
  $('botRuleSel').querySelectorAll('button').forEach((bt) => bt.addEventListener('click', () => { L.bots[bt.dataset.k] = !L.bots[bt.dataset.k]; saveProfile(); refreshBotOpts(); }));
  if (!$('skillRange').dataset.on) { $('skillRange').dataset.on = '1'; $('skillRange').addEventListener('input', (e) => { L.skill = +e.target.value; L.difficulty = skillBand(L.skill); saveProfile(); refreshSkill(); refreshBest(); refreshBotOpts(); }); }
});
// Match rules card: score and time limits per mode (where they apply) and the health/ammo pickups toggle
const limText = (k, v) => k === 'score' ? (v === -1 ? 'Auto' : v === 0 ? 'No limit' : String(v)) : (v === 0 ? 'No limit' : v + ' min');
function refreshMatchOpts() {
  const L = G.profile.lobby, box = $('matchOpts'); if (box.classList.contains('hidden')) return;
  const LM = LIMITS[L.mode] || {}, cur = L.limits[L.mode] || {};
  const now = (k) => { const v = (L.limits[L.mode] || {})[k]; return LM[k] && !LM[k].includes(v) ? limitDefault(L.mode, k) : v; };
  const note = () => { const t = ruleNote(L.mode, { score: now('score'), time: now('time') }).replace(/^If/, 'Multiplayer: if'); $('ruleNote').textContent = t; $('ruleNote').classList.toggle('hidden', !t); };
  for (const k of ['score', 'time']) {
    $(k + 'LimRow').classList.toggle('hidden', !LM[k]);
    if (LM[k]) seg($(k + 'LimSel'), LM[k].map((v) => ({ v, html: limText(k, v) })), LM[k].includes(cur[k]) ? cur[k] : limitDefault(L.mode, k), (v) => { (L.limits[L.mode] ||= {})[k] = Number(v); saveProfile(); note(); });
  }
  note();
  $('scoreLimLabel').textContent = scoreLimitLabel(L.mode);
  $('limNone').classList.toggle('hidden', !!(LM.score || LM.time));
  seg($('powerSel'), [{ v: 'on', html: 'On' }, { v: 'off', html: 'Off' }], L.power === false ? 'off' : 'on', (v) => { L.power = v === 'on'; saveProfile(); });
  seg($('pickupSel'), [{ v: 'on', html: 'On' }, { v: 'off', html: 'Off' }], L.pickups ? 'on' : 'off', (v) => { L.pickups = v === 'on'; saveProfile(); });
}
const refreshSandbox = keepFocus(() => {
  const L = G.profile.lobby;
  $('sandboxOpts').classList.toggle('hidden', L.mode !== 'sandbox');
  if (L.mode !== 'sandbox') return;
  $('ruleSel').innerHTML = SANDBOX_RULES.map(([k, label]) => `<button type="button" data-k="${k}" class="${L.sandbox[k] ? 'on' : ''}" aria-pressed="${!!L.sandbox[k]}">${label}</button>`).join('');
  $('ruleSel').querySelectorAll('button').forEach((bt) => bt.addEventListener('click', () => { L.sandbox[bt.dataset.k] = !L.sandbox[bt.dataset.k]; saveProfile(); refreshSandbox(); }));
});
// no bots (Sandbox 0): bot skill and rules don't apply
function refreshSkillVis() { const L = G.profile.lobby, none = MODES[L.mode].counts && (L.counts[L.mode] ?? MODES[L.mode].defaultCount) === 0; $('diffSel').parentElement.classList.toggle('hidden', !!none); if (none) $('botOpts').classList.add('hidden'); }
function refreshCounts() {
  const L = G.profile.lobby, m = MODES[L.mode];
  $('countRow').classList.toggle('hidden', !m.counts);
  if (!m.counts) return;
  $('countLabel').textContent = m.countLabel;
  const cur = L.counts[L.mode] ?? m.defaultCount;
  seg($('countSel'), m.counts.map((n) => ({ v: n, html: L.mode === 'tdm' || m.teamSize ? `${n}v${n}` : String(n) })), cur, (v) => { L.counts[L.mode] = Number(v); saveProfile(); refreshSkillVis(); });
}
function refreshBest() {
  const pr = G.profile, L = pr.lobby;
  let t;
  if (L.mode === 'sandbox') t = 'Nothing in Sandbox counts toward XP or career stats.';
  else if (L.mode === 'survival') t = `Best on ${DIFFICULTY[skillBand(L.skill)].label.toLowerCase()}: ${(pr.best.survival[skillBand(L.skill)] || 0).toLocaleString()} points · furthest wave ${pr.best.wave}`;
  else if (L.mode === 'zombies') t = `Furthest round: ${pr.best.zombies || 0}`;
  else if (L.mode === 'range') t = `Best drills: ${pr.best.flick || 0} flick hits · ${pr.best.track || 0} tracking damage`; // DR-A14: no kills are kept there
  else t = `Most kills in a ${MODES[L.mode].name.toLowerCase()} match: ${pr.best[L.mode] || 0}`;
  $('bestLine').textContent = t;
}

// ---------- loadout ----------
function camoStyle(c) {
  const spots = c.spots.map((s, i) => `radial-gradient(circle at ${20 + i * 30}% ${30 + (i % 2) * 40}%, ${s} 0 22%, transparent 23%)`).join(',');
  return `background:${spots ? spots + ',' : ''}${c.base}`;
}
// stat bars: Power is computed from real damage per shot; the rest are hand-tuned ratings
function statBars(w) {
  const pw = weaponPower(w);
  const rows = [['Power', pw.v, pw.text]];
  if (w.stats) for (const [k, v] of Object.entries(w.stats)) if (k !== 'damage') rows.push([k === 'rate' ? 'Fire rate' : k[0].toUpperCase() + k.slice(1), v, '']);
  return rows.map(([k, v, t]) => `<div class="stat"><span>${k}</span><i><b style="width:${(v * 100).toFixed(0)}%"></b></i><em>${t}</em></div>`).join('');
}
// ---------- loadout / pre-match ----------
let prematch = false;
const overkillLocked = (sandbox) => !sandbox && rankFor(G.profile.xp) < SLOT_MODES.overkill.rank;
function slotItems(sandbox) {
  return Object.entries(SLOT_MODES).map(([k, m]) => ({ v: k, html: m.name + (k === 'overkill' && overkillLocked(sandbox) ? ' <small>🔒 ' + esc(RANKS[m.rank].name) + '</small>' : '') }));
}
function pickSlots(v, sandbox) {
  if (v === 'overkill' && overkillLocked(sandbox)) return false;
  G.profile.settings.slots = v; saveProfile(); return true;
}
let loTab = 'g0';
// small SVG icons for gear cards
const ICON = {
  frag: '<circle cx="40" cy="34" r="17" fill="#55603f"/><rect x="34" y="12" width="12" height="7" fill="#2a3034"/><path d="M46 14 q12 0 10 14" stroke="#9aa0a4" stroke-width="3" fill="none"/>',
  flash: '<rect x="30" y="14" width="20" height="38" rx="4" fill="#2c3236"/><rect x="30" y="22" width="20" height="4" fill="#c9a25a"/><path d="M58 22 l10 -6 M60 32 h12 M58 42 l10 6" stroke="#ffe9a8" stroke-width="3"/>',
  smoke: '<rect x="30" y="20" width="20" height="34" rx="4" fill="#8d9295"/><circle cx="34" cy="13" r="8" fill="#c9cdcf"/><circle cx="46" cy="9" r="9" fill="#dfe2e3"/><circle cx="56" cy="16" r="7" fill="#c9cdcf"/>',
  sticky: '<circle cx="40" cy="34" r="16" fill="#7b4a2a"/><path d="M40 50 q0 8 4 10" stroke="#a87a3a" stroke-width="4" fill="none"/><circle cx="40" cy="34" r="5" fill="#d0a060"/>',
  claymore: '<path d="M16 26 q24 -10 48 0 v16 q-24 -10 -48 0 z" fill="#4e5a36"/><path d="M24 40 l-4 14 M56 40 l4 14" stroke="#2a3034" stroke-width="3"/><text x="40" y="35" font-size="7" text-anchor="middle" fill="#c9d3a8">FRONT</text>',
  none: '<circle cx="40" cy="34" r="16" fill="none" stroke="#6b7478" stroke-width="4"/><path d="M28 46 L52 22" stroke="#6b7478" stroke-width="4"/>',
  light: '<path d="M26 14 h28 l6 12 v28 h-40 v-28 z" fill="#5f6a52"/><path d="M34 14 v10 h12 v-10" fill="#3a4233"/>',
  standard: '<path d="M24 12 h32 l8 12 v32 h-48 v-32 z" fill="#4f5848"/><rect x="28" y="30" width="10" height="10" fill="#3a4233"/><rect x="42" y="30" width="10" height="10" fill="#3a4233"/>',
  heavy: '<path d="M22 10 h36 l10 12 v36 h-56 v-36 z" fill="#2f3438"/><rect x="28" y="22" width="24" height="26" rx="3" fill="#4a5054"/><rect x="26" y="50" width="28" height="6" fill="#1e2124"/>',
  'b-none': '<rect x="10" y="30" width="60" height="9" rx="3" fill="#4a3b24"/><rect x="36" y="28" width="9" height="13" fill="#9aa0a4"/>',
  bandolier: '<rect x="10" y="30" width="60" height="9" rx="3" fill="#4a3b24"/>' + [16, 26, 46, 56].map((x) => `<rect x="${x}" y="22" width="6" height="12" fill="#c9a25a"/>`).join(''),
  grenadier: '<rect x="10" y="34" width="60" height="9" rx="3" fill="#4a3b24"/><circle cx="26" cy="30" r="7" fill="#55603f"/><circle cx="54" cy="30" r="7" fill="#55603f"/>',
  quickdraw: '<rect x="10" y="22" width="60" height="9" rx="3" fill="#4a3b24"/><path d="M44 30 h14 l-2 26 h-10 z" fill="#2a2e31"/><path d="M14 46 h18 M10 52 h18" stroke="#c9a25a" stroke-width="3"/>',
};
const icon = (k) => `<svg class="ico" viewBox="0 0 80 64" aria-hidden="true">${ICON[k] || ICON.none}</svg>`;
// Loadout: tabs for every slot; each tab is one side-scrolling row of picture cards; the operator on the right wears it all
const refreshLoadout = keepFocus(() => {
  const pr = G.profile, lo = pr.loadout, rank = rankFor(pr.xp), sandbox = prematch && pr.lobby.mode === 'sandbox';
  for (const [k, d] of [['grenade', 'frag'], ['equip', 'claymore'], ['vest', 'standard'], ['belt', 'none']]) if (!lo[k]) lo[k] = d;
  let mode = pr.settings.slots;
  if (mode === 'overkill' && overkillLocked(sandbox)) mode = 'classic';
  seg($('presetTabs'), pr.presets.map((p, i) => ({ v: i, html: `${'ABC'[i]} <small>${esc(WEAPONS[loadoutGuns(p, mode)[0]].name)}</small>` })), pr.preset, (v) => {
    pr.preset = Number(v); pr.loadout = pr.presets[pr.preset]; saveProfile(); cb.onCamo(pr.loadout.camo); refreshLoadout();
  });
  seg($('slotSel'), slotItems(sandbox), mode, (v) => { pickSlots(v, sandbox); refreshLoadout(); });
  $('slotDesc').textContent = hud.phoneText(SLOT_MODES[mode].desc);
  const okBtn = $('slotSel').querySelector('[data-v="overkill"]');
  if (okBtn) okBtn.title = overkillLocked(sandbox) ? `Overkill unlocks at ${RANKS[SLOT_MODES.overkill.rank].name} (always open in Sandbox).` : '';
  // DR-A18: shown, not saved. Looking at Standard used to write its M4 and USP over the guns picked for Overkill.
  const guns = loadoutGuns(lo, mode), keys = ['primary', 'secondary', 'third'];
  const nGuns = SLOT_MODES[mode].guns, camo = CAMOS.find((c) => c.id === lo.camo) || CAMOS[0], op = OPERATORS.find((o) => o.id === pr.skin.op) || OPERATORS[0];
  const labels = mode === 'classic' ? ['Primary', 'Sidearm'] : ['Weapon 1', 'Weapon 2', 'Weapon 3'];
  const tabs = [...labels.slice(0, nGuns).map((l, i) => ['g' + i, l, WEAPONS[guns[i]].name]), ['nade', 'Grenade', NADES[lo.grenade].name], ['equip', 'Equipment', EQUIPMENT[lo.equip].name],
    ['vest', 'Vest', VESTS[lo.vest].name], ['belt', 'Belt', BELTS[lo.belt].name], ['op', 'Operator', op.name], ['camo', 'Camo', camo.name]];
  if (ATTACH_OK(guns[0])) tabs.splice(nGuns, 0, ['att', 'Attachments', ((lo.att || {})[guns[0]] || []).map((a) => ATTACH[a].name).join(' + ') || 'None']);
  if (!tabs.some((t) => t[0] === loTab)) loTab = 'g0';
  $('slotDesc').classList.toggle('hidden', loTab[0] !== 'g'); // it is about the guns: over Operator, Vest and the rest it said nothing useful
  $('loTabs').innerHTML = tabs.map(([i, l, v]) => `<button type="button" role="tab" aria-selected="${i === loTab}" class="${i === loTab ? 'sel' : ''}" data-t="${i}"><b>${l}</b><small>${esc(v)}</small></button>`).join('');
  $('loTabs').querySelectorAll('button').forEach((bt) => bt.addEventListener('click', () => { loTab = bt.dataset.t; refreshLoadout(); }));
  const pick = (cards, onPick) => { $('loRow').innerHTML = cards.join(''); $('loRow').querySelectorAll('button').forEach((bt) => markSel(bt, bt.classList.contains('sel'))); $('loRow').querySelectorAll('button:not([disabled])').forEach((bt) => bt.addEventListener('click', () => { onPick(bt.dataset.v); saveProfile(); refreshLoadout(); })); };
  const gearCard = (k, d, sel, ico) => `<button type="button" class="lo-card ${sel ? 'sel' : ''}" data-v="${k}">${icon(ico || k)}<b>${esc(d.name)}</b><small>${esc(hud.phoneText(d.desc))}</small></button>`;
  $('loOpExtra').classList.toggle('hidden', loTab !== 'op');
  // Gun stats W1 (Brian, 2026-11-15): gun tiles show picture, name and type; the picked gun's 5 stats sit once in a bar above them.
  const gunTab = loTab[0] === 'g';
  document.querySelector('#loadout .lo-mid').classList.toggle('guns', gunTab);
  $('loStats').classList.toggle('hidden', !gunTab);
  if (gunTab) {
    const i = +loTab[1], pool = mode === 'classic' ? (i === 0 ? PRIMARIES : SECONDARIES) : ALL_GUNS, cw = WEAPONS[guns[i]];
    $('loDetail').textContent = cw.desc;
    $('loStats').innerHTML = `<div class="ls-name"><b>${cw.name}</b><small>${cw.cls}</small></div>${statBars(cw)}<p class="ls-desc">${esc(cw.desc)}</p>`;
    pick(pool.map((id) => { const w = WEAPONS[id]; return `<button type="button" class="lo-card ${guns[i] === id ? 'sel' : ''}" data-v="${id}" title="${esc(w.desc)}"><img alt="" data-gun="${id}" src="${gunThumb(id)}"><b>${w.name}</b><small>${w.cls}</small></button>`; }), (id) => {
      if (mode !== 'classic') guns.forEach((g, j) => { lo[keys[j]] = g; }); // a pick keeps the other slots as shown
      const other = guns.indexOf(id); if (other >= 0 && other !== i) lo[keys[other]] = guns[i]; lo[keys[i]] = id;
    });
  } else if (loTab === 'att') {
    const id = guns[0], w = WEAPONS[id]; lo.att = lo.att || {}; const cur = lo.att[id] || [];
    $('loDetail').textContent = `Up to two for your ${w.name}. ${input.touch ? 'Tap' : 'Click'} to fit or remove.`;
    pick(Object.entries(ATTACH).map(([k, a]) => { const no = a.no(w), on = cur.includes(k); return `<button type="button" class="lo-card ${on ? 'sel' : ''}" data-v="${k}" ${no ? 'disabled' : ''} title="${esc(a.desc)}"><b>${a.name}</b><small>${no ? 'Not for this gun' : esc(a.desc)}</small></button>`; }),
      (k) => { const l = (lo.att[id] || []).slice(), i = l.indexOf(k); if (i >= 0) l.splice(i, 1); else { l.push(k); if (l.length > 2) l.shift(); } lo.att[id] = l; });
  } else if (loTab === 'nade') { $('loDetail').textContent = input.touch ? 'The Grenade button throws it (hold to cook a frag). Free for now.' : hud.keyText('{grenade} throws it (hold to cook a frag). Free for now.'); pick(Object.entries(NADES).map(([k, d]) => gearCard(k, d, lo.grenade === k)), (v) => { lo.grenade = v; }); }
  else if (loTab === 'equip') { $('loDetail').textContent = `${input.touch ? 'The Equip button' : keyName('equip')} sets it down where you look.`; pick(Object.entries(EQUIPMENT).map(([k, d]) => gearCard(k, d, lo.equip === k)), (v) => { lo.equip = v; }); }
  else if (loTab === 'vest') { $('loDetail').textContent = 'Armour against speed.'; pick(Object.entries(VESTS).map(([k, d]) => gearCard(k, d, lo.vest === k)), (v) => { lo.vest = v; }); }
  else if (loTab === 'belt') { $('loDetail').textContent = 'One perk carried on the belt.'; pick(Object.entries(BELTS).map(([k, d]) => gearCard(k, d, lo.belt === k, k === 'none' ? 'b-none' : k)), (v) => { lo.belt = v; }); }
  else if (loTab === 'op') {
    $('loDetail').textContent = 'Your operator and look (what other players see). More uniforms, patterns and helmets unlock as you rank up.';
    pick(OPERATORS.map((o) => `<button type="button" class="lo-card ${o.id === op.id ? 'sel' : ''}" data-v="${o.id}"><svg class="ico" viewBox="0 0 80 64"><circle cx="40" cy="26" r="14" fill="#${o.skin.toString(16).padStart(6, '0')}"/><path d="M26 22 a14 14 0 0 1 28 0 z" fill="#4a5340"/>${o.hairStyle === 'pony' ? `<path d="M52 28 q8 10 2 22" stroke="#${o.hair.toString(16).padStart(6, '0')}" stroke-width="6" fill="none"/>` : o.hairStyle === 'bun' ? `<circle cx="54" cy="24" r="6" fill="#${o.hair.toString(16).padStart(6, '0')}"/>` : ''}${o.beard ? `<path d="M30 30 q10 12 20 0 v4 q-10 10 -20 0 z" fill="#${o.hair.toString(16).padStart(6, '0')}"/>` : ''}<rect x="22" y="42" width="36" height="18" rx="6" fill="#5f6a52"/></svg><b>${o.name}</b><small>${o.face === 'wrap' ? 'Face scarf' : 'Open face'}</small></button>`), (v) => { pr.skin.op = v; cb.onSkin && cb.onSkin(pr.skin); });
    fillSkins();
  } else {
    $('loDetail').textContent = 'Finishes for your guns. New ones unlock as you rank up.';
    pick(CAMOS.map((c) => { const locked = rank < c.rank; return `<button type="button" class="lo-card ${lo.camo === c.id ? 'sel' : ''}" data-v="${c.id}" ${locked ? 'disabled' : ''} title="${locked ? 'Unlocks at ' + esc(RANKS[c.rank].name) : esc(c.name)}"><i class="camo-sw" style="${camoStyle(c)}"></i><b>${esc(c.name)}</b><small>${locked ? '🔒 ' + esc(RANKS[c.rank].name) : 'Unlocked'}</small></button>`; }), (v) => { lo.camo = v; cb.onCamo(v); });
  }
  const gi = loTab[0] === 'g' ? +loTab[1] : 0;
  showPreview($('loPreview'), { ...skinLook(pr.skin), accent: 0x7a6a48, weapon: guns[gi], vest: lo.vest, belt: lo.belt });
  $('loSummary').textContent = `${guns.map((g) => WEAPONS[g].name).join(' · ')} · ${NADES[lo.grenade].name} · ${EQUIPMENT[lo.equip].name} · ${VESTS[lo.vest].name} · ${BELTS[lo.belt].name}`;
});
// uniform / pattern / helmet pickers (operator tab), locked until the listed rank
function fillSkins() {
  const sk = G.profile.skin, rank = rankFor(G.profile.xp);
  const fill = (id, list, cur) => { $(id).innerHTML = list.map((e) => { const lock = e[e.length - 1] > rank; return `<option value="${e[0]}"${e[0] === cur ? ' selected' : ''}${lock ? ' disabled' : ''}>${esc(e[1])}${lock ? ' · ' + esc(RANKS[e[e.length - 1]].name) : ''}</option>`; }).join(''); };
  for (const [k, list] of [['uniform', SKINS.uniform], ['pattern', SKINS.pattern], ['helmet', SKINS.helmet]]) { const e = list.find((x) => x[0] === sk[k]); if (!e || e[e.length - 1] > rank) sk[k] = list[0][0]; }
  fill('mpSkinU', SKINS.uniform, sk.uniform); fill('mpSkinP', SKINS.pattern, sk.pattern); fill('mpSkinH', SKINS.helmet, sk.helmet);
}
// ---------- killstreaks ----------
export const streakHow = (s) => hud.howText(s.how);
const refreshStreaks = keepFocus(() => {
  const st = G.profile.streaks, picks = st.picks;
  $('streakCards').innerHTML = `<p class="small-note">Pick three (${picks.length}/3). Kill counts are yours to tune; in multiplayer the host's counts apply to everyone.</p>` + [...STREAKS].sort((a, b) => (st.kills[a.id] ?? a.kills) - (st.kills[b.id] ?? b.kills)).map((s) => { const on = picks.includes(s.id), k = st.kills[s.id] ?? s.kills;
    return `<div class="streak-card ${on ? 'on' : ''}"><div class="sk-kills"><button type="button" class="sk-step" data-k="${s.id}" data-d="-1" aria-label="Fewer kills: ${esc(s.name)}">−</button><b role="img" aria-label="${k} kills">${k}</b><button type="button" class="sk-step" data-k="${s.id}" data-d="1" aria-label="More kills: ${esc(s.name)}">+</button></div><h3>${esc(s.name)}</h3><p>${esc(streakHow(s))}</p><button type="button" class="sk-pick ${on ? 'on' : ''}" aria-pressed="${on}" data-p="${s.id}" aria-label="${on ? 'Equipped' : 'Equip'}: ${esc(s.name)}">${on ? 'Equipped' : 'Equip'}</button></div>`; }).join('');
  $('streakCards').querySelectorAll('.sk-step').forEach((b) => b.addEventListener('click', () => { const id = b.dataset.k, def = STREAKS.find((s) => s.id === id); st.kills[id] = Math.max(2, Math.min(30, (st.kills[id] ?? def.kills) + Number(b.dataset.d))); saveProfile(); refreshStreaks(); }));
  $('streakCards').querySelectorAll('.sk-pick').forEach((b) => b.addEventListener('click', () => { const id = b.dataset.p, i = picks.indexOf(id); if (i >= 0) { if (picks.length > 1) picks.splice(i, 1); } else { if (picks.length >= 3) picks.shift(); picks.push(id); } saveProfile(); refreshStreaks(); }));
  $('streakRules').innerHTML = STREAK_RULES.map((r) => `<li>${esc(r)}</li>`).join('');
});
// Controls page: your own keys and killstreaks (it always showed the default keys and "3, 5, 7"). In a match the counts are
// the match's (the host's in multiplayer).
function refreshControls() {
  document.querySelectorAll('#controls kbd[data-k]').forEach((k) => { k.textContent = k.dataset.k.split(' ').map((a) => codeName(binding(a))).join(' '); });
  const kills = (s) => (G.state === 'paused' || G.netPaused ? killsFor(s.id) : G.profile.streaks.kills[s.id] ?? s.kills);
  const mine = myPicks().map((id) => STREAKS.find((s) => s.id === id)).sort((a, b) => kills(a) - kills(b));
  const name = (s) => (s.name[0] + s.name.slice(1).toLowerCase()).replace(/uav/i, 'UAV');
  $('ctrlStreaks').textContent = 'Killstreaks: ' + mine.map((s, i) => `${name(s)} at ${kills(s)}${i ? '' : ' kills'}`).join(', ') + '.';
}
function streakSummary() {
  const st = G.profile.streaks;
  return `<div class="sk-summary"><span class="flabel">Killstreaks</span>${st.picks.map((id) => STREAKS.find((s) => s.id === id)).filter(Boolean).map((s) => `<span title="${esc(s.desc)}"><b>${st.kills[s.id] ?? s.kills}</b> ${esc(s.name)}</span>`).join('')}</div>`;
}

// prematch = shown after Deploy, before the match loads
// back = the screen Done returns to (Brian, 2026-11-19: Loadout button in the multiplayer lobby returns there)
let loReturn = 'menu';
export function showLoadout(isPrematch, tab, back) {
  prematch = !!isPrematch; if (tab) loTab = tab; loReturn = back || 'menu';
  const L = G.profile.lobby;
  $('loTitle').textContent = prematch ? 'Choose your loadout' : 'Loadout';
  $('loLede').textContent = prematch ? `${MODES[L.mode].name} on ${MAP_LIST.find((m) => m.id === L.map).name}. Pick a preset, then deploy.` : 'Three saved presets. Pick one, set it up, and it’s remembered.';
  $('loadoutDone').textContent = prematch ? 'Deploy' : 'Done';
  $('loadoutBack').classList.toggle('hidden', !prematch);
  $('streakSummary').innerHTML = streakSummary();
  refreshLoadout(); open('loadout');
}

// ---------- settings ----------
const SLIDERS = [
  ['sens', 'Mouse sensitivity', 0.2, 3, 0.05, (v) => v.toFixed(2), false, 'mouse'],
  ['adsSens', 'Aim-down-sights sensitivity', 0.3, 1.5, 0.05, (v) => Math.round(v * 100) + '%'],
  ['fov', 'Field of view', 60, 95, 1, (v) => v + '°'],
  ['volume', 'Volume', 0, 1, 0.05, (v) => Math.round(v * 100) + '%', false, 'sound'],
  ['music', 'Music volume (menus only)', 0, 1, 0.05, (v) => Math.round(v * 100) + '%', false, 'sound'],
  ['touchSens', 'Touch look speed', 0.5, 4, 0.05, (v) => v.toFixed(2), true],
];
// Settings tabs (Settings A, Brian 2026-11-15). Key bindings is a mouse/keyboard tab, so touch screens fall back to Controls.
let setTab = 'controls';
function showSetTab(t = setTab) {
  if (t === 'keys' && document.body.classList.contains('touch')) t = 'controls';
  setTab = t;
  document.querySelectorAll('#setTabs button').forEach((b) => { const on = b.dataset.tab === t; b.classList.toggle('sel', on); b.setAttribute('aria-selected', String(on)); });
  document.querySelectorAll('#settings .set-page').forEach((p) => p.classList.toggle('hidden', p.dataset.page !== t));
  const body = document.querySelector('#settings .pbody'); if (body) body.scrollTop = 0;
}
const CROSS = ['#eaf2e4', '#7dff9a', '#ffd34d', '#5fd0ff', '#ff6b6b'];
// DR-E3: while a slider or tick box is in use only the preview and the code are redrawn; rebuilding the rows threw away
// the slider under the thumb after its first step
function paintXh() {
  const s = G.profile.settings, clone = $('xhClone');
  if (!clone.firstChild) clone.innerHTML = '<i class="l"></i><i class="r"></i><i class="t"></i><i class="b"></i><b></b>';
  clone.style.setProperty('--ch', s.crosshair); hud.applyCrosshair(clone); hud.applyCrosshair();
  clone.querySelectorAll('i, b').forEach((e) => { e.style.background = s.crosshair; });
  if (document.activeElement !== $('xhCode')) $('xhCode').value = hud.crosshairCode();
}
function refreshXh() {
  const x = G.profile.settings.xh;
  $('xhRows').innerHTML = [['len', 'Length', 2, 20], ['thick', 'Thickness', 1, 6], ['gap', 'Gap', -4, 16]].map(([k, l, a, b]) => `<label class="xrow"><span>${l}</span><input type="range" data-k="${k}" min="${a}" max="${b}" step="1" value="${x[k]}"><output>${x[k]}</output></label>`).join('');
  $('xhChk').innerHTML = [['dot', 'Centre dot'], ['outline', 'Outline'], ['dyn', 'Opens with spread']].map(([k, l]) => `<label class="toggle"><input type="checkbox" data-k="${k}" ${x[k] ? 'checked' : ''}><span>${l}</span></label>`).join('');
  $('xhRows').querySelectorAll('input').forEach((i) => i.addEventListener('input', () => { x[i.dataset.k] = +i.value; i.nextElementSibling.textContent = i.value; saveProfile(); paintXh(); }));
  $('xhChk').querySelectorAll('input').forEach((i) => i.addEventListener('change', () => { x[i.dataset.k] = i.checked; saveProfile(); paintXh(); }));
  paintXh();
}
const refreshSettings = keepFocus(() => {
  input.capture = null; // DR-E16: the key list is drawn new, so it no longer waits for a key
  const s = G.profile.settings;
  const tOk = touchCapable() || s.touch !== 'auto'; // touch settings: only on touch screens (or when switched on by hand)
  const SL = SLIDERS.filter((r) => !r[6] || tOk);
  // Settings A (2026-11-15): control sliders in the left column of "Controls & sound", sound sliders on the right.
  const sl = ([k, label, mn, mx, st, f, , kind]) => `<label class="slider${kind === 'mouse' ? ' mouse-only' : ''}"><span>${label}<output id="out_${k}">${f(s[k])}</output></span><input type="range" id="set_${k}" min="${mn}" max="${mx}" step="${st}" value="${s[k]}"></label>`;
  $('sliders').innerHTML = SL.filter((r) => r[7] !== 'sound').map(sl).join('');
  $('soundSliders').innerHTML = SL.filter((r) => r[7] === 'sound').map(sl).join('');
  for (const [k, , , , , f] of SL) $('set_' + k).addEventListener('input', (e) => { s[k] = Number(e.target.value); $('out_' + k).textContent = f(s[k]); cb.onSetting(k); saveProfile(); });
  const TOG = [['invertY', 'Invert vertical look'], ['killcam', 'Kill cam after death'], ['scopeToggle', 'Right-click toggles aim'], ['wheelSwitch', 'Mouse wheel switches weapons'], ['showFps', 'Performance readout (fps, ms, draws)'],
    ['autoRes', 'Auto resolution (only if fps drops)', 1], ['lowMenus', 'Low-power menus (30 fps, no shadow redraw)', 1], ['shadowFull', 'Shadows every frame (Max)', 1], ['previewSmooth', 'Smooth loadout preview (60 fps)', 1],
    ...(tOk ? [['aimAssist', 'Aim assist: turning slows over an enemy'], ['autoFire', 'Auto-fire when the crosshair is on an enemy'], ['tapFire', 'Tap to fire (quick tap where you turn)'], ['dblFire', 'Double tap to fire'], ['sniperAuto', 'Sniper auto-fire (also through a scope)']] : [])];
  const getT = (k) => k === 'shadowFull' ? s.shadowRate === 'full' : k === 'previewSmooth' ? s.previewFps === 60 : !!s[k];
  const MOUSE = ['scopeToggle', 'wheelSwitch'], HUD = ['killcam', 'showFps'];
  const tg = ([k, l]) => `<label class="toggle${MOUSE.includes(k) ? ' mouse-only' : ''}"><input type="checkbox" id="set_${k}" ${getT(k) ? 'checked' : ''}><span>${l}</span></label>`;
  $('toggles').innerHTML = TOG.filter((t) => !t[2] && !HUD.includes(t[0])).map(tg).join('');
  $('gfxToggles').innerHTML = TOG.filter((t) => t[2]).map(tg).join('');
  $('hudToggles').innerHTML = TOG.filter((t) => HUD.includes(t[0])).map(tg).join('');
  showSetTab();
  for (const [k, , gfx] of TOG) $('set_' + k).addEventListener('change', (e) => {
    const v = e.target.checked;
    if (k === 'shadowFull') s.shadowRate = v ? 'full' : 'half'; else if (k === 'previewSmooth') s.previewFps = v ? 60 : 30; else s[k] = v;
    if (gfx) s.quality = detectQuality(s); cb.onSetting(k); saveProfile(); if (gfx) refreshSettings();
  });
  const gfx = (k, v) => { s[k] = v; s.quality = detectQuality(s); cb.onSetting(k); saveProfile(); refreshSettings(); };
  seg($('qualSel'), [{ v: 'battery', html: 'Battery saver' }, { v: 'balanced', html: 'Balanced' }, { v: 'max', html: 'Max quality' }, { v: 'custom', html: 'Custom' }], s.quality, (v) => {
    if (v === 'custom') { refreshSettings(); return; }
    applyQuality(s, v); cb.onSetting('quality'); saveProfile(); refreshSettings();
  });
  $('qualHint').textContent = { battery: '· coolest, longest battery', balanced: '· recommended', max: '· sharpest, most heat', custom: '· your own mix' }[s.quality] || '';
  seg($('pixSel'), [{ v: 1, html: '1×' }, { v: 1.25, html: '1.25' }, { v: 1.5, html: '1.5' }, { v: 2, html: '2×' }], s.pixelMax, (v) => gfx('pixelMax', Number(v)));
  seg($('shadowSel'), [{ v: 'off', html: 'Off' }, { v: 'low', html: 'Low' }, { v: 'high', html: 'High' }], s.shadowQ, (v) => gfx('shadowQ', v));
  seg($('partSel'), [{ v: 'reduced', html: 'Reduced' }, { v: 'full', html: 'Full' }], s.particles, (v) => gfx('particles', v));
  $('touchField').classList.toggle('hidden', !tOk);
  seg($('touchSel'), [{ v: 'auto', html: 'Auto' }, { v: 'on', html: 'On' }, { v: 'off', html: 'Off' }], s.touch, (v) => { s.touch = v; cb.onSetting('touch'); saveProfile(); refreshSettings(); });
  seg($('namesSel'), [{ v: 'real', html: 'Real' }, { v: 'fictional', html: 'Fictional' }], s.names, (v) => { s.names = v; cb.onSetting('names'); saveProfile(); });
  seg($('setSlotSel'), slotItems(false), s.slots, (v) => { if (!pickSlots(v, false)) { /* locked */ } refreshSettings(); });
  seg($('scaleSel'), [{ v: 0.6, html: 'Low' }, { v: 0.8, html: 'Med' }, { v: 1, html: 'Full' }], s.renderScale, (v) => gfx('renderScale', Number(v)));
  seg($('fpsSel'), [{ v: 0, html: 'Display' }, { v: 30, html: '30' }, { v: 60, html: '60' }, { v: 120, html: '120' }, { v: 144, html: '144' }], s.fpsCap || 0, (v) => gfx('fpsCap', Number(v)));
  refreshXh();
  $('crossSel').innerHTML = CROSS.map((c) => `<button type="button" class="${s.crosshair === c ? 'sel' : ''}" aria-pressed="${s.crosshair === c}" data-v="${c}" style="--c:${c}" aria-label="Crosshair colour ${c}"></button>`).join('');
  $('crossSel').querySelectorAll('button').forEach((bt) => bt.addEventListener('click', () => { s.crosshair = bt.dataset.v; cb.onSetting('crosshair'); saveProfile(); refreshSettings(); }));
  const label = (a) => hud.keyText(KEY_LABELS[a]);
  $('binds').innerHTML = Object.keys(DEFAULT_KEYS).map((a) => `<div class="bind"><span>${esc(label(a))}</span><button type="button" data-a="${a}" aria-label="${esc(label(a))}: ${esc(codeName(s.keys[a]))}">${esc(codeName(s.keys[a]))}</button></div>`).join('');
  $('binds').querySelectorAll('button').forEach((bt) => bt.addEventListener('click', () => {
    bt.textContent = 'Press a key…'; bt.setAttribute('aria-label', label(bt.dataset.a) + ': press a key'); bt.classList.add('listening');
    input.capture = (code) => {
      input.capture = null;
      if (code !== 'Escape') {
        const a = bt.dataset.a, prev = s.keys[a];
        for (const k of Object.keys(s.keys)) if (k !== a && s.keys[k] === code) s.keys[k] = prev; // swap on conflict
        s.keys[a] = code; saveProfile();
      }
      refreshSettings();
    };
  }));
  hud.refreshKeyTexts();
  $('ctrlWarn').classList.toggle('hidden', !Object.values(s.keys).some((c) => c.startsWith('Control')));
});

// ---------- career ----------
function refreshCareer() {
  const pr = G.profile, c = pr.career, rp = rankProgress(pr.xp);
  const kd = (c.kills / Math.max(1, c.deaths)).toFixed(2), acc = c.shots ? Math.round(c.hits / c.shots * 100) + '%' : '—';
  const hrs = c.seconds >= 3600 ? `${Math.floor(c.seconds / 3600)}h ${Math.floor(c.seconds % 3600 / 60)}m` : `${Math.floor(c.seconds / 60)}m`;
  const tiles = [['Total XP', pr.xp.toLocaleString()], ['Matches', c.matches], ['Wins', c.wins], ['Kills', c.kills], ['Deaths', c.deaths], ['K/D', kd],
    ['Headshots', c.headshots], ['Accuracy', acc], ['Best streak', c.bestStreak], ['Knife kills', c.knifeKills], ['Grenade kills', c.grenadeKills], ['Time played', hrs],
    ['Best FFA', pr.best.ffa + ' kills'], ['Best TDM', pr.best.tdm + ' kills'], ['Best survival', Math.max(...Object.values(pr.best.survival)).toLocaleString() + ' pts'], ['Furthest wave', pr.best.wave]];
  $('careerStats').innerHTML = tiles.map(([k, v]) => `<div class="tile"><small>${k}</small><b>${v}</b></div>`).join('');
  $('rankLadder').innerHTML = RANKS.map((r) => `<div class="rung ${r.i === rp.rank ? 'cur' : r.i < rp.rank ? 'done' : ''}">${badgeSVG(r.i, 30)}<span>${esc(r.name)}</span><small>${r.xp.toLocaleString()} XP</small></div>`).join('');
  { const md = G.profile.career.medals || {}; $('rankLadder').insertAdjacentHTML('afterbegin', '<div class="medal-case"><span class="flabel">Medal case</span><div>' + Object.entries(MEDALS).map(([k, n]) => `<span class="medal ${md[k] ? '' : 'none'}"><b>${md[k] || 0}</b>${esc(n)}</span>`).join('') + '</div></div>'); }
  // centre the current rank inside the ladder list only (scrollIntoView also scrolled the whole phone panel, hiding Back)
  setTimeout(() => { const lad = $('rankLadder'), cur = lad.querySelector('.cur'); if (cur) lad.scrollTop += cur.getBoundingClientRect().top - lad.getBoundingClientRect().top - (lad.clientHeight - cur.offsetHeight) / 2; }, 0);
}

// ---------- end of match ----------
export function showEnd(r) {
  stinger(r.result);
  setTimeout(() => { if (G.state === 'ended') setScene('end'); }, 2600);
  const mp = G.mp;
  $('endMenu').textContent = mp ? 'Back to lobby' : 'Main menu';
  $('again').textContent = mp && !mp.host ? 'Waiting for host…' : 'Play again'; $('again').disabled = !!(mp && !mp.host);
  const P = G.player, m = G.match, st = m.stats;
  $('endTitle').textContent = r.title;
  $('end').dataset.result = r.result;
  $('endDetail').textContent = r.detail;
  // MVP: most kills (deaths break ties); co-op modes rank the people only
  const coopM = r.mode === 'survival' || r.mode === 'zombies', pool = G.units.filter((u) => (coopM ? u.isPlayer || u.remote || (u.proxy && u.human) : !u.zombie && !u.dummy) && (u.kills || 0) > 0);
  const best = pool.sort((a, b) => (b.kills - b.deaths * 0.5) - (a.kills - a.deaths * 0.5) || b.kills - a.kills)[0];
  $('endMvp').classList.toggle('hidden', !best || r.mode === 'range' || r.mode === 'sandbox');
  if (best) $('endMvp').innerHTML = `<b>${coopM ? 'TOP PLAYER' : 'MVP'}</b>${esc(best.isPlayer ? (G.mp ? G.mp.name || 'YOU' : 'YOU') : best.name)} · ${best.kills} kill${best.kills === 1 ? '' : 's'} · ${best.deaths} death${best.deaths === 1 ? '' : 's'}${best.isPlayer && G.mp && G.mp.name ? ' · that’s you' : ''}`;
  const acc = st.shots ? Math.round(st.hits / st.shots * 100) + '%' : '—';
  const tiles = r.mode === 'zombies'
    ? [['Round', m.round], ['Points', m.points.toLocaleString()], ['Kills', P.kills], ['Accuracy', acc], ['Headshots', st.headHits], ['Downs', P.deaths]]
    : r.mode === 'survival'
    ? [['Wave', r.wave], ['Points', r.points.toLocaleString()], ['Kills', P.kills], ['Accuracy', acc], ['Headshots', st.headHits], ['Best streak', P.bestStreak]]
    : [['Kills', P.kills], ['Deaths', P.deaths], ['K/D', (P.kills / Math.max(1, P.deaths)).toFixed(2)], ['Assists', P.assists], ['Accuracy', acc], ['Best streak', P.bestStreak]];
  $('endStats').innerHTML = tiles.map(([k, v]) => `<div class="tile"><small>${k}</small><b>${v}</b></div>`).join('');
  const row = (u) => `<tr class="${u === P ? 'me' : ''}"><td>${esc(u.name)}</td><td>${u.kills}</td><td>${u.deaths}</td><td>${u.assists}</td></tr>`;
  const head = '<tr><th>Operator</th><th>K</th><th>D</th><th>A</th></tr>';
  // the board for every mode: two team tables (team modes; Infection: survivors vs infected), the people (co-op), or everyone
  const coopB = r.mode === 'survival' || r.mode === 'zombies' || r.mode === 'range';
  if (m && m.teams) {
    const names = (m.hook && m.hook.teamNames) || TEAMS.map((t) => t.name), inf = r.mode === 'infection';
    $('endBoard').innerHTML = [0, 1].map((t) => { const us = G.units.filter((u) => u.team === t && !u.dummy); return `<div class="board-team t${hud.sideOf(t)}"><div class="bt-name">${esc(names[t] && names[t].name ? names[t].name : names[t] || '')}<b>${inf ? us.length : r.teamScores[t]}</b></div><table>${head}${us.sort((a, b) => b.kills - a.kills || a.deaths - b.deaths).map(row).join('')}</table></div>`; }).join('');
  } else if (coopB) $('endBoard').innerHTML = `<table>${head}${G.units.filter((u) => u.isPlayer || u.remote || u.human).sort((a, b) => b.kills - a.kills).map(row).join('')}</table>`;
  else $('endBoard').innerHTML = `<table>${head}${r.standings.filter((u) => !u.dummy).map(row).join('')}</table>`;
  $('endBoard').classList.toggle('teams', !!(m && m.teams)); // E1: the two teams side by side
  const s = r.summary;
  $('xpLines').innerHTML = s.lines.map((l) => `<div><span>${esc(l.label)}${l.count > 1 ? ` ×${l.count}` : ''}</span><b>+${l.xp.toLocaleString()}</b></div>`).join('') + `<div class="total"><span>Total</span><b>+${s.total.toLocaleString()} XP</b></div>`;
  $('newBest').classList.toggle('hidden', !s.newBest);
  const before = rankProgress(s.xpBefore), after = rankProgress(s.xpAfter);
  $('endRank').innerHTML = `${badgeSVG(after.rank, 46)}<div class="rp-text"><b>${esc(after.name)}</b><div class="rp-bar"><i id="endBar" style="width:${(before.rank === after.rank ? before.pct : 0) * 100}%"></i></div><small>${after.rank > before.rank ? `Promoted from ${esc(before.name)}` : after.next ? `${(after.span - after.into).toLocaleString()} XP to ${esc(after.next)}` : 'Highest rank reached'}</small></div><span class="rp-xp">+${s.total.toLocaleString()} XP</span>`;
  showScreen('end');
  requestAnimationFrame(() => setTimeout(() => { const bar = $('endBar'); if (bar) bar.style.width = (after.pct * 100).toFixed(1) + '%'; }, 120));
}

// ---------- sandbox weapon menu ----------
export const showArmory = keepFocus(() => {
  const P = G.player, cur = P.weapons, isRange = G.match && G.match.mode === 'range';
  $('armTitle').textContent = isRange ? 'Range rack' : 'Weapon menu';
  $('armLede').textContent = input.touch
    ? (isRange ? 'Tick as many guns as you like: you carry all of them here. Tap your gun at the bottom of the screen to switch.' : 'Sandbox only. Pick anything; it stays with you when you respawn.')
    : isRange ? hud.keyText('Tick as many guns as you like: you carry all of them here. Switch with 1–9 or {swap} (or the mouse wheel, if it’s on in Settings). {armory} or Esc closes.') : hud.keyText('Sandbox only. Pick anything; it stays with you when you respawn. Press {armory} or Esc to close.');
  if (isRange) {
    const rk = G.profile.rangeRack || [], rb = (id) => `<button type="button" data-r="${id}" class="${rk.includes(id) ? 'sel' : ''}" aria-pressed="${rk.includes(id)}"><b>${rk.includes(id) ? (rk.indexOf(id) + 1) + ' · ' : ''}${WEAPONS[id].name}</b><small>${WEAPONS[id].cls}</small>${statBars(WEAPONS[id], true)}</button>`;
    $('armPrimary').innerHTML = ALL_PRIMARIES.map(rb).join(''); $('armSecondary').innerHTML = SECONDARIES.map(rb).join('');
    $('armExtras').innerHTML = '<button type="button" data-r="all"><b>ALL GUNS</b><small>Carry every gun</small></button><button type="button" data-r="none"><b>CLEAR</b><small>Back to your loadout</small></button><button type="button" data-a="refill"><b>REFILL AMMO</b><small>Full ammo and three grenades</small></button><button type="button" data-a="close"><b>DONE</b><small>Back to the range</small></button>'
      + `<button type="button" data-a="drill:flick"><b>FLICK DRILL</b><small>30 s · best ${G.profile.best.flick || 0} hits</small></button><button type="button" data-a="drill:track"><b>TRACKING DRILL</b><small>30 s · best ${G.profile.best.track || 0} damage</small></button>`;
    $('armExtrasH').textContent = 'Rack';
    document.querySelectorAll('#armory .arm-grid button').forEach((bt) => bt.addEventListener('click', () => cb.onArmory(bt.dataset.r ? { rack: bt.dataset.r } : { action: bt.dataset.a })));
    showScreen('armory'); return;
  }
  $('armExtrasH').textContent = 'Killstreaks and supplies';
  const btn = (id) => `<button type="button" data-w="${id}" class="${cur.includes(id) ? 'sel' : ''}" aria-pressed="${cur.includes(id)}"><b>${WEAPONS[id].name}</b><small>${WEAPONS[id].cls}</small>${statBars(WEAPONS[id], true)}</button>`;
  $('armPrimary').innerHTML = ALL_PRIMARIES.map(btn).join('');
  $('armSecondary').innerHTML = SECONDARIES.map(btn).join('');
  $('armExtras').innerHTML = STREAKS.map((s) => `<button type="button" data-a="${s.id}"><b>${s.name}</b><small>${esc(s.desc)}</small></button>`).join('')
    + '<button type="button" data-a="refill"><b>REFILL AMMO</b><small>Full ammo and three grenades</small></button><button type="button" data-a="heal"><b>FULL HEALTH</b><small>Back to 100</small></button>';
  document.querySelectorAll('#armory .arm-grid button').forEach((bt) => bt.addEventListener('click', () => cb.onArmory(bt.dataset.w ? { weapon: bt.dataset.w } : { action: bt.dataset.a })));
  showScreen('armory');
});

// ---------- pause ----------
// Second look, point 3 (2026-12): the buttons that throw a match away ask once ("Tap again to ..."); the ask runs out
// after a few seconds (src/ui/confirm.js). The button ids stay the same.
const pauseConfirm = makeConfirm();
let confirmTimer = 0;
const quitLabel = () => (G.mp ? (G.mp.host ? 'End match for everyone' : 'Leave match') : 'Quit to main menu');
const againLabel = (id) => `${input.touch ? 'Tap' : 'Click'} again to ${id === 'restart' ? 'restart the match' : G.mp ? (G.mp.host ? 'end the match for everyone' : 'leave the match') : 'quit to the main menu'}`;
function pauseLabels() { $('quit').textContent = quitLabel(); $('restart').textContent = 'Restart match'; for (const id of ['quit', 'restart']) $(id).classList.remove('confirm'); }
function confirmPause(id, act) {
  clearTimeout(confirmTimer);
  if (pauseConfirm.tap(id)) { pauseLabels(); act(); return; }
  pauseLabels(); $(id).textContent = againLabel(id); $(id).classList.add('confirm');
  confirmTimer = setTimeout(() => { pauseConfirm.reset(); pauseLabels(); }, CONFIRM_MS);
}
export function showPause(lockError) {
  $('lockMsg').classList.toggle('hidden', !lockError);
  const P = G.player, canRedeploy = !!(P && P.alive && G.pausedFrom === 'playing' && !G.mp);
  // point 3: in multiplayer the match keeps running behind this menu, so the title says so instead of "Paused"
  const running = !!(G.mp && G.mp.live);
  $('pauseTitle').textContent = running ? 'Menu: the match is still running' : 'Paused';
  $('pauseTitle').classList.toggle('running', running);
  $('restart').classList.toggle('hidden', !!G.mp);
  $('warmEnd').classList.toggle('hidden', !(G.mp && G.mp.host && G.match && G.match.warmup));
  for (const id of ['edExport', 'edImport']) $(id).classList.toggle('hidden', !cb.editorOn());
  clearTimeout(confirmTimer); pauseConfirm.reset(); pauseLabels();
  $('redeploy').classList.toggle('hidden', !canRedeploy);
  // point 3: "Play without mouse lock" only after a mouse-lock problem (lockMsg explains it), not on every pause
  $('freeLook').classList.toggle('hidden', !lockError || input.freeLook);
  $('relock').classList.toggle('hidden', !input.freeLook);
  const underFire = P && G.now - P.lastHitAt < 4;
  $('redeploy').disabled = underFire;
  $('redeploy').textContent = underFire ? 'Redeploy (not while under fire)' : redeployCosts() ? 'Redeploy (costs a life)' : 'Redeploy';
  showScreen('pause');
}

export function initMenus(callbacks) {
  cb = callbacks; initFocus();
  // While you look over your loadout, the bots' walking grid is made, so the second Deploy starts at once. Not for the
  // practice range (its own map) or your own map (built new for each match).
  $('deploy').addEventListener('click', () => {
    showLoadout(true);
    const L = G.profile.lobby, open = () => G.state === 'menu' && !$('loadout').classList.contains('hidden');
    setTimeout(() => { if (open() && L.mode !== 'range' && L.map !== 'custom' && G.world && G.world.id === L.map) prepareNav(open); }, 350);
  });
  $('openLoadout').addEventListener('click', () => showLoadout(false));
  $('mpLoadout').addEventListener('click', () => showLoadout(false, 'g0', 'mp'));
  $('openOperator').addEventListener('click', () => showLoadout(false, 'op'));
  for (const [id, k] of [['mpSkinU', 'uniform'], ['mpSkinP', 'pattern'], ['mpSkinH', 'helmet']]) $(id).addEventListener('change', (e) => { G.profile.skin[k] = e.target.value; saveProfile(); cb.onSkin && cb.onSkin(G.profile.skin); refreshLoadout(); });
  $('loadoutBack').addEventListener('click', () => showScreen('menu'));
  $('openSettings').addEventListener('click', () => { refreshSettings(); open('settings', 'menu'); });
  document.querySelectorAll('#setTabs button').forEach((b) => b.addEventListener('click', () => { if (input.capture) refreshSettings(); showSetTab(b.dataset.tab); }));
  $('openCareer').addEventListener('click', () => { refreshCareer(); open('career'); });
  $('openControls').addEventListener('click', () => { refreshControls(); open('controls', 'menu'); });
  $('loadoutDone').addEventListener('click', () => {
    if (!prematch) { showScreen(loReturn); return; }
    const L = G.profile.lobby;
    cb.onDeploy({ mode: L.mode, map: L.map, difficulty: skillBand(L.skill), skill: L.skill, zdiff: L.zdiff, bots: { ...L.bots }, pickups: L.pickups, power: L.power !== false, limits: { [L.mode]: { ...(L.limits[L.mode] || {}) } }, count: L.counts[L.mode] ?? MODES[L.mode].defaultCount });
  });
  $('careerDone').addEventListener('click', () => showScreen('menu'));
  // Phone back buttons (Brian picked B, 2026-11-15): "‹ Back" at the top-left of each screen, touch screens only (CSS).
  // Each does what that screen's Done / Leave does; the loadout goes back to the menu (before a match: not Deploy).
  document.querySelectorAll('.back-top').forEach((b) => b.addEventListener('click', () => {
    const t = b.dataset.back === 'loadout' ? (prematch ? 'loadoutBack' : 'loadoutDone') : b.dataset.back;
    $(t).click();
  }));
  // export / import profile
  const saveMsg = (t, ok) => { const m = $('saveMsg'); m.textContent = t; m.className = 'save-msg ' + (ok ? 'ok' : 'err'); };
  $('exportProfile').addEventListener('click', () => {
    G.profile.backup.last = Date.now(); saveProfile();
    requestPersist(false); // PH-8: Firefox's "store data" question shows here, not at the first tap
    const txt = exportProfile(), name = 'frontline-profile-' + new Date().toISOString().slice(0, 10) + '.json';
    try { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'application/json' })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); } catch (e) { /* downloads blocked */ }
    // the download can be blocked inside an embedded page, so the text also goes to the clipboard
    const done = (c) => saveMsg(c ? `Saved ${name} and copied the profile to the clipboard.` : `Saved ${name} to your downloads.`, true);
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(() => done(true), () => done(false)); else done(false);
  });
  const doImport = (txt) => {
    const r = importProfile(txt); saveMsg(r.ok ? r.msg + ' Reloading\u2026' : r.msg, r.ok);
    if (r.ok) setTimeout(() => location.reload(), 700);
  };
  $('importProfile').addEventListener('click', () => $('importFile').click());
  $('importFile').addEventListener('change', (e) => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; if (f.size > 2e6) { saveMsg('That file is too large to be a profile.', false); return; } f.text().then(doImport); });
  $('pasteProfile').addEventListener('click', () => { $('pasteBox').classList.toggle('hidden', false); $('pasteText').focus(); });
  $('pasteGo').addEventListener('click', () => doImport($('pasteText').value));
  $('openStreaks').addEventListener('click', () => { refreshStreaks(); open('streaks'); });
  $('streaksDone').addEventListener('click', () => showScreen('menu'));
  $('settingsDone').addEventListener('click', () => showScreen(back));
  $('controlsDone').addEventListener('click', () => showScreen(back));
  $('xhEdit').addEventListener('click', () => { $('xhPop').classList.toggle('hidden'); $('xhMsg').textContent = 'Share your crosshair with the code, or paste a friend’s.'; refreshXh(); });
  $('xhX').addEventListener('click', () => $('xhPop').classList.add('hidden'));
  $('xhCopy').addEventListener('click', () => { const c = hud.crosshairCode(); $('xhCode').value = c; copyText(c).then((ok) => { $('xhMsg').textContent = ok ? 'Copied ' + c : 'Copy the code from the box.'; }); }); // DR-E23: says so only when it was
  $('xhApply').addEventListener('click', () => { const r = hud.readCrosshairCode($('xhCode').value); if (!r) { $('xhMsg').textContent = 'That isn’t a crosshair code (it looks like FX1-eaf2e4-9-2-10-7).'; return; }
    const s = G.profile.settings; s.crosshair = r.color; s.xh = r.xh; saveProfile(); cb.onSetting('crosshair'); $('xhCode').blur(); refreshSettings(); $('xhMsg').textContent = 'Crosshair applied.'; });
  $('resetSettings').addEventListener('click', () => { resetSettings(); phoneGraphics(); for (const k of ['sens', 'fov', 'volume', 'music', 'shadows', 'showFps', 'crosshair', 'renderScale', 'names', 'quality', 'scopeToggle', 'touch']) cb.onSetting(k); refreshSettings(); }); // DR-E13: the last two kept running
  $('resume').addEventListener('click', () => cb.onResume());
  $('freeLook').addEventListener('click', () => cb.onFreeLook());
  $('relock').addEventListener('click', () => { input.freeLook = false; cb.onResume(); });
  $('pauseSettings').addEventListener('click', () => { refreshSettings(); open('settings', 'pause'); });
  $('pauseControls').addEventListener('click', () => { refreshControls(); open('controls', 'pause'); });
  $('restart').addEventListener('click', () => confirmPause('restart', () => cb.onRestart()));
  $('redeploy').addEventListener('click', () => cb.onRedeploy());
  $('quit').addEventListener('click', () => confirmPause('quit', () => cb.onQuit()));
  $('warmEnd').addEventListener('click', () => cb.onEndWarmup());
  $('openEditor').addEventListener('click', () => cb.onOpenEditor());
  $('edExport').addEventListener('click', () => cb.onEditorExport()); $('edImport').addEventListener('click', () => cb.onEditorImport());
  $('again').addEventListener('click', () => cb.onRestart());
  $('armClose').addEventListener('click', () => cb.onArmory({ action: 'close' }));
  $('endMenu').addEventListener('click', () => cb.onQuit());
}

// Brian (2026-11-19): on phones the keyboard covered the name / room code / chat boxes in Multiplayer. While a menu
// text box has focus, lift its panel so the box sits just above the keyboard (visualViewport = the part still visible).
(function keyboardLift() {
  const vv = typeof window !== 'undefined' && window.visualViewport; if (!vv) return;
  let lifted = null;
  const fit = () => {
    const el = document.activeElement;
    const box = el && el.matches && el.matches('.screen input:not([type]), .screen input[type=text]') ? el : null;
    const panel = box ? box.closest('.panel') : null;
    if (lifted && lifted !== panel) { lifted.style.transform = ''; lifted = null; }
    if (!panel) return;
    panel.style.transform = '';
    const r = box.getBoundingClientRect(), bottom = vv.offsetTop + vv.height - 12, top = vv.offsetTop + 8;
    let dy = 0;
    if (r.bottom > bottom) dy = bottom - r.bottom;
    if (r.top + dy < top) dy = top - r.top;
    if (dy) { panel.style.transform = `translateY(${Math.round(dy)}px)`; lifted = panel; }
  };
  vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit);
  document.addEventListener('focusin', () => { fit(); setTimeout(fit, 350); });
  document.addEventListener('focusout', () => setTimeout(fit, 60));
})();
