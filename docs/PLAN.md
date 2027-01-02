# Frontline Squad — build plan

Resume note: attach the project zip in a new chat; work top to bottom, checking items off as they ship.
Always: commit after each item group, rebuild `dist-standalone/frontline_solo_ops.html`, test headless, republish, re-zip.
Core working rule: be token-efficient (short replies, brief reasoning, targeted file reads with grep/sed instead of whole files, batch edits in one python/sed call), and commit early and often (also mid-item when a big item is half done) so nothing is lost if a session or weekly usage limit is hit.
Test harness lives in `tests/` (see tests/README.md). Handoff prompt for a new chat: docs/archive/NEXT_CHAT_PROMPT.md.

## Done
- [x] v2.0 rebuilt game: Steel Yard + Dust Outpost, FFA/TDM/Survival, killstreaks, XP/ranks, camos, smart bots
- [x] Phase 1 Sandbox mode (rules, B weapon menu) + AK-47, M249, SPAS-12, Barrett .50, Desert Eagle, RPG-7 (sandbox only)
- [x] Phase 2 Atomic Acres (1950s test town)
- [x] Phase 3 Cascade Gorge (canyon, rail bridge + freight train, ladders, wading, bullets through thin wood)
- [x] Phase 4 explosive barrels (chain reactions, kill credit) + weapon drops (E to swap)
- [x] Graphics/audio pass (contact shading, sky reflections, clouds, detailed soldiers/guns, layered gunshots, surface footsteps)

## Next: Round A — fixes and upgrades (do these first)
- [x] A1 Stuck-in-geometry fix: per-frame depenetration (if a unit's current position is `blocked()`, push out along the shortest escape); move the Atomic Acres stairwell railing clear of the stairs; "Redeploy" button in the pause menu (respawn without a death in non-survival modes, counts as death in Survival).
- [x] A2 Fall damage: starts at ~4 m drop, lethal at ~12 m (tune by impact speed in `updateVertical`); applies to bots too; killfeed source "FALL".
- [x] A3 Weapon power: bots deal full weapon damage on Normal/Hard (Easy keeps a reduction); difficulty only changes aim, reaction, aggression. Add a "Power" stat bar (damage per shot) in loadout/weapon menu.
- [x] A4 Bullet physics and ranges (hybrid, like CA/COD with BF-style snipers):
  - Per-weapon effective range, falloff curve and hard max range by class: pistol ~30/60 m, SMG ~20/70, shotgun ~8/30 (pellets), AR ~35/150, LMG ~40/150, sniper/Barrett no falloff to 300.
  - Snipers and Barrett fire real projectiles (muzzle velocity ~600-800 m/s, gravity drop, travel time); others stay hitscan.
  - Penetration by calibre: pistol/SMG thin wood only, rifles thin wood + 1 thin wall, Barrett most cover; damage reduced per surface.
  - Tracer speed matches projectile speed; bots use the same rules.
- [x] A5 Pre-match loadout screen after Deploy: 3 saved presets (A/B/C), primary, secondary, camo, stat bars incl. Power; remembered per profile.
- [x] A6 "Weapon slots" setting (Settings and the pre-match screen), bots obey the same rule:
  - Classic (Combat Arms): primary / sidearm / knife; pickups replace the same slot type. DEFAULT.
  - Two-gun (Halo): any 2 guns + knife; pickup replaces the gun in hand.
  - Overkill: 3 guns + knife (key 4); unlocks at Sergeant rank; always available in Sandbox.
  - Controls: 1-4, mouse wheel, Q = last weapon; list them in Controls.
- [x] A7 Weapon names toggle in Settings: Real (default) / Fictional (e.g. M4A1 -> AR-4 Carbine, Barrett .50 -> Thunder .50); applies to menus, HUD, killfeed.
- [x] A8 Killstreak explanations: "Killstreaks" page in the menu, summary on the loadout screen, one-time hint the first time each is earned.
- [x] A9 Bot parity: bots sprint at player speed, climb ladders (add ladder links to the nav graph), pick up dropped weapons, earn and use killstreaks (UAV, mortar, sentry), same respawn and spawn-protection rules.
- [x] A10 Music: original procedural music (Web Audio) for menus/lobby/end screen + short match start/end stingers; NO in-match music (matches Halo MP / Combat Arms); separate Music volume slider; starts after first user click.

## Then: Phase 5 — modes
- [x] 5a Gun Game (advance weapon per kill, knife kill demotes victim) + Infection (Quarantine-style: infected are fast melee, kills convert survivors, survivors win at the timer)
- [x] 5b Capture the Flag (bots grab, escort, return flags; flag bases per map)
- [x] 5c Zombies (endless rounds, points for hits/kills, wall-buy weapons, mystery box, power-ups: Max Ammo, Insta-Kill, Double Points)

## Extra requests (added mid-Phase 6)
- [x] X1 Prone / crawl: X toggles (rebindable), height 0.65 m, eye 0.42 m, crawl 22% speed, no sprint, spread x0.55, recoil x0.7, jump or X gets up if there is headroom, ladders/vehicles cancel. tests/prone.mjs.
- [x] X2 Train cars: root cause was float error on steps exactly PHYS.step high (fixed globally in physics.blocked with +1 cm); boxcar floor lowered to one normal step, full-width floor, no boarding steps on the narrow walkway; sliding doors (E, bots open them, block movement + bullets). tests/doorways.mjs.

## Then: Phase 6 — vehicles (match setting "Vehicles: On/Off", default OFF)
- [x] 6a Drivable jeep with gunner turret (E enter/exit). DONE: Vehicles On/Off in the lobby (default Off; Gorge, FFA/TDM/Sandbox/CTF), dynamic OBB collider, chase cam, M2 gunner with overheat, roadkill, explosions, respawn 20 s.
- [x] 6b Flyable helicopter. DONE: camera-directed arcade flight (WASD, Space/C), nose gun for the pilot, right door M2 with arc, autorotation, crash damage, two helipads on Gorge plateaus.
- [x] 6c Bots use vehicles. DONE: idle bots walk to empty seats (driver first), jeep drivers follow map routes with stuck recovery and slow down for their gunner, helicopter pilots patrol a high loop and turn to engage with the nose gun, gunners track visible enemies (difficulty spread). Routes in map def `vehicleRoutes`. tests/vehbots.mjs.
- [x] 6d Placements on Cascade Gorge: 3 jeeps (both plateau bases + canyon road) and 2 helicopters (plateau pads checked for rotor clearance), bot routes. Perf with 9 bots (tests/perf.mjs): +28 draw calls, +6k triangles, no frame-time increase. A larger vehicle map was not needed; revisit if vehicles feel cramped.

## Next: Round B — quality, offline, fit (decisions made; build in order)
- [x] B1 Hit-box audit. DONE: convex props (boulders, palm trunks, well, rotated truck/bus) now use an exact convex-hull collider for bullets/LOS (`hull`, `rayOnly`) plus fitted movement-only boxes (`noRay`) via `MapBuilder.colFit`; shots confirmed to start at the camera; F9 draws colliders (cyan hull, green movement, magenta solid, blue pass); tests/hitbox.mjs audits all maps (0 bad). User reports bullets hitting rocks that aren't in the way, mostly Cascade Gorge rocks and up on the plateau tops. Add a hidden debug toggle (F9) that draws every collider as a wireframe box; compare against visible meshes on all 4 maps (Gorge first). Rebuild irregular/rotated props (rocks, boulders, cliff edges, trees, rotated crates) from several tighter AABBs so no invisible corners stick out past the visible shape. Confirm player shots start at the camera/crosshair. Add a static test: sample points inside each collider and check a visible mesh is nearby.
- [x] B2 Fully offline single HTML: inline three.js r128 into the standalone build (file grows to ~0.9 MB, approved); drop Google Fonts for a bundled or system font stack; no network requests at all. Add Export Profile (download JSON) and Import Profile (upload JSON, validated, merged) buttons in Career or Settings. Progress already saves to localStorage; note in the UI that the artifact link and a downloaded copy keep separate saves.
- [x] B3 Fit to window: no page needs scrolling at 1280×720 and above; at 1024×640 scrolling only inside one clearly scrollable list. Menus size with the viewport (clamp/vh units); loadout screen uses tabs (Primary / Sidearm / Weapon 3 / Camo) with compact cards; Deploy button always visible. Screenshot-check 1024×640, 1280×720, 1366×768, 1920×1080.
- [x] B4 After death: kill cam replays the last ~4 s from the killer's eyes (ring buffer of every unit's position/yaw/pitch/weapon/fire events, sampled ~20 Hz, interpolated), any key skips. Then free look-around: mouse turns the camera at the death spot, it can drift up to ~6 m, clipped by walls (losClear). Settings: "Kill cam" On/Off, default On. Respawn timing unchanged.
- [x] B5 Scopes: L96 and Barrett get two zoom levels (4× and 8×), toggled by mouse wheel or Z while scoped (wheel does not switch weapons while scoped). New marksman rifle: real name "Mk 14 EBR", fictional "WARDEN DMR", semi-auto, fixed 2× scope, between the ARs and the L96 (≈45 dmg, 20-round mag, rifle penetration, hitscan, falloff [50, 200, 0.75]); add to primaries, bots, Gun Game ladder (after M249), Zombies wall-buys, stat bars.
- [x] B6 Graphics: "detailed stylized" (not realistic). Soldiers built from smooth rounded/tapered parts (lathe/capsule/extruded shapes), merged into one mesh per soldier with vertex colours; helmet with rim, vest with pouches, gloves, boots, goggles/face area; better walk/run cycles, knee bend, both hands on the gun, better death falls; a cheaper model for far-away bots. Zombies (hunched, torn uniforms, sickly skin) and infected get distinct looks. Weapon models (world and first-person) get a detail pass. Lighting pass: softer shadows, contact darkening, tone/colour balance. Budget: tens of KB, load time unchanged, keep 60 fps with 12 bots.

## Then: Phase 6 vehicles (see above), then STOP and ask before Phase 7.

## Later: Phase 7 — multiplayer (DO NOT BUILD until the user approves; decisions so far)
- Goal: as seamless as possible, free (no accounts or trials), least lag possible.
- Transport: WebRTC data channels, peer to peer, host-authoritative (the host's game runs the match and bots). Snapshots ~30 Hz on an unreliable/unordered channel, events (kills, chat, purchases) on a reliable channel. Client-side prediction for your own movement and shooting feel; interpolation (~100 ms) for others; host-side lag compensation (rewind hitboxes to the shooter's time) for FFA/TDM.
- Joining (seamless first): short room code via a free public signaling broker (e.g. PeerJS cloud, library inlined so the file stays self-contained) plus Google public STUN; automatic fallback to manual copy-paste offer/answer codes if the broker is down; LAN play works offline with the manual codes. For networks that block P2P (~15–20%), recommend a free virtual LAN (Tailscale/ZeroTier); no paid TURN.
- [x] 7a built: co-op Survival + Zombies (shared lives/points), room code + manual codes, tests/mp.mjs.
- [x] 7b FFA/TDM between players (TDM: opposite teams by default, Same team option; PvP claims, team scores, drop handoff, rematch).
- [x] 7c Up to 8 players: ready-up gate, kick (lobby button or /kick), chat (lobby + T/Enter in match, host relays + rate limit), ping on scoreboard, skins (uniform/pattern/helmet by rank; TDM keeps team uniforms), TDM teams dealt by join order, unique names. tests/mp3.mjs (3 pages).
- [x] Bot settings: skill 1-10 (Recruit..Elite bands, interpolated AI), Bots may: grenades/killstreaks/snipers/vehicles/loot/tactics, No bots in MP. tests/bots.mjs.
- [x] Joiner killstreaks: host counts the joiner's streak and grants rewards (`stk`), the joiner deploys through the host (`use`, validated), mortar strikes and sentries (incl. bots' and the host's) are mirrored to every joiner with their bursts. tests/mpstreaks.mjs.
- [x] Kill cam: joiners get it (respawn time + footage of proxies + mirrored shots), killer card (weapon, headshot, distance, HP left), slow-motion final blow (0.35x, or 0.6x in short respawn windows), you highlighted red, smoothed killer view, orbit view for sentry/mortar/barrel/vehicle/roadkill kills and killers driving. tests/kcshot.mjs, mp.mjs 'joiner kill cam'.
- [x] Vehicle crews killable: bullets that hit a hull go on into the crew (jeep x0.85, heli x0.6) and the hull takes half; blasts reach crews at 55% (hull blocks LOS); jeep 560 HP, heli 680 HP, rifles x0.5 / heavy x1.2 vs hulls; hit marker on vehicle hits. M4 kills a jeep driver in ~4 shots, a pilot in ~6. tests/vehcrew.mjs.
- [x] Vehicles in multiplayer (lobby Vehicles On/Off, Gorge, FFA/TDM): host simulates; a joiner driving drives locally and streams the pose (host smooths it); others interpolate snapshot poses; seats requested from the host (`ven`/`vex`/`vsw` → `vok`), joiner hull hits claimed (`vdm`), roadkill claims, MG tracers mirrored, wreck + respawn mirrored. src/net/netveh.js, tests/mpveh.mjs.
- [x] Docs: docs/frontline_overview.png (one-page infographic, rendered from docs/overview.html), docs/ONE_PAGER.md (decisions, insights, roadmap 1-17).
- [x] Cross-network: PeerJS free TURN relay restored (was dropped by custom iceServers), optional own TURN, Direct/LAN/Relayed shown in lobby.
- Order: 7a 2-player co-op Zombies and Survival; 7b FFA and TDM with lag compensation; 7c up to 4–8 players, text chat, skins (uniform colours/patterns, helmets, unlocked by rank), ready-up lobby, kick, ping on scoreboard. Voice: optional later (push-to-talk over WebRTC); Discord is fine.
- Note: may not work inside the claude.ai artifact preview; must work in the downloaded HTML.

## Rev 3 (approved; build in order 3a → 3f; defaults from the planning chat)
- [x] 3a-1: weapon slots Standard (pickups replace the gun in hand; Two-gun removed) + Overkill; scope Hold/Toggle setting (toggle: 4x → 8x → off); "Use mouse lock again" in pause; health/ammo pickups toggle; match limits per mode (score/time incl. no limit) in SP Match rules card and MP lobby; bot settings hidden with No bots; Operator screen (look moved out of MP lobby); team chat (Y) vs all (T/Enter); invite links (#join=CODE) on hosted copies. tests/rev3a.mjs, mp3 team chat.
- [x] 3a-2a: ladders (grab only when facing + pushing toward it or stepping back onto it from the top; a unit on the ladder blocks you; bots wait at the foot and give way mid-climb), hosting guide docs/HOSTING.md + frontline_site.zip in outputs. tests/ladder.mjs.
- [x] 3a-2b (Gorge, part 1): stone stairs removed; per wall (mirrored, 'right' = right when facing the wall from the canyon): metal zig-zag stairs right of the train (3 floating flights, 2 lanes, landings, rails), slide chutes (two braking chutes: walk backwards = ~2.3 m/s safe; unbraked = lethal; steep bulge between = lethal), staggered rock ledges on the left (0.89 m drops), berms + bushes (prone hidden from bots beyond 7 m, crouched beyond 13 m); bigger open roof hatch on both enterable boxcars; train ladder rails no longer stick up; spawns moved off the chutes. tests/gorge.mjs, tests/gorgeshot.mjs.
- [x] 3a-2c: version label (build N · date) on the menu and in the lobby + mismatch warning when a friend joins on another build; Gorge plateau ridges (real cover) + grass/stone tufts on plateaus and canyon floor; AK viewmodel fix (lower magazine was sized in metres: a 1 m black slab under the gun).
- [x] 3a-2d: helicopter targets: open cabin (doors slid back), see-through canopy, crew visible; rounds through the open doors hit the crew at full damage, through the canopy at 85%, elsewhere 60%; tail rotor weak spot (3x, outside the hull box); crewed enemy vehicle health under the crosshair. tests/vehcrew.mjs (tail).
- [x] 3a-2e: end-of-match replay for everyone (final kill / winning capture, killer's eyes or orbit, slow-mo, victim in red, any key skips, then the end screen; joiners replay from their own recording via the host's `fk`); frame rate limit (Display/30/60/120/144) + auto resolution (render scale 0.5-1 to hold the target). tests/finale.mjs, mp.mjs finale. Rev 3a complete.
- [ ] (spare) (train ladder, boxcar roof hatch, ledges left with bushes + sloped/bumpy ground, slide zones right with lethal middle, metal zig-zag stairs right of the train, both walls), AK viewmodel artifact, helicopter targets (open doors, visible crew, tail-rotor weak spot, vehicle HP bar), game-ending replay for everyone, hosting guide (Netlify drag-and-drop) + site zip, frame-rate limit + auto resolution.
- [x] 3b-1 gear gameplay: grenade types (frag, flashbang: white-out + bot stun, smoke: 13 s cloud that blocks bot sight, sticky: sticks to people/surfaces), claymore (V, directional, trips on enemies in front, 2 at a time; host-owned in MP and mirrored), vests (light +7% speed / standard / heavy -20% body damage, -7% speed), belts (bandolier +50% ammo, grenadier +1 grenade, quickdraw faster swaps); presets A/B/C get gear; all free (price fields ready). tests/gear.mjs.
- [x] 3b-2 loadout UI: tabs (Primary/Sidearm or Weapon 1-3, Grenade, Equipment, Vest, Belt, Operator, Camo), side-scrolling picture cards (gun images rendered from the in-game models, SVG gear icons), live 3D operator preview wearing the picks (second small renderer, turntable); 6 operators (3 female, 3 male: build, skin tone, hair, open face or scarf, beard), bots a random mix; heavy vest plates and bandolier visible on the model; Operator menu button opens the Operator tab (look moved out of the MP lobby). tests/loshot.mjs.
- [x] 3b-3 feedback round: Gorge v2 (ledges left of the train as narrow rock shelves you drop between; stairs + chutes right; rock skin on cliff faces, scree chutes, rock spurs; rounded mounds; smooth tufts), solid stair railings, AK aim view (rear sight, lower receiver, flush ribs), never spawn scoped in toggle-aim, kill cam shows the killer's zoom/scope (players, joiners via aim flags, sniper bots) + the killing round as a glowing slug in slow motion with a bullet-follow camera on long shots, other players' footsteps/ladder/landing sounds (positional, quieter with distance, muffled by walls). MILESTONE: Rev 3a + 3b. (tabs, carousels, gun renders, live 3D operator incl. female operators, grenades: frag/flash/smoke/sticky, claymore, vest/belt perks, free for now)
- [x] 3c-1 medals: groin hit zone (x1.1), No-scope / 360 No-scope / Quickscope (scope state, spin and scope-in time captured per round), Nutcracker (squeak), Wallbang, Collateral (one round, two kills), Point blank, Last stand, Airborne; big medals get a banner; medal case in Career (counts saved). tests/medals.mjs.
- [x] 3c-2 killstreaks: pick 3 of 8 (Killstreaks page: Equip, -/+ kill counts 2-30, host's counts apply in MP via cfg.streakKills); new: Counter-UAV (jams enemy radar: static; bots' UAVs go dark), Care package (crate falls where you aim, E: refill or a random streak), Attack chopper (circles 40 s, shoots enemies it sees, 520 HP, can be shot down), Airstrike (6 bombs along your look line), Gunship (30 s of heavy rounds at enemies in the open); joiners: picks sent with gear, crates/chopper/jam mirrored, chopper damage claimed. tests/streaks3c.mjs.
- [x] 3c-3 practice range: mode "Practice range" on its own map (firing line, lanes with dummies at 10/25/50 m, long lane 75/100 m, two moving-target tracks, coloured distance poles), dummies never think and pop back up, floating damage numbers (head in gold, distance), infinite ammo, B = armory, no XP. tests/range.mjs. 3c COMPLETE. (no-scope, quickscope, 360, Nutcracker, wallbang, collateral...), pick-3 killstreaks with adjustable kill counts (host sets in MP), practice range
- [x] 3d-1 binary 30 Hz traffic (codec.js: units 20 B, vehicles 32 B, shots 15 B, joiner states ~24 B), world bits + match state only on change + keyframes, parked vehicles on keyframes: ~64% less snapshot data. mp.mjs 'binary snapshots'.
- [x] 3d-2 late join (joins go straight into a running match: team balanced, no countdown), rejoin keeps kills/deaths (by name), spectators (lobby 'Spectate' box: follow any player/bot, click next / right-click previous, V their eyes / chase cam; spectators get snapshots, no unit). tests/mplate.mjs.
- [x] 3d-3 multiplayer Gun Game (tiers decided by the host, joiners re-armed via 'mode' messages, tiers mirrored in match state), Infection (host picks patient zero, joiners turned via 'mode', proxies restyle via roster style), Capture the Flag (flags mirrored in match state, joiners never run flag rules; teams alternate). Hook API: netState/netApply/netMsg. tests/mpmodes.mjs.
- [x] 3d-4 host migration (room-code games): the host shares a succession list + derived next room code ('succ'); if it quits or drops mid-match the first joiner in line re-hosts under that code with the mode, time left, team scores and everyone's kills/deaths; the rest reconnect automatically and are matched by name (score kept); everyone respawns. Manual-code games can't re-link. tests/mpmigrate.mjs. 3d COMPLETE. (binary snapshots, late join/rejoin, spectator, MP for Gun Game/CTF/Infection, host migration)
- [ ] 3e modes & weapons (Domination, S&D, KotH; SCAR-H, Vector, crossbow; power weapons RPG/GL/rail gun; attachments)
- [ ] 3f performance, maps & vehicles (batching, auto-res, snowbound radar base, harbour, night Atomic Acres, Kestrel flyer, ATV, map editor, A* worker)

## Rev 4 (agreed 2026-11-05; build in order; scope: fun + easy to start, NO money/buying/shop features now or later)
- [x] B0 performance & quality: presets Battery saver / Balanced (default) / Max / Custom (any change -> Custom); 60 fps default (Display/30/120/144 selectable; browsers can't exceed the display rate, so no 'Uncapped'); low-power menus (30 fps, no shadow redraw); sharpness 1/1.25/1.5/2x (default 1.25); shadows Off/Low/High + 'every frame' (default half rate); effects Reduced/Full; smooth preview toggle (default 30 fps); old profiles move to Balanced once (qv); perf readout (fps, CPU ms, draws, tris, host upload, auto-res %); battery prompt (Chrome only, once per session, 'Don't ask again'); persistent storage request; backup reminder (rank 2+, every 14 days since last export, max every 3 days). tests/power.mjs, tests/quick.sh.
- [x] B1 Zombies fair: zombie sprint = 50% of yours in round 1, your full sprint only ~round 14 (zFrac); claws 22 dmg (+1.5/round after 5, max 40) every 0.9 s with 0.6 s hit grace; round-1 health 75; count (5+2.2r)x(1+0.6(players-1)), at once (4+r)x(1+0.5(players-1)) capped 24; points 80/120/150 per kill/head/knife; more Max Ammo early; ammo refill between rounds 1-5 and every 5th; Zombies difficulty Easy/Normal/Hard/Nightmare (menu + MP lobby, replaces bot skill there); co-op revives (MP: lethal hit downs you while a teammate is up; 30 s; teammate holds E 3 s; +100 points; zombies ignore downed; bleed-out uses a life; round end revives). tests/zsurvive.mjs, mpmodes.mjs zombies.
- [x] B2 kill cam: the victim (you, or the victim in the end-of-match replay) stays up until the killing round lands (+0.08 s), then falls (death animation, still highlighted); units alive in the footage no longer show their corpse pose (deathT saved/restored). tests/kcvictim.mjs.
- [x] B3 solid walls: audit of every standable spot (0.5 m grid, every floor) vs the visual geometry (winding-agnostic). Fixed: Gorge rock spurs had no collision (now colFit boxes + exact hull), cliff rock skin stood up to 0.85 m in front of the flat wall (1x1 m cells follow the skin, minus body radius, skipped on chutes), ledge shelves overlapping the next one (z scale), Atomic Acres upper roof layers visual-only (now solid), Range sandbags had length 0 (no collision). All maps 0 gaps. tests/walls.mjs (builder records visuals when globalThis.__recordVis).
- [x] B5 range rack: in the practice range B opens 'Range rack' (tick any guns on/off, All guns, Clear = back to your loadout, Refill, Done); you carry all ticked guns at once, wheel / Q / 1-9 switch (1-9 by rack position when carrying 5+), HUD shows 'n/total'; remembered in the profile (rangeRack) and kept on respawn. tests/rack.mjs.
- [x] B4 MP parity. Audit: feature | SP | MP before | now
  - Bot count in Gun Game / CTF / Infection | yes | hidden (stale count used) | lobby picker (GG 0-9, CTF team size 0-6 'bots fill', Infection 0-11); skill + rules shown with bots
  - Joiner XP / rank / career | yes | yes (end of match) | unchanged
  - Joiner medals | yes | only headshot (kill event lacked details) | full: the joiner's own hit claim (scope state, distance, zone, wallbang, collateral, airborne) is kept per victim and used on the kill event
  - Joiner killstreak picks | yes | yes (sent with gear) | unchanged
  - Vehicles in CTF | yes | yes (VEHICLE_MODES) | unchanged
  - Practice range | yes | no | co-op mode 'Practice range': host runs the dummies, joiners claim hits, damage numbers for everyone, range rack for everyone
  - Zombies revives / difficulty | new | new (B1)
  - Skipped: Sandbox in MP (longer-term: MP Custom), end-of-match replay already in both.
  tests: mpmodes.mjs (gungame medals + bot count, range co-op).
- [x] B6 rooms: 12 normal, 16 with lobby 'Room size: Up to 16 (experimental)'; interest management (per joiner: units within 30 m or in the ~78 deg view cone (scoped: 60 deg cone, any distance) every snapshot, others every 3rd; keyframes everyone); 20 Hz snapshots + 120 ms interpolation above 8 players; FFA bots capped so humans + bots <= 20; lobby estimate of host upload + warning for big rooms / relayed players. Measured (mp12.mjs): 12 players + 8 bots 0.86 Mbps host upload (~69 kbps per joiner); 16 players + 4 bots 1.16 Mbps. Delta-vs-ack skipped: binary snapshots + interest management already below the plan's target.
- [x] C picks (Valorant/CS-inspired):
  - Crosshair editor (Settings → Crosshair → Edit…): length, thickness, gap, centre dot, outline, opens with spread; live preview; share codes FX1-<colour>-<len>-<thick>-<gap+10>-<flags>. tests/xhmvp.mjs.
  - MVP card on the end screen (most kills, deaths break ties; co-op: TOP PLAYER, people only). tests/xhmvp.mjs.
  - Votes in chat: /votekick NAME, /surrender (team modes; co-op ends the run), /yes, /no; host counts, majority of eligible, 30 s; host keeps /kick. tests/mpvote.mjs.
  - Pings (H, rebindable): enemy under the crosshair / here, double-tap = danger; marker through walls 6 s, callout (high ground + compass side + distance) in team chat; MP relayed to the team (everyone in co-op), rate-limited. tests/ping.mjs, mpvote.mjs. (A radial wheel was simplified to tap/double-tap.)
  - Range aim drills: flick (hit the lit red target) and tracking (damage on movers), 30 s, bests saved; host/SP only. tests/drill.mjs.
  - Warm-up: lobby 'Warm-up' button = free-for-all on the lobby map, no ready needed, no score/XP/medals; pause menu 'End warm-up · start the match' returns everyone to the lobby and starts the real match when all are ready. tests/mpwarm.mjs.
  - Main menu fits at 720p (fit.mjs clean except the allowed 1024 settings body).
- [x] Fix: soldiers spawned inside each other at the countdown (team spawns had fewer points than people): occupied spawn points cost -200, and a crowded point steps out to a free walkable spot 1.4-4 m away. tests/spawnsep.mjs (all modes x maps), tests/spawnshot.mjs.
- [x] Zombies kill cam: orbit view (claws added to ORBIT) and a claw-swipe animation (one arm rears up and slashes; recorded in the footage, mirrored to joiners via snapshot flag 128). tests/kczombie.mjs.
- [x] 3e modes: Domination (A/B/C, 2 s ticks per owned zone, first to 150), King of the Hill (hill moves every 60 s, 1 pt/s for sole holders, first to 120), Search & Destroy (one life per round, attackers alternate, plant 3 s / defuse 5 s / fuse 35 s / round 100 s, first to 4). Objective points come from the map's spawns (or def.objectives). Bots play objectives; MP mirrored; joiners plant/defuse (hmsg obj). src/game/objectives.js; tests: p5, mpmodes, objshot.
- [x] 3e weapons: SCAR-H (battle rifle), Vector (SMG), crossbow (95 m/s bolts, drop, near-silent); power weapons rocket launcher / grenade launcher (impact grenades, arc) / rail gun (through walls and every body in line); world + first-person models, generated sounds; power pickups: 2 symmetric spots, first after 25 s, cycle RPG/GL/rail, back 45 s after taken; Power weapons On/Off (menu match rules + MP lobby). Attachments (red dot, suppressor, extended mag, grip; up to 2 per primary on the loadout 'Attachments' tab), applied as the carrier's own copy of the gun's stats (P.attW). tests/w3e.mjs.
- [x] Fix: Infection timer win replayed stale footage (looked like an auto restart): the end-of-match replay only plays if the deciding play happened in the last 5 s (never for an Infection timer win).
- [x] End screen: K/D/A board in every mode (team tables in team modes and Infection, people in co-op, everyone otherwise). tests/endboard.mjs.
- [x] 3f-1 map: Atomic Acres · Night (moonlight, 6 street lamps with 4 light pools + glow sprites, darker fog and exposure (def.exposure), crickets). def.after(group) hook in loadMap. tests/mapshot.mjs, walls.
- [x] 3f-2 vehicles: ATV (one rider, 260 HP, ~50 km/h, no gun; drive() now uses each vehicle's spec for size/handling) and Kestrel (one-seat attack flyer, faster than the helicopter, nose guns, no tail rotor); vehicle code keys off spec.fly / spec.tail instead of type; Gorge gets 2 ATVs and 2 Kestrels. tests/veh3f.mjs. (Note: tests/vehicles.mjs crashes SwiftShader in this container before and after this change.)
- [x] 3f-3 Harbour (container stacks with stairs, two gantry cranes, warehouses, a moored ship with a gangway; team A west / B east).
- [x] 3f-4 Snowbound Radar Base (large 128 x 100: dome + mast on a raised plateau with 4 ramps, two fenced compounds with huts, fuel tanks, containers, motor pools; snow drifts; vehicles: 2 jeeps, 2 ATVs, a helicopter, a Kestrel + routes; objectives at the drifts and the plateau). Snow materials. ATVs/Kestrels now follow jeep/heli bot routes. tests/mapsmoke.mjs, walls, spawnsep.
- [x] 3f-5 batched drawing: engine/merge.js mergeStatic(group) merges a group's static child meshes per material (ATV and Kestrel bodies: ~12-16 -> ~2-3 draws each). Gorge totals ~140 draws; maps were already merged per material.
- [x] 3f-6 bot pathfinding on a worker: world/navworker.js (A* on a CSR copy of the nav graph in a blob Worker; string-pull stays on the main thread via nav.smoothPath); 0.4 s game-time fallback to the sync search; off in the headless harness (fake clock). tests/navworker.mjs runs a real-time page and checks bots move with worker paths.
- [x] 3f-7 map editor: main menu 'Map editor' opens a sandbox on the custom map (80 x 80 yard). 1-8 piece (block, wall, ramp, crate, container, platform, spawn A, spawn B), F place (1 m snap, on top of what you look at), R rotate, X remove, Z undo, T test-play (FFA + 5 bots); pause menu Export (JSON to clipboard) / Import (validated). Stored in localStorage 'frontline_custom_map'; 'CUSTOM MAP' in the map list (single player only; not offered in MP lobbies since it lives in each browser). tests/editor.mjs.
- [x] Menu: the map list is a horizontal strip (9 maps); armory body scrolls; fit.mjs clean except the allowed 1024 settings body.
- [x] 3f complete.
- [x] Review pass (Rev 4 close-out): one-seat vehicles (pressing 2 froze the game: seat range checks everywhere incl. the MP mirror), power pickups respawn after bots take them, S&D joiners' death text, expired votes, editor preview cleanup, warm-up banner guard. tests/seats.mjs.
- [x] Hosting moved to Vercel (frontlinesquad.vercel.app, vercel.json; build label = short commit id on Vercel), Netlify retired (2026-11-15)
- [x] Hand-off: CLAUDE.md, docs/archive/HANDOFF.md (Netlify, play-test checklist, GitHub + auto-deploy + Claude Code), netlify.toml, scripts/site.sh, docs/archive/NEXT_CHAT_PROMPT.md, one-pager + infographic refreshed.
**STATUS: Rev 4 complete — clean break point.**
- Longer-term: Claude Code locally, Host-only mode, MP Custom/Sandbox, spray patterns, match demos, accounts (later, not now), gamepad + touch, PWA, colour-blind, light tank, weather, destructible cover, ragdolls, daily challenges, prestige, weapon levels, full-state host migration. Removed by choice: coin shop, buy phase, economy/loss bonus, voice chat.

## Rev 5 (Claude Code): Brian's play-test notes of 2026-11-06
- [x] Main menu: use more of the screen on wide displays; mode names cut off ("Team Deathmatch"); bottom nav buttons spill out of their boxes. Sweep other screens for the same.
- [x] Settings toggle: scroll wheel switches weapons (default OFF).
- [x] Search & Destroy with bots: when the player is out, free-fly spectating (no collisions); bots must keep playing (they stand still and the round never ends).
- [x] Cascade Gorge: some soldiers near the top-back spawn are invisible (name tag shows, avatar doesn't) but still shoot.
- [x] Kill cam from the killer's perspective: long shots now stay in the killer's eyes (their scope if they were aiming) for the first 60% of the round's flight, then follow the round (Brian chose this over all-scope or a setting). tests/kcscope.mjs.
- [x] Phone and tablet play (Brian picked layout A "thumb arc" + light aim assist, 2026-11-14): touch screens get a move stick (rim = sprint), drag-to-look on the right, Fire (hold and slide to keep aiming) with Aim / Reload / Crouch (hold = prone) / Jump / Grenade around it, tap the ammo box to switch weapon, hold the score for the scoreboard, Use and Killstreak buttons when available, pause button; smaller HUD; no mouse lock; full screen + landscape on deploy where allowed, "turn sideways" message in portrait; phone graphics defaults on first start; Settings > Touch controls Auto/On/Off, touch look speed, aim assist toggle. Desktop unchanged. `src/core/touch.js`, `src/entities/aimassist.js`, tests/touch.mjs.
- [x] Phone menus (Brian picked M2, 2026-11-14): on phones held sideways the main menu is a bit smaller with Deploy pinned to the bottom-right corner; every other screen scrolls as one panel with its Done / Back row pinned at the bottom (Loadout's Done used to be unreachable on a phone). tests/touch.mjs checks every screen's main button.
- [x] Phone play-test fixes (Brian, Pixel 7, 2026-11-14): graphics were too blurry (Battery saver) -> phones now start at Balanced with 2x sharpness, applied once even to phones that got Battery saver (settings.touchV 2; auto resolution steps down if the frame rate drops); sprint was hard to find -> the stick turns brass with a SPRINT label at the rim, plus a tip for the first 3 matches; the pinned Loadout button bar covered the whole bottom -> now only as wide as its buttons.
- [x] Old failures from the full run fixed: fit (1024x640 Settings had two nested scroll areas; now the key list grows and only the body scrolls) and hitbox (Cascade Gorge rock shelves: the flat box is now for feet only, bullets hit the rock's exact hull; 8 corners stuck out up to 0.6 m).
- [x] Sprint stamina (Brian, 2026-11-15; picked bar A, under the health bar): 6 s of sprint, refills in 4 s after a 1 s rest, winded until 30% after running out; desktop and phone; bots unchanged. `STAMINA` in config.js, tests/stamina.mjs.
- [x] Menu layouts (Brian, 2026-11-15): Main menu A on phones (two columns: mode + map left; logo, bot skill, opponents, the 8 other screens and a big Deploy right; no scrolling; computers unchanged). Settings A everywhere (tabs down the left: Controls & sound, Graphics, Gameplay & HUD, Key bindings; each fits one screen; touch screens hide mouse/keyboard settings). Loadout A everywhere (slots | choices | operator + Back/Done; only the choices list scrolls). tests/menulayout.mjs (in quick.sh).
- [x] Gun stats W1 (Brian, 2026-11-15): gun tiles show picture, name and type; the picked gun's 5 stats (and its description on bigger screens) sit once in a bar above them, 4 tiles across, so all 12 primaries fit with no scrolling on phones and computers. tests/menulayout.mjs.
- [x] Phones start a match looking level (Brian, Pixel 7, 2026-11-15: "I start off facing the sky"): Android sends a mouse move after every tap; those piled up in the menus (touch counted as "look active") and hit the camera on the first frame. Mouse moves now turn the camera only with mouse lock or free look, and every spawn drops leftover look movement. `tests/phoneui.mjs`.
- [x] Phone back button B (Brian, 2026-11-15): "‹ Back" at the top-left of Settings, Loadout, Killstreaks, Career, Controls, Multiplayer and the Weapon menu on touch screens; it does what that screen's Done / Leave does (Loadout before a match: back to the menu, not Deploy). The floating Done that covered cards on phones is hidden where it did the same thing (Loadout keeps Done / Deploy, multiplayer keeps its buttons). The title row with Back stays at the top while a phone panel scrolls. Computers unchanged (pixel-identical menus). `tests/phoneui.mjs`.
- [x] Phone wording (Brian, 2026-11-15: "it still says press F to deploy"): phones name the on-screen button instead of a key ("Tap Streak to deploy", "Hold USE to plant", killstreak cards "tap Streak"); no "press B" / "(key 4)" / mouse hints; spectate says "tap: next player"; Controls lists the touch controls; Map editor hidden on phones (it needs a keyboard). Computers keep their text. `tests/phoneui.mjs`.
- [x] Phone fit sweep (Brian, 2026-11-15): every menu / loading screen checked at 915x412, 915x356, 915x330, 740x360 and 667x320 (`tests/phonefit.mjs`): Match rules pop-up and crosshair editor no longer run off the screen; Career no longer scrolls the whole panel (hiding Back) to show your rank; small phones get two-line mode names and a roomier Loadout (3 gun tiles across) instead of "…" labels.
- [x] Phone buttons (Brian, 2026-11-15): Equip (shows while you carry a claymore, above Crouch) and Weapons (Sandbox / Practice range weapon menu, beside Pause; under the radar on short phones). Phone texts point to them. `tests/phoneui.mjs`.
- [x] Phone screens fit one screen (Brian, 2026-11-15: Killstreaks bled off the screen; Career hard to scroll; Settings too high): on phones held sideways every panel fits the screen, its title row (Back) and buttons stay put and only the middle scrolls, as one scroll area (inner lists no longer scroll on their own). Killstreak cards are compact, 3 across (2 on small phones): all 8 fit a Pixel 7 with Chrome's bar. Settings tabs and settings sit in the middle of the screen. `tests/phoneui.mjs`, `tests/phonefit.mjs`.
- [x] Multiplayer lobby fixes (Brian, Pixel 7 host + laptop, 2026-11-15: "couldn't choose a map", "laptop stuck in the lobby"): the Map list was empty on every device since 3f-7 (a comment swallowed the code that fills it); a joiner with Spectate ticked showed as "ready" and got no start message, so it sat in the lobby while the host played (now it says "spectating", has no Ready button, and goes in watching); spectators crashed in team modes (no spawn spots for team -1, also for late joins); a joiner still in the lobby while the host plays asks for its start again (lost message self-heal). `tests/mplobby.mjs`.
- [x] Map previews fill their square (Brian picked C "half and half", 2026-11-15): Harbour, Cascade Gorge and Snowbound Radar Base are wider than tall and left blank bands; long maps now trim the long sides a little and squash them a little (square maps unchanged); canvases 160 px for sharper tiles. `tests/mappreview.mjs`.
- [x] Join / Watch (Brian picked SP1, 2026-11-15): a Watch button beside Join replaces the Spectate checkbox (easy to tick by accident, and it stayed ticked); the copy-paste panel has "2 · Reply to watch" too; no checkbox left. `tests/mplobby.mjs`.
- [x] No built-in relay any more (2026-11-15, Brian's phone + computer couldn't join): PeerJS shut down its free TURN relay (late 2023; eu-0/us-0.turn.peerjs.com no longer resolve), so devices only connect when their networks allow a direct link. Dead relay removed; a failed link now says "Found the host, but your two networks wouldn't link. Put both devices on the same Wi-Fi..." instead of "Connection timed out".
- [x] Phone multiplayer room as tabs down the left (Brian picked VT2, 2026-11-15): on touch screens the host / joiner lobby shows Match (mode chips, map picture tiles, bots), Players (list + copy-paste codes), Rules and Chat as tabs down the left, each with a one-line summary ("Team DM · Harbour", "All ready", "No limits", "1 new message"); room code beside the title, status beside the buttons, Back leaves. The same controls move into the tabs (and back if touch is switched off); computers keep the two-column lobby. Every tab fits at the 5 phone sizes. `tests/mplobby.mjs`, `tests/phonefit.mjs`.
- [x] Fixed left stick (Brian, 2026-11-15: "I just want the left stick to stay where it's at and not to move"): the move stick stays in its corner instead of jumping to where the thumb lands; a thumb anywhere on the left side pushes the knob from the stick's centre toward it (rim = sprint, as before). Everything else unchanged. `tests/touch.mjs`.
- [x] Only the stick moves you (Brian, 2026-11-15: left thumb off the stick should turn like the right thumb, leaving the right thumb for Fire): a left-side touch that doesn't land on the stick (ring + 30 px) turns; a touch keeps its job until it lifts (slide off the stick = still moving). Controls screen wording updated. `tests/touch.mjs` (left turn, slide both ways, left turn while firing).
- [x] Kill cam kept getting skipped (Brian, 2026-11-16: "not consistently playing after death"): any new touch (a thumb landing back on the screen, Fire, the stick) or any mouse click skipped the replay. Now nothing skips in the replay's first second, clicks never skip (keys do, as the banner says), and on phones only a tap on the banner skips ("Tap here to skip"). Same for the end-of-match replay. `tests/killcam.mjs`, `tests/touch.mjs`.
- [x] Every device (Brian, 2026-11-16: make it work beyond his M4, M14 and Pixel 7): checked in Chrome and Firefox engines at 13 sizes (small Android to 2560 wide, iPad sizes, foldable), no errors. Added: a second 3D start attempt with simpler settings (laptops with two graphics chips, low-memory phones); a plain-language message with steps when a browser can't do 3D; solo play pauses and a Reload prompt appears if a phone drops the graphics for 3 s+ (it carries on if they come back); menu heights use the visible screen (dvh) so phone toolbars can't hide buttons; Safari blur prefix. Safari's engine can't do 3D on the M14, so Safari/iPhone still needs a real-device check. `tests/graphics.mjs`.
- [x] End screen E1 (Brian picked, 2026-11-16): one screen, no scrolling on phones: title + score + personal best on one row; MVP, your 6 numbers (3x2) and rank with the XP total on the left; both teams side by side on the right (XP line items hidden; one column under 600 px wide). `tests/endboard.mjs`, fit, phonefit.
- [x] Phone controls A (Brian picked, 2026-11-16; like CoD Mobile Simple mode / Fortnite Auto Fire): auto-fire on by default on touch screens (fires while a visible enemy is under the crosshair, within the gun's falloff range; snipers, launchers, crossbows, power weapons and melee stay manual; the Fire button still works; Settings: 'Auto-fire (touch only)'; Fire button reads Auto and glows while it shoots); a turn-around (180°) button above the stick; quick swipes turn up to 2x faster. Numbers in AUTO_FIRE (config.js). `tests/touch.mjs`.
- [x] Phone controls follow-up (Brian, 2026-11-16): auto-fire only within the gun's real-damage range (60% of full damage, 75% for shotguns, so about 15 m for a shotgun instead of 30 m); action buttons (Aim, Reload, Jump, Crouch, Grenade, Use, Streak, Equip, Weapons, 180°) act when the thumb lifts, and a swipe that starts on one turns instead (hold Grenade still 0.3 s to cook); 'Tap to fire (touch only)' setting, off by default: a quick tap where you turn shoots. `tests/touch.mjs`.
- [x] Lobby Ready out of sync / joiner missing from the match (Brian, 2026-11-19, phone + computer): couldn't reproduce on a clean link, so hardened for real networks. The joiner's Ready button shows what the host has (" …" until it lands; re-sent every 2 s); a link silent 12 s (15 s in a match) is dropped instead of staying as a ghost (both sides ping each second; not judged while our own page is hidden); a joiner that loses the host in the lobby rejoins the room code by itself (5 tries, keeps Ready); the joiner confirms its start and the host re-sends one that wasn't confirmed. `tests/mplobby.mjs` 7-8.
- [x] Phone host mode (Brian, A3, 2026-11-19): in a multiplayer room or match the screen is kept awake (Wake Lock; taken again when the tab comes back, let go on leaving), and a phone host starts with at most 3 bots (FFA / Gun Game; 3 v 3 in team modes; Infection 5) with a note saying so; they can still pick more. `tests/relay.mjs`.
- [x] Built-in relay, waiting for keys (Brian OK'd, 2026-11-19): `api/turn.js` (Vercel function) trades Cloudflare TURN keys (env TURN_KEY_ID, TURN_KEY_API_TOKEN) for 6-hour relay logins; the game asks once per session when multiplayer starts, never waits more than 2.5 s, and without keys (204) stays direct-only as before. `tests/relay.mjs`.
- [ ] Long term (Brian, 2026-11-16): lobby icons showing who plays on a phone vs a computer (needs a multiplayer message change).
- [ ] Pick a working relay (Brian to choose: Cloudflare TURN via a small Vercel function, Metered Open Relay, or none).
- [ ] tests/mp.mjs is flaky on a busy machine (the M14 under load): 'still running' / 'rematch' fail about 1 run in 3 on old and new builds alike (real-time waits).
- [ ] Ideas (not yet scheduled): shoot from the Kestrel / ATV.

## Next: roadmap
See docs/ONE_PAGER.md "Roadmap" (17 suggestions: netcode, performance, content, reach). Ask the user which to build first.

## Constraints
- The single HTML file must keep working and, from B2 on, run fully offline (three.js r128 inlined; no external scripts, fonts or requests). Multiplayer signaling (Phase 7) is the only future exception, and play must still work offline.
- Original names for maps/modes; never use "Combat Arms", "Call of Duty", "Nuketown", "Halo" or "Kill Creek" in the game.
- All audio generated in code; no copyrighted assets.

## 2026-11-21 (Brian)
- [x] Sniper kill cam: the killer's scope + crosshairs now actually show (the kill cam hid every HUD layer, the scope too);
  the death box is one slim line during the kill cam. kcscope now fails if the scope overlay isn't visible.
- [x] Bots more human: notice you later far away / off to the side (spot), aim worse right after being hit (flinch),
  free-for-all bots no longer all prefer you (playerBias 8 -> 3 on Normal), snipers aim longer, Normal/Hard/Elite a bit
  slower and less precise; vehicle gunners react first, fire in bursts with pauses, turn slower, spread more when moving.

## 2026-12-08 Duet find pass (High findings; reproduced before fixing)
- [x] GP-1 + GP-2 phone Search & Destroy: holding Use now plants / defuses (Use acted only when the thumb lifted, so a hold did nothing; a quick tap still acts once on lift; hold delay AUTO_FIRE.useHold 0.3 s). The 'Hold Use to plant / defuse' hint and its progress were wiped every frame, which also hid the Use button on the site; both show now. `tests/usehold.mjs`. Same sweep: the Zombies "X is down" banner the host sends said "Hold E" on phone joiners; it names each player's own Use key (`tests/mpmodes.mjs zombies`).
- [x] PF-1 + PF-2 frame pacing: a 60 fps cap on 90 / 120 / 144 Hz screens ran at about 45-48 fps (a fixed gap test skipped too many frames); it now paces to the cap. Auto resolution only ever went down during a match; it now comes back up when there is room (two good 2 s windows; after a drop that follows a raise it waits 30 s, so it can't flap) and starts each match at full. Numbers in src/engine/pace.js (AUTO_RES, not balance). `tests/pace.mjs`.
- [x] MP-1 a joiner's own drop mid-match: a joiner whose link dropped (phone Wi-Fi, app switch, the host's watchdog) took over as host by itself and played alone with bots while everyone else played on. It now tries the same room again (8 tries, 1.5 s apart, 'Reconnecting…' banner) and the host lets it back with its score (a stale copy of the same name is dropped). Only when the broker says the room is gone does the next in line take over, keeping everyone's scores. Can't reach anyone: the match ends with a message instead of a frozen map. `tests/mpdrop.mjs` (`ROOM=1` adds the real room-code case).

## 2026-12-10 Duet find pass (Medium and Low findings; branch duet/medium-low-1208)
- [x] GP-3 Career medals: the medal case was emptied on every reload and profile import (the free-form merge branch fell through to a second "if" that replaced the saved counts); merge() now uses one if / else if chain. `tests/storage.mjs`.
- [x] GP-4 Solo Match rules in Dom / KotH / S&D: no saved limits or squad size for those modes, so a pick threw a TypeError and was lost and the card highlighted the wrong default; profile limits and counts are now built from config.js for every mode, the card shows limitDefault and creates a missing entry. `tests/storage.mjs`, `tests/rev3a.mjs`.
- [x] GP-5 Bad profile import: an unknown mode, map or Zombies difficulty, or a huge squad size, broke the menu at boot, the Loadout screen, or froze the tab; fromSaved() now resets unknown ids to defaults (map ids passed in by main.js via setMapIds) and clamps squad sizes to each mode's range. `tests/storage.mjs`.
- [x] GP-6 Quit ghost: a joiner who quit mid-match stayed "alive" in its vehicle, so a carried CTF flag never went home and the seat stayed blocked; removeRemoteUnit now marks the unit not alive and calls exitVehicle. `tests/mpmodes.mjs` (ctf), `tests/mpveh.mjs`.
- [x] GP-7 Bots stopped crewing vehicles after a rematch (the crew timer crewAt kept the last match's clock while G.now restarted at 0); resetVehicles() now resets crewAt. `tests/vehbots.mjs`.
- [x] MP-2 Host migration to a phone: the succession list was in join order only, so a phone that joined first took over (phones cannot host) with the full bot count; computers now come first in line, and a phone that still has to take over gets the phone host bot cap (PHONE_HOST_BOTS now in config.js). `tests/mpnode.mjs`.
- [x] MP-3 Migration retries after quitting: leave() kept the succession list and room code, a join already on its way could still attach after Quit / Back, and spectators retried as players; leave() now clears both and bumps a session token that late joins check, and the retry keeps the spectator flag. `tests/mpsession.mjs`.
- [x] MP-4 Failed join left a half-open session: after "Room not found" G.mp stayed set (Restart dead, Quit opened Multiplayer, screen kept awake) and the PeerJS peer lived on; the lobby error paths now leave the session, Back from the first screen closes any left open, and a failed join destroys its peer. `tests/mpsession.mjs`.
- [x] MP-5 Hidden host tab: the match froze for everyone with no message, and joiners' reloads and cooldowns stalled by the time away when their clock jumped back; the host now sends paused / back so joiners see a "Host paused" notice, and joiners shift their own player timers with the clock. `tests/mpnode.mjs`, `tests/mpsession.mjs`.
- [x] MP-13 Quick rejoin left a ghost and NAME2 with no score: mostly fixed by PR #2 (MP-1 drops a same-name copy silent 3 s+); the rejoiner now also gets its old slot back, and an offline test covers the whole case. `tests/mpsession.mjs`.
- [x] MP-7 Manual invite codes: the 30 s wait started when the code was made, so codes passed through a chat app failed, the error was uncaught and a late reply could half-connect; the wait now starts at Accept (5 min on the joiner side), and a time-out closes the connection with a caught error. `tests/ice.mjs`.
- [x] MP-9 Relay after a slow start: a slow /api/turn answer was cached as "no relay" for the whole session and hosted rooms copied their ICE servers once; now only the wait is capped (2.5 s), a failed ask is retried by the next room, and ICE servers are read per connection. `tests/ice.mjs`.
- [x] MP-10 Relay logins for anyone: /api/turn answered any method from any site with a 6-hour TURN login; now GET only, only the game's own pages (Origin, else Sec-Fetch-Site same-origin, else Referer) get one, and logins last 1 hour. Still to do by hand: a Vercel rate limit on /api/turn. `tests/turnapi.mjs`.
- [x] MP-10 free-limit cap (Brian 2026-12-10: "cap it at the free limit ... make sure not to exceed that free limit"): /api/turn asks Cloudflare's usage analytics how much the relay sent in the last 31 days and hands out no login at 800 GB (free tier 1,000 GB/month; the window covers any billing month), fail closed once CF_ACCOUNT_ID + CF_ANALYTICS_TOKEN (Account Analytics: Read only) are set in Vercel; until then the relay works as before. The `X-Relay` header says which case applied. The per-player rate limit stays on the future list (not needed for cost with the cap). `tests/turnapi.mjs`.
- [x] MP-11 Joiner messages with consequences: the host believed any 'self' (heals, NaN), 1000-damage hits, grenade and rocket floods, 400-per-message vehicle damage, any 'drop' (RPG included), shots in any unit's name and the joiner's own list for Zombies half price; now src/net/guard.js checks each (amount, weapon max, per-life counts, distance, pace, one drop per floor pickup, host's own record of guns). `tests/guard.mjs`, `tests/mpguard.mjs`.
- [x] PH-1 Phones skip the final replay: its "Tap to skip" banner did nothing, because the touch controls are hidden during the end-of-match replay and the canvas ignores taps; a banner tap now skips it (phones only, after the first second). `tests/finale.mjs`.
- [x] PH-2 Phone full screen: joiners never got it (their match starts from a network message, not a tap), Resume never asked again after Android's Back gesture, and solo Deploy asked only after the map build; Join, Watch, Ready, Resume and Deploy (before the build) now ask, and nothing asks without a fresh tap. `tests/fullscreen.mjs`.
- [x] PH-3 Upright phone pauses solo: the "turn your phone sideways" cover hid the game while bots kept shooting; a live solo match now pauses while the phone is upright and waits for Resume (multiplayer goes on). `tests/touch.mjs`.
- [x] PH-4 No pinch zoom on phones: a menu pinch carried into the match, where the controls block pinching back; maximum-scale=1 in the viewport tag and touch-action: pan-x pan-y on body.touch (scroll lists still pan; manipulation would still allow pinch). `tests/phonecss.mjs`.
- [x] PH-5 No pull-to-refresh on phones: a downward drag in the lobby, Loadout or the final replay could reload the page (and silently leave a room); overscroll-behavior: none on html and body and touch-action: none on the 3D view, phones only. `tests/phonecss.mjs`.
- [x] PF-3 GPU memory over rematches: flags, buy stations, power-ups, the S&D bomb, sentries, choppers, claymores and pickups were removed but never disposed (GPU memory climbed each rematch); one helper `src/engine/dispose.js` now frees what each object made for itself at every removal point and skips cached models marked shared. `tests/dispose.mjs`, `tests/gpumem.mjs`.
- [x] GP-8 Timed Sandbox ended as "Overrun, wave 0" (no hook, fell to the Survival branch) and counted toward Career; it now ends as a neutral "Time's up", and finishMatch skips Career, bests and XP for Sandbox and the range. `tests/endboard.mjs`.
- [x] GP-9 Zombies revive speed followed the frame rate (reviveTick(1 / 60) per frame: ~6 s at 30 fps) and the round break said 8 s but waited 10; the revive now uses the frame dt and both numbers are ZOMBIES.reviveSecs / ZOMBIES.roundBreak in config.js. `tests/zombierules.mjs`, `tests/mpmodes.mjs` (zombies).
- [x] GP-10 MP Infection: patient zero was picked before the joiners' units existed (never a joiner) and a watching host could be picked (nobody infected); a new hook step start(m, cfg) after makeRemoteUnits picks from everyone who plays, a picked joiner gets team 1 in its start message and keeps it. `tests/mpmodes.mjs` (infwatch).
- [x] GP-11 Teammate name tags only showed over bots (the loop read G.bots; people are never in it); updateTags now goes over G.units, skipping yourself. `tests/mpmodes.mjs` (allytags).
- [x] GP-12 Map editor undo after a delete removed the wrong piece (undo of an add popped the last piece, and an undone delete went to the end); the undo list keeps the piece and removes it by identity, a deleted piece goes back to its old index. `tests/editor.mjs`.
- [x] GP-13 A delayed end-of-match timer (1.6 s after the last life, 0.3 s after a hook end) could end the next match after a quick restart; the three timers go through endLater(m, ...), which checks G.match is still that match. `tests/endboard.mjs`.
- [x] GP-14 Sliding doors kept their open/closed state into the next match on the same (cached) map; resetDoors() in world/doors.js, called from resetWorldProps, puts each door back to its map value. `tests/doorways.mjs`.
- [x] MP-6 "Room is full" / "host closed the room" flashed, then turned into reconnect attempts: S.joined was still set when the host closed the link; full and closed now clear it and the close handler keeps the host's reason on screen. `tests/mpsession.mjs`.
- [x] MP-14 Kicked players could rejoin at once with their score: the host now keeps a per-room list of kicked names and refuses them with "You were removed from this room.", and a kick no longer saves the score (the block lasts as long as the room). `tests/mpsession.mjs`.
- [x] MP-15 Kills, deaths and health stopped at 255 on joiners: they were single bytes in the binary snapshot; now up to 16-bit, with the high byte sent only when a value passes 255 (flag bits in the record's last byte; 2026-12-10, so ordinary snapshots stay 20 bytes a unit instead of a flat 23, ~10% smaller, which matters for phone hosts), and the wire version VER goes to 2 so old and new builds get "Version mismatch" instead of garbled numbers. `tests/mpnode.mjs`.
- [x] MP-17 Manual-code joiners on phones let the screen sleep: joinManual never asked for the wake lock; it now calls awake(true) like room-code joins. `tests/mpsession.mjs`.
- [x] MP-8 Manual codes said "copied" when the copy failed: Firefox and Safari refuse the late clipboard write and the error was swallowed; now "copied" only on a real copy, else "Tap the code box and copy it". `tests/clip.mjs`, `tests/relay.mjs`.
- [x] MP-12 Joiner ids and indexes: door, barrel, Zombies station and weapon lookups trusted joiner values, so "__proto__" turned the squad's points into NaN (free buys) and wrote onto Array.prototype; now whole-number range checks and own-key lookups (src/net/guard.js). `tests/guard.mjs`, `tests/mpguard.mjs`.
- [x] MP-16 Firefox: too many STUN/TURN addresses (2 Google + about 6 Cloudflare; Firefox warns at 5+ and gathers slower); with the relay the list is now one Cloudflare STUN, TURN UDP 3478 and TURNS 443, with no Google STUN (api/turn.js and src/net/ice.js). `tests/ice.mjs`, `tests/turnapi.mjs`.
- [x] PH-6 Short-phone Weapons button: at 320-340 px it covered 180° Turn by up to 26 px (Turn won the tap), and in multiplayer Range it stretched across the top; it now sits beside the radar under the health bar and Chat, and phonefit checks the in-match controls at all 5 sizes. `tests/phonecss.mjs`, `tests/phonefit.mjs`.
- [x] PH-7 Cancelled touches and death: a cancelled touch (edge Back, notification pull) acted as a tap (reload, shot, crouch toggle) and a button held through death acted on lift, even after respawning; pointercancel now only lets go, and a waiting tap is dropped once you are dead. `tests/touchcancel.mjs`.
- [x] PH-9 Gun card long press: a long press on a Loadout gun picture opened the browser's image menu; on phones the picture now lets the touch through to its card. `tests/phonecss.mjs`.
- [x] PH-10 (part) Phone menu buttons: the main menu mode and nav buttons were a fixed 34 px, so Firefox's font scaling could spill text out; they are now at least 34 px (same size at normal font sizes). In-match text size left for Brian (design call). `tests/phonecss.mjs`.
- [x] PH-11 Sticky hover on phones: a tapped button kept its hover look; every :hover rule is now inside @media (hover: hover), so computers with a mouse are unchanged. `tests/phonecss.mjs`.
- [x] PH-12 Exit full screen font: "font: 600 12px/1 inherit" is invalid, so the rule was dropped and the button used the browser default font; now font: 600 12px/1 var(--font). `tests/phonecss.mjs`.
- [x] PF-4 Per-frame churn: ally tags rewrote class, text and display every frame (style recalc each frame), plus G.bots.filter alive counts, humans() built twice in the revive tick and [...ptrs.values()] copies in touch.js; tags now write only on change, the alive count is taken in the existing loop, the human list is built once, touch.js uses fireHeld(). `tests/framechurn.mjs`, `tests/mpmodes.mjs` (allytags).
- [x] PF-5 No menu blur on phones: every menu screen blurred the live 3D view behind it, redrawn every frame in a multiplayer pause (battery, heat); phone menus now use a slightly darker backdrop without blur, computers unchanged. `tests/phonecss.mjs`.
- [x] LK-1 Favicon: no tab icon and a /favicon.ico 404 on every visit; index.html now has an inline data-URI SVG icon (still one offline file). `tests/favicon.mjs`.
- [x] LK-2 Stale docs: ARCHITECTURE.md said the PeerJS free TURN relay is always offered and that the ship.sh zip is the master record, ONE_PAGER.md said Netlify; reworded to the /api/turn relay, git + Vercel as the record, Netlify as history. `tests/docsfresh.mjs`.
- [x] LK-3 Doc numbers: README, overview and ONE_PAGER disagreed on test scripts (68/67), modes (12/13) and players (12/12-16); all now say 12 modes, 9 maps, up to 12 players (16 Experimental) and "80+ test scripts", checked against the code. `tests/docnumbers.mjs`.
- [x] MP-6 follow-up (found in review, where MP-6 met the MP-1 rejoin): a joiner reconnecting mid-match that hears "Room is full" (its old copy still holds the seat for up to 15 s) now tries again instead of sitting on a frozen match; "closed", a version mismatch or a kick during a reconnect ends the match with the reason. `tests/mpnode.mjs` (source checks), `tests/mpsession.mjs` (new case).
- [x] MP-14 follow-up (found in review): the kick list holds the name a player joined with, so a kicked player who was shown as BOB2 (a duplicate name) is also refused when they join again as BOB. `tests/mpnode.mjs` (source checks).
- [x] GP-10 follow-up (found in review): the player picked as patient zero, host or joiner, now gets the "You’ve been infected" notice and radio sound at the start (once a match). `tests/mpmodes.mjs infwatch`.
- [x] MP-9 follow-up (found in review, where MP-9 met MP-10): a room open longer than the 30 min reuse window kept no relay for new joiners; the relay list is now offered until its 1 h login is nearly over, and the host asks for a fresh one when someone connects. `tests/ice.mjs`.

## 2026-12-15 Duet (Brian): kill feed names and relay login limit (branch duet/killfeed-relay-1215)
- [x] Q59 C (Brian 2026-12-15, "follow your recommendation"): on phones the kill feed covered the top-right buttons; it now sits top
  left under the health bar (clear of every button at 915x356, 915x412, 740x360 and 667x320). Computers unchanged. `tests/phonecss.mjs`.
- [x] KF-1 Every unit has a real name: makeUnit({ name: undefined }) let the undefined win over the default, so any unit made without a name (a bot past the callsign list, a roster entry with no name) carried "undefined"; makeUnit now always gives a name, and a joiner's roster update with no name keeps the old one (setName). `tests/names.mjs`.
- [x] KF-2 Kill feed and death screen: Brian's phone bot match showed "RAVEN USP .45 HS undefined"; the feed, the "Eliminated by" screen and the scoreboard now print nameOf(unit), which is never empty, and "HP left" shows only when the killer's health is a number. `tests/names.mjs`.
- [x] KF-3 Bot callsigns never run out: bots were named from the 14 callsigns by index, so a 15th bot got undefined; botNames(n) shuffles the list and adds " 2", " 3" when it runs out. `tests/names.mjs`.
- [x] KF-4 Joiner kill lines: the host's kill message now carries both names (kn, vn), so a killer who just left shows by name (it used to read as a suicide) and a victim not yet in the joiner's roster still gets a line. `tests/names.mjs`.
- [x] SW-1 Domination and King of the Hill with no score limit read "First to Infinity"; now "No limit". `tests/names.mjs`.
- [x] SW-2 Gun Game on a joiner: the leader's tier read "NaN" until the host sent it, and the end screen crashed on an empty board; tiers count from 0 when missing. `tests/names.mjs`.
- [x] SW-3 Survival on a joiner: the wave break read "Next wave in -312" (the host never sent the next wave time); the host now sends it and a missing one reads "Next wave soon". `tests/names.mjs`.
- [x] SW-4 fmtTime of a missing time read "NaN:NaN"; a scoreboard ping that is not a number reads "–", not "NaN ms". `tests/names.mjs`.
- [x] SW-5 A ping reply with a bad time made the round-trip time NaN (host and joiner now ignore it); the FFA end screen crashed with nobody left; the start-up error line could read "(undefined)". `tests/names.mjs` (source checks).
- [x] MP-10 per-player limit (Brian 2026-12-15): /api/turn hands one visitor IP at most 20 relay logins an hour (an IPv6 /64 counts as one visitor); past that it answers 429 with Retry-After and the game stays direct-only for that room. Best effort: Vercel functions don't share memory, so each warm copy counts on its own and forgets on a cold start. Login length kept at 1 hour: it must outlast the 30 min reuse window plus the longest timed match (20 min); tests now lock that. `tests/turnapi.mjs`.
- [ ] MP-10 firm per-player limit, by hand in the Vercel dashboard (free on Hobby: 1 rate limit rule per project, 1,000,000 allowed requests a month included, windows of 10 s to 10 min only, so no 1-hour window). Project > Firewall > Configure > + New Rule. Name: Relay login limit. If: Request Path, Equals, /api/turn. Then: Rate Limit, Fixed Window, Time Window 10 min, Request Limit 4, key IP, action Too Many Requests (429). Save Rule > Review Changes > Publish. 4 per 10 min is at most about 24 an hour, and the code limit above keeps it at 20. Counters are per Vercel region. Source: https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting

## 2026-12-16 Duet (Brian): second look design fixes (branch duet/second-look-fixes-2026-12)
- [x] SL-1 Phone pause menu: Controls was hidden on phones, so the touch guide was only in the main menu; it now shows (Settings
  and Controls share one row on phones, so the menu is no taller). No first-match overlay (Brian: pause menu only). `tests/secondlook.mjs`, `tests/phoneui.mjs`.
- [x] SL-2 Phone hint box: phones hid it, so a phone joiner never saw "Host paused" / "Host is back" or the first-time killstreak
  tips; it now shows small at the top centre (the banner's spot) and takes turns with the banner on phones. Computers unchanged. `tests/secondlook.mjs`, `tests/phoneui.mjs`.
- [x] SL-3 Pause menu: End match for everyone / Leave match / Quit to main menu / Restart match ask once ("Tap again to ...",
  runs out after 4 s; same button ids); the multiplayer title reads "Menu: the match is still running"; "Play without mouse lock"
  shows only after a mouse-lock problem. `src/ui/confirm.js`, `tests/secondlook.mjs`, `tests/phoneui.mjs`; mplobby / mpmatrix tap Quit twice.
- [x] SL-4 Joining: the status changes to "Found the room, connecting… this can take up to 20 s." once the host answers; when the
  route fails and this try had no relay, the message says the relay wasn't available just now (or is switched off) instead of only
  "same Wi-Fi". The host's "Relay: on / off" lobby line (optional in the review) is not built. `tests/secondlook.mjs`.
- [x] SL-5 Wording: phone death screen "Hold the score at the top for the scoreboard"; Controls slot line "Standard: primary, sidearm,
  knife. Overkill: three guns, knife on 4"; the Multiplayer first screen's bottom button reads "Back" until a room is open. `tests/secondlook.mjs`.

## 2026-12-20 Offline play (Brian: "offline versions"; Frontline solo offline: yes)
- [x] Installable to the home screen (web/manifest.webmanifest + icons, added by src/ui/offline.js on the real site only).
- [x] web/sw.js keeps a copy of the game: each start asks the site first (new versions show at once), else the kept
      copy within 5 s. Multiplayer and /api/ are never touched.
- [x] Offline strip in the menu under the logo (covers nothing; tap folds it to a thin "📴 Offline" band, remembered;
      green for 3 s when back). Multiplayer greyed out offline; tapping it opens the strip. Test: tests/offline.mjs.

## 2026-12-22 Duet (Brian): deep review and fixes (branch duet/deep-review-1222)
One commit per item (DR-<id>), each with a check that failed on the code before it. Run them all with `bash tests/review.sh`.
Decisions still open for Brian are in the pull request, not here.

### Match and modes (`tests/review-modes.mjs`)
- [x] DR-A1 The respawn countdown keeps counting through the whole match, and "No lives left" shows only when it is true (Survival and Zombies).
- [x] DR-A2 Search & Destroy shows its round clock and the bomb countdown.
- [x] DR-A3 Use picks up guns and opens care packages (and doors) in Search & Destroy.
- [x] DR-A4 Redeploy leaves a carried flag where you were.
- [x] DR-A6 Infected players keep their speed after Redeploy.
- [x] DR-A7 Quitting from a vehicle no longer hides the crosshair and ammo in the next match.
- [x] DR-A8 A gun you buy back in Zombies comes loaded.
- [x] DR-A9 The end after your last life waits while you are paused.
- [x] DR-A10 Round 1 of Search & Destroy says attack or defend, and a joiner hears only its own side.
- [x] DR-A11, B23 A new round starts clean, and survivors keep their killstreak.
- [x] DR-A12 Counter-UAV in the Sandbox weapon menu works.
- [x] DR-A13 Match rules say what the limit counts (menu and multiplayer lobby).
- [x] DR-A14 Best kills are kept for Domination, King of the Hill and Search & Destroy; the Range line shows drill bests.
- [x] DR-A15 Gun Game: a full tie is a draw, the text is true, tiers stop at 12.
- [x] DR-A16 A care package never gives a reward you already hold.
- [x] DR-A17 Sticky grenade kills count as grenade kills.
- [x] DR-A18 Looking at Standard keeps your Overkill guns.
- [x] DR-A19 A match you quit adds nothing to Career; a finished one adds everything once.
- [x] DR-A20 Nothing from the last match hangs behind the menu.
- [x] DR-A21 The Custom Map tile shows what you built.
- [x] DR-A22 The HUD shows only the killstreaks you picked.
- [x] DR-A23 Vests change your speed in Infection, as the loadout screen says.
- [x] DR-A24 The care package help is true and names your own Use key.
- [x] DR-F10 Opening your care package makes the pick-up sound (joiners too).
- [x] DR-A25 A joiner no longer reads "Your team won the round" after losing, or "You're down!" when the host went down.

### Guns, movement and vehicles (`tests/review-combat.mjs`, `tests/review-vehicles.mjs`, `tests/review-combat-mp.mjs`)
- [x] DR-B2 Holding a smoke, flash or sticky no longer blows a frag up in your hand.
- [x] DR-B2b In multiplayer, a joiner who cooks a frag too long now really gets blown up, like the host and solo players.
- [x] DR-B26 Infinite ammo also covers a frag cooked too long.
- [x] DR-B3 A bot, vehicle gunner or joiner who attacks right after spawning can be hurt again. Your own grenade throw ends your protection too.
- [x] DR-B7 The knife no longer hits through walls. Over a low wall and into a jeep it still does.
- [x] DR-B8, B9 A rocket or grenade used while touching a wall goes off on your side of it.
- [x] DR-B10 Closed boxcar doors and vehicles stop grenades. One that lands on a jeep rides along.
- [x] DR-B11 Smoke hides you from vehicle guns, phone auto-fire and aim assist.
- [x] DR-B12 "Passive bots" don't shoot from vehicles or throw frags.
- [x] DR-B14 After the last sniper round, swapping to the pistol doesn't reload the pistol.
- [x] DR-B15 Q (last weapon) works after picking up a gun.
- [x] DR-B17 A resupply no longer takes away the Bandolier's extra ammo.
- [x] DR-B18 Jumps reach the same height, and mounted guns fire at the same rate, at 20 to 144 fps.
- [x] DR-B4 Bot drivers get free when they are stuck.
- [x] DR-B5 Stepping out of a low helicopter doesn't hurt because you got in higher up.
- [x] DR-B6 No kill for a teammate's crash, and none for a hit more than 8 s ago.
- [x] DR-B13 God mode survives your own wreck.
- [x] DR-B16, F4 No engine sound in the pause menu, the final replay or the end screen.
- [x] DR-F5 Helicopters get quieter with distance. Near you, and for the pilot, they sound as before.
- [x] DR-B19 An ATV only runs over what it touches. Jeep unchanged.
- [x] DR-B20 You don't get out of a vehicle on the far side of a wall.
- [x] DR-B21, F7 Vehicles don't respawn inside each other; their graphics memory is freed.
- [x] DR-B22 A bot that dies on its way to a jeep gives the seat up.
- [x] DR-B24 Getting in a vehicle stops the cooking; you keep the grenade.
- [x] DR-B25 Boarding while prone no longer gives a tiny hit box.

### Multiplayer rooms (`tests/review-session.mjs`)
- [x] DR-C1 If your connection blinks and the match ends meanwhile, you land in the lobby with a reason instead of on a frozen map.
- [x] DR-C2 When the host leaves, somebody who is still there takes over, even if the first in line had left.
- [x] DR-C25 Joiners see every bot in its real uniform (team, operator, wave type, zombie, infected), exactly like the host.
- [x] DR-C4 After a host change in a team mode you stay on your side, and so does the score.
- [x] DR-C3 A player the host renamed (BOB2) can take over too and keeps their kills.
- [x] DR-C6 Only the real winner gets Victory; all final boards agree; a joiner gets XP for the winning kill.
- [x] DR-C17 Play again works after a late join, a reconnect or a host change; if someone isn't ready the host sees who.
- [x] DR-C11 Guns, claymores, sentries, care packages and power-ups already out there show up for late joiners.
- [x] DR-C5 A host change in the warm-up still leads to the real match, and the new host's lobby shows the right settings.
- [x] DR-C7 Gun Game keeps your tier and gun over a reconnect or a host change.
- [x] DR-C8 Infection: a reconnect is no cure; if one side is empty for 8 s the match ends or someone new is infected; infected joiners keep their speed after a respawn (new, same cause).
- [x] DR-C9 Search & Destroy: dead stays dead for the round, also after a reconnect.
- [x] DR-C19 A join you gave up can't change the room you are in now.
- [x] DR-F3 Coming back from another app is quiet: no minute of gunfire and grenades at once.
- [x] DR-C22 Joiners get the flag-captured banner and the zone-captured notice.
- [x] DR-C22b "HOST has your flag" instead of "HOST has the your flag" (found on the way).
- [x] DR-C23 Everyone is told that a power weapon is up, not only the host.
- [x] DR-C10 Assists count and give XP for joiners.
- [x] DR-C12 Watching a match counts for nothing in Career, with a neutral "Match over".
- [x] DR-C26 A warm-up never counts as a won match.
- [x] DR-C13 The host opening the gun rack no longer freezes the shared range.
- [x] DR-C14 A surrender vote can't leak into the next match, and only people in the match count.
- [x] DR-D12 As C14: a friend who quit to the lobby no longer blocks a surrender.
- [x] DR-C20 A late watcher follows a host change.
- [x] DR-C15 No more "undefined is taking over".
- [x] DR-C16 Joining while the host is away shows the Host paused note.
- [x] DR-C18 The match after a warm-up starts once.
- [x] DR-C21 Kicked in the lobby: back to the first screen with the reason.
- [x] DR-D11 Time played counts matches you joined.

### Messages from other players (`tests/review-messages.mjs`, `tests/guard.mjs`)
- [x] DR-D1 A host's text can no longer run as part of your page.
- [x] DR-D2 One broken driving message can no longer freeze the host's picture.
- [x] DR-D3 A host can no longer wipe your saved Career.
- [x] DR-D4 No more leftover copies of a player standing around.
- [x] DR-D5 Nobody can be impossible to hit by sending text as a position.
- [x] DR-D6 Hits count no faster than the gun can fire, with wide room for lag.
- [x] DR-D7 A connection that isn't in the player list can't chat or start votes, and gives its seat back after 20 s.
- [x] DR-D8 The host passes on only a grenade's own data.
- [x] DR-D9 Nobody can lay an endless mine field in one life.
- [x] DR-D10 An unknown gun or a huge count from the host can't freeze your picture.

### Phones, menus, offline (`tests/review-menus.mjs`, `tests/review-sw.mjs`)
- [x] DR-E1 With bars on the phone but no answer, the installed game now starts after 5 seconds instead of never.
- [x] DR-E11 On a slow connection the new version is kept for the next start instead of being thrown away every time.
- [x] DR-E12 Opening a picture from the site in a tab no longer replaces the offline game with that picture.
- [x] DR-E2 After Esc, the keyboard works in the pause menu, its Settings and the weapon menu.
- [x] DR-E3 Crosshair sliders can be dragged.
- [x] DR-E4 Reset on a phone keeps the sharp picture, and the next graphics choice sticks.
- [x] DR-E5 The backup reminder no longer sits on top of a match; it is back in the next menu.
- [x] DR-E6 Keyboard users see a focus ring on the main buttons.
- [x] DR-E7 Keyboard and screen reader focus follows every screen and stays on the option just chosen.
- [x] DR-E8 Screen readers say which option is chosen.
- [x] DR-E13 Reset also resets right-click aim and brings touch controls back.
- [x] DR-E14 A second finger brushing the stick no longer stops you.
- [x] DR-E15 You no longer come back lying down or crouched because a thumb was on Crouch at a death or pause.
- [x] DR-E16 Leaving the key bindings page cancels "Press a key".
- [x] DR-E17 Picking a Chinese, Japanese or Korean word with Enter no longer sends the chat (computers).
- [x] DR-E18 A profile with unknown gear no longer kills Deploy and Loadout.
- [x] DR-E19 An invite link says what to do in a browser that blocks site data.
- [x] DR-E20 Menus stay clear of a camera cut-out at the side.
- [x] DR-E22 Sliders, key buttons, killstreak buttons and status lines are read out properly.
- [x] DR-E23 Crosshair Copy says Copied only when it worked.

### Memory, drawing, music (`tests/review-perf.mjs`)
- [x] DR-F1 Playing several maps no longer fills the graphics memory (24 MB per map before).
- [x] DR-F1b A map picked in the menu now shows in sunlight straight away, and a match no longer starts with one dark frame.
- [x] DR-F2 Nothing visible; a little less memory used per map.
- [x] DR-F8 Nothing visible; ping markers no longer leave memory behind.
- [x] DR-F9 Nothing visible; less work per frame.
- [x] DR-F11 Nothing audible; with music at 0 the menu stops making silent notes.
- [x] DR-F6 Smaller stutters when a hostile with a new look comes in, and memory stays level over a long session.

### Second look at the joined branch, and tidy-up
- [x] A joiner's bullets on a vehicle count in full after a lag spike (`NET_LIMITS.vehBurst`). `tests/guard.mjs`.
- [x] Joining late never shows guns, claymores, sentries or care packages twice, and a late watcher always sees the players. `tests/review-session.mjs 2`.
- [x] A power weapon doesn't vanish from a joiner's screen in a busy match. `tests/review-session.mjs 2`.
- [x] A care package and Zombies wall ammo fill the Bandolier too, instead of taking rounds away. `tests/review-combat.mjs`.
- [x] A match that ends while Settings waits for a key no longer rebinds that key. `tests/review-menus.mjs`.
- [x] DR-F12, B27, E24 Dead code: 19 unused imports, unused functions, values and 35 lines of CSS removed; `tests/deadcode.mjs` keeps imports clean.

## Gameplay choices (Brian, 2026-12-22)
Numbers as in his list of 25. Tests: `tests/choices.mjs` (one player, bots) and `tests/review-session.mjs 4` (multiplayer).
- [x] 8A Harbour: the warehouse doors face the middle; bots inside had no way out.
- [x] 9A Zombies: Redeploy costs a life, and the button says so.
- [x] 11A, 19A Match rules and the lobby say that a match with no limits only ends by quitting (no XP), and that a new host starts Survival, Zombies and Search & Destroy again.
- [x] 13B The infected lose their grenades and claymore.
- [x] 14B Search & Destroy: a chopper or gunship leaves between rounds.
- [x] 15B Each gun has its own cooldown: the pistol fires as soon as it is up after a sniper shot.
- [x] 16A A free seat next to an enemy is refused.
- [x] 18B The last other player drops: the match waits 15 seconds. Leave still ends it at once.
- [x] 20B A bot makes way for a late joiner in team modes.
- [x] 21B Joining Search & Destroy in the middle of a round: watch until the next.
- [x] 23A Esc goes back in the menus.
- [x] 24B A draw plays only the draw sound.
Kept as they are: 10, 12, 17, 22, 25. 1 to 7 and 26: see Look choices below.

## From Brian's phone, 2026-12-22 (Infection, Search & Destroy, offline)
- [x] Infection: the infected bots follow the bot skill (`INFECTED` in config.js: speed, sensing, sight, rest, wind-up, reach, damage, health) and survivor bots hold their own. `tests/infection.mjs`.
- [x] Search & Destroy: one bot has the bomb job (plant or defuse) and keeps at it with an enemy in sight. `tests/sndplant.mjs`.
- [x] A match counts as soon as it is over, also when the app is put away during the last replay. `tests/offlinefull.mjs progress`.
- [x] The browser tab and the installed app no longer undo each other's XP and Career. `tests/storage.mjs`, `tests/offlinefull.mjs progress`.
- [x] Offline in full: every page, mode, map, gun, killstreak, the editor, fonts and pictures work after one visit; nothing was missing from the offline copy. `tests/offlinefull.mjs pages` and `maps`.
- [x] Infection on Hard and Elite: survivors hold in about a quarter and a tenth of the matches (`INFECTED`). `tests/infection.mjs`.
- [x] The Offline strip also comes when the connection dies without the device noticing: a light check in the menu, never in a match. `tests/offlinefull.mjs signal`.
- [x] Phone lobby: the rule line is shorter and takes no height. `tests/lobbynote.mjs`.

## Look choices (Brian, 2026-12-22; `tests/looks.mjs`)
- [x] 26 A Phone menu: dark to the right edge; Exit full screen no longer covers the title on narrower phones.
- [x] 1 A Phones: the vehicle panel sits at the bottom centre. 2 A: the ping is left of Pause. 3 A: Spawn protection is beside Chat.
- [x] 4 A Small text (`--ink-faint`) is a little lighter: 4.5:1 or more on the panels.
- [x] 5 B Computers: the kill feed starts under the ping while it shows.
- [x] 6 B People wear their team's accent in all five team modes. 7 B: the aircraft shadow nobody saw is gone.

## Small menu bugs (look review, 2026-12-24; `tests/menuwords.mjs`)
- [x] Controls page: your own keys and killstreaks (it always showed the defaults); in a match, that match's kill counts.
- [x] Every other text that names a key names the player's own: Sandbox and Practice range, Overkill, claymore, grenade, weapon menu, scoreboard, Last weapon, vehicle keys. Phone wording unchanged.
- [x] Loadout: the weapon-slot line is no longer cut off, and stands only over the guns.
- [x] Computers: several points at once no longer run into the hint box. Loading screen: FRONTLINE SQUAD. Solo end screen: "MVP YOU" without "that's you".

## Looks and readability (Brian, 2026-12-24; `tests/looks2.mjs`)
- [x] C1 Phone scoreboard: both sides beside each other in every mode, up to 10 against 10 and 16 players; the touch buttons and the rest of the screen step aside while it shows. Computers get two halves only when the board is too tall for the window (the last rows could not be reached there either).
- [x] C2 All 8 map tiles at once in two rows: main menu (phone and computer) and the phone room (7, without the custom map).
- [x] C3 The score box shows who holds A, B and C, the hill and the bomb sites: blue square yours, red diamond theirs, dark square nobody's, gold circle the bomb. Blue is always your own side in every team mode, also for a player in team 1: armbands, zones, flags, radar and score (Team Deathmatch and Capture the Flag since Brian's yes on 2026-12-24).
- [x] C4 Dark backgrounds behind health, ammo, streak, messages, map name, ping and FPS; 4.5:1 or more in front of a white sky.
- [x] C5 All 8 killstreaks on one computer screen.
- [x] Phones: the streak numbers no longer cover the score on narrow phones, and a short message no longer covers the "Hold Use" line.
- [x] Computers: "+100 Elimination" has a dark background, and the phone banner stands above the "Hold Use" line.
- [x] `tests/touch.mjs` failed at random: aim assist and auto-fire were tested with a crate between player and enemy, depending on the respawn. The game was right.

## Quick answers (Brian, 2026-12-24: "make sure buttons are fast and snappy"; `tests/snappy.mjs`, `tests/slowstart.mjs`)
- [x] Start: the menu shows first and the 3D scene behind it is built after it, piece by piece; the loading screen comes before the font in the download; on a slow connection the kept copy starts after half a second instead of 5 (`web/sw.js`), and a newer version is offered when it arrives.
- [x] Main menu: a map tile lights up at once, and quick taps build only the last map. Loadout opens at once and its gun pictures follow. The bots' walking grid is made while you look over your loadout, so Deploy is quicker.
- [x] The first tap shows before the sound is started. Every button has a pressed look, on phones too.
- [x] Multiplayer code (PeerJS) starts with the Multiplayer screen, not with the game. Joining asks the room service and the relay at the same time, and skips one trip for an id.
- [x] The phone's Back button closes what is open, as Esc does (it left the game, also from Settings or in a match). In a room it stays in the room.
- [x] Nothing asks the network while the page is hidden and offline. Pause has a bigger touch area; it looks the same.

## Check of 2027-01-01 (branch duet/check-0101; `tests/check0101.mjs`, no browser needed)
- [x] CK-1 Domination, King of the Hill and Search & Destroy: every bot gets a spot in the zone it can walk to. On Radar the middles of A and C lie in a fuel tank, and on Harbour and Steelyard some spots were in a crate or wall, so those bots ran straight at the walls.
- [x] CK-2 Macs: a key let go while Cmd is down no longer stays on (walking by itself, a grenade that was never thrown).
- [x] CK-3 Copy-paste codes: a friend who presses Leave really says goodbye. The host used to wait 15 seconds for them to come back.
- [x] CK-4 iPhones: the sound comes back after a phone call or Siri.
- [x] CK-5 "Reduce motion" on the device: banners, the countdown and XP lines show as long as for everyone else (they were gone at once), and the grenade warning no longer flickers.
- [x] CK-6 A blue driver who brushes a teammate isn't slowed down.
- [x] CK-7 Bots wait 5 seconds for a busy ladder at any frame rate.
- [x] CK-8 Joiner messages: a barrel takes one bullet's worth at the gun's rate, only from someone alive; a door opens only for someone near it; asking for the start or pressing Ready over and over can't flood the room.
- [x] CK-9 A killstreak reward with an unknown name from a host is ignored.

## Every browser test in Chromium and Firefox, 2027-01-02 (branch duet/browser-tests-0102)
- [x] Computers at 1280 x 720: the main menu scrolled by 8 px, because "Search & Destroy" stands on two lines and made its row taller. It fits now (`tests/fit.mjs`).
- [x] Tests that failed by chance: `kcvictim` (the shooter could stand outside the map), `ping` (the enemy behind a wall), `w3e` (the near bot ducked under the rail), `gear` and `medals` (a wall or a duck in the way), `vehcrew` (bots had taken every helicopter), `sndplant` (ten rounds are too few to judge, a no is now asked again over thirty). The game was right.
- [x] `tools/in-firefox.mjs` runs any test in Firefox. `mplobby` no longer counts a broken line to the room service as an error.
