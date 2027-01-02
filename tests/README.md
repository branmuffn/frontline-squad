# Headless test harness (Playwright Chromium, SwiftShader)

Setup: `sh tests/setup.sh` (fetches three.js r128 into tests/three.min.js). Playwright is a devDependency (`npm install`); fetch its browser once with `npx playwright install chromium`.

Commands: `bash tests/node.sh` (seconds, no browser), `bash tests/quick.sh` (the everyday one, starts node.sh first), `bash tests/review.sh`, and
`bash tests/all.sh [base|phone|online|features]` (everything, long). `listed.mjs` turns red when a new file is in none of them.

Started by no command: `harness.mjs`, `shot.mjs`, `fakedom.mjs` (helpers), `gorgeshot.mjs`, `kcshot.mjs`, `lineup.mjs`, `loshot.mjs`, `mapshot.mjs`, `objshot.mjs`, `readme-shots.mjs`, `skins.mjs`, `spawnshot.mjs`, `uishot.mjs`, `vehshot.mjs`, `vm.mjs` (they only make pictures), `perf.mjs` (numbers to compare).

- `harness.mjs` — `open({ stub, w, h, touch })` (`touch: true` = phone emulation: touch screen, mobile viewport) boots the standalone build at http://game.local/ with three.js served locally.
  `stub: true` (logic tests): renderer.render/clear/clearDepth replaced on the INSTANCE after boot (r128 defines render
  per instance, a prototype patch does nothing) → ~1 ms/frame. requestAnimationFrame is replaced; advance with `window.__step(n)`.
  Use a small viewport (320×240) for logic tests.
- `shot.mjs` — `shotSession()`: real renderer; `prep(cfg, steps)` deploys at render scale 0.1, `shot(file, fn)` restores scale 1, renders, screenshots.
- `regress.mjs [secs]` — FFA/TDM/Survival/Sandbox × 4 maps: kills, NaN, units stuck in geometry, spawn/pickup nav checks, console errors.
  Keep under ~25–35 s game time per combo or it exceeds the 300 s tool limit.
- `hitbox.mjs [tol] [maps]` — static audit: every bullet-blocking box must hug visible geometry (hull colliders are exact).
- `profile.mjs` — Export/Import profile round trip (download, file import, bad input).
- `fit.mjs [shots]` — every screen at 1024×640/1280×720/1366×768/1920×1080: no page scroll, main button on screen, only `.scroll-list` may scroll (panel body too at 1024).
- `killcam.mjs` (stubbed renderer; pass `shots` for real-render screenshots, which can crash SwiftShader on long runs) — [shots]` — AFK player dies in FFA: replay shows, killer hidden, key skips, free-look drift, respawn still 3 s.
- `kcscope.mjs` — a long-range kill cam shows the killer's view (scope if aiming) first, then follows the round for the last 40% of its flight.
- `kcrespawn.mjs` — a soldier who respawns during your kill cam comes back upright (it used to keep its corpse pose: "invisible" but shooting).
- `sndout.mjs [map]` — S&D with the player out for the round: bots keep fighting (they used to hold fire while the player was dead) and the camera flies free.
- `wheelswitch.mjs` — the mouse wheel switches weapons only when the Settings toggle is on (default off).
- `scope.mjs [shots]` — L96 4×/8× via wheel and Z (true optical FOV), Mk 14 fixed 2×, scope label.
- `lineup.mjs` — screenshots a line-up of soldiers (every gun), a zombie and an infected, standing and running (/tmp/lineup_*.png).
- `vm.mjs [ids]` — first-person gun screenshots (/tmp/vm_<id>.png).
- `vehicles.mjs [shots]` — jeep: Off by default, spawns clear, enter/drive/turn/no wall clipping, seats, gunner fire, exit, bullets stop on hull, destroy + respawn.
- `heli.mjs [shots]` — helicopter: enter, climb, fly, turn to view, no clipping, door-gun arc, bail-out autorotation landing.
- `doorways.mjs` — walks along the Gorge bridge walkway and in/out of every boxcar door with real input (stalls, height jitter); sliding doors: close/open, block, bullets, bots open them.
- `prone.mjs [shots]` — prone toggle, height/eye, crawl speed, no sprint, getting up.
- `vehbots.mjs [secs]` — TDM on Gorge with Vehicles On: bots board, drive, fly, fire; no NaN/errors.
- `perf.mjs [map] [0|1]` — draw calls, triangles and frame ms in TDM with 9 bots, vehicles off/on (SwiftShader: compare runs, not absolute ms).
- `respawnstance.mjs` — a new life starts standing: a Crouch left on (phone toggle or held key) is let go at the respawn; bots too.
- `touchrecoil.mjs` — phones: recoil returns to where you aimed, sniper/marksman kick halved; computers unchanged.
- `phonekeys.mjs` — phones show no keyboard hints (F for killstreaks, Press Esc...) on any screen, streak banner, pause, armory or death; computers still show F.
- `pace.mjs` — node only, no browser: the FPS cap holds its number on 60 / 90 / 120 / 144 Hz screens, no cap draws every refresh, auto resolution lowers on a slow stretch and recovers, ignores a long pause, never flaps (PF-1, PF-2).
- `p5.mjs <mode> <map> [secs]` — quick run of a Phase 5 mode.
- `mp.mjs <mode> <map> [secs]` — two pages (host + joiner) connected with manual codes: sync, hit/kill claims, hurt, death/respawn, grenades, Zombies buying, FFA/TDM teams, PvP, drop handoff, end + rematch. `SHOT=1` saves /tmp/mp_lobby.png and /tmp/mp_client.png.
  `FPS_LOOPBACK=1` (all `mp*.mjs`) connects the two pages over 127.0.0.1 instead of the LAN address. Use it where a firewall
  drops UDP to headless Chromium (the macOS firewall on the M14). Test-only: real play never sets it.
- `bots.mjs [secs]` — bot skill 1–10 (monotonic AI numbers, bands, legacy difficulty), every "Bots may" rule off is obeyed, No bots.
- `uishot.mjs [w] [h]` — screenshots of the main menu (bot rules card open) and the MP lobby (/tmp/ui_*.png).
- `mp3.mjs [mode] [map] [secs]` — host + 2 joiners: ready gate, unique names, chat relay (lobby + HUD), TDM team dealing, skins, pings on the scoreboard, joiner-vs-joiner hits, kick.
- `mpstreaks.mjs` — joiner earns UAV/mortar/sentry from the host, deploys them through the host; strikes, sentries and sentry bursts mirrored.
- `kcshot.mjs [gun|snipe|mortar]` — kill cam screenshots at the killing shot (/tmp/kc_*.png): killer's eyes + slug, sniper bullet-follow camera, orbit view.
- `vehcrew.mjs` — shots to kill a jeep driver / helicopter pilot through the hull, frag hurts a crew, hull damage.
- `mpveh.mjs` — vehicles in MP on Gorge: same vehicles, joiner boards via the host and drives (host follows), seats mirrored, exit, joiner hits hull + crew, wreck and respawn mirrored.
- `rev3a.mjs` — match limits (no limit / custom), pickups toggle, Standard slots (rifle into the sidearm slot).
- `ladder.mjs [map]` — no accidental grabs (brushing past, backing into it), deliberate climb, unit above blocks, bot gives way (maps with ladders).
- `gorge.mjs` — chutes: braking (walk backwards) survivable, unbraked/steep lethal; bots path up the zig-zag stairs; boxcar hatches.
- `gorgeshot.mjs` — screenshots of the Gorge cliff routes (/tmp/gorge_right.png, /tmp/gorge_left.png).
- `finale.mjs` — end-of-match replay plays ("Final kill"), runs to the end screen, any key skips.
- `gear.mjs` — heavy vest damage, grenadier, flashbang stun + white-out, smoke, sticky sticks, claymore trips, light vest speed, bandolier ammo.
- `loshot.mjs [w] [h]` — loadout screenshots (gun, vest, operator tabs; TABS=…, OP=ava) to /tmp/lo_*.png.
- `medals.mjs` — no-scope, 360 no-scope, quickscope, nutcracker (groin zone).
- `streaks3c.mjs` — picks + kill counts, care package drop/open, airstrike, attack chopper (shot down), counter-UAV, gunship.
- `range.mjs [shots]` — practice range: own map, dummies at marks, movers, damage numbers, pop back up, no XP, armory.
- `mplate.mjs` — late join into a running match, rejoin keeps score, spectator (follow cam, snapshots, no unit).
- `mpmodes.mjs [mode]` — multiplayer Gun Game tier-up, Infection turning a joiner, CTF joiner grabbing the flag.
- `mpmigrate.mjs` — host quits mid-match: succession list, first joiner re-hosts with time, team scores and kills kept.
- `mpdrop.mjs` — a joiner's own link drops mid-match: it reconnects to the same room instead of taking over (A); when the broker says the room is gone the first in line takes over and keeps the others' scores (B); `ROOM=1` (needs internet) also rejoins over the real room-code broker (C). `FPS_LOOPBACK=1` on the M14.
- `skins.mjs` — screenshot of skin combinations (/tmp/skins.png).
- `power.mjs` — B0: quality presets, migration to Balanced, low-power menus (30 renders/s), perf readout, settings UI (/tmp/settings_b0.png).
- `persist.mjs` — PH-8 (option C, Brian 2026-12-10): the "keep my data" storage request never pops a question at the first tap. Firefox waits for Export profile; Chromium/Safari ask silently at the first tap; 'denied' is never asked again. Rule (node) + the real build with a fake navigator.storage.
- `phonehosttest.mjs` — Q14 (Brian 2026-12-10): the hidden test link `?phonehost=1` shows Host on phones for that tab only (with the keep-this-tab-open note); without it phones keep "Host from a computer; phones can join."; computers unchanged.
- `zsurvive.mjs [secs] [diffs] [map]` — B1: a stand-still pistol 'turret' player per Zombies difficulty: rounds, first death, game over, zombie speed vs your sprint.
- `mpmodes.mjs zombies` — co-op revives: joiner downed, host revives, joiner revives host, bleed-out uses a life.
- `kcvictim.mjs` — B2: kill cam victim visible while the slug flies, falls after it lands (60 m L96, 15 m M4).
- `walls.mjs [maps] [step]` — B3: every standable spot vs the visual geometry (rocks, skins, roofs, props): your centre must never be inside something that looks solid. All maps must report 0 gaps.
- `rack.mjs` — B5: range rack (multi-select, carried at once, 1-9 keys, survives respawn, saved, all/clear); /tmp/rack.png.
- `mp12.mjs [joiners] [big]` — B6: host + 11 (or 15 with big=1) joiners: all join, match runs, bots trimmed, host upload per joiner. Host frame ms isn't measurable headless (fake clock).
- `xhmvp.mjs` — crosshair editor + share codes, MVP card (/tmp/xh.png, /tmp/mvp.png).
- `ping.mjs` — pings: enemy / here / danger markers and callouts.
- `drill.mjs` — range flick + tracking drills, bests.
- `mpvote.mjs` — ping relay to the team, /votekick, /surrender (host + 2 joiners).
- `mpwarm.mjs` — warm-up without ready, back to lobby, real match, no XP.
- `mappreview.mjs` — main-menu map previews fill their square (long maps: half trimmed, half squashed) and are 256 px (in quick.sh).
- `snappy.mjs [chromium|firefox]` — quick answers (2026-12-24), on a real clock: the menu shows before the 3D scene is built, a map tile lights up before its map is built and quick taps build only the last one, Loadout opens before its gun pictures are drawn, the bots' grid is ready before the second Deploy, solo play starts no multiplayer code, Back closes what is open.
- `slowstart.mjs [chromium|firefox]` — a site that answers after 2.5 s: run `sh scripts/site.sh` first. The kept copy starts without the wait; a newer version starts by itself while nothing was touched and asks first otherwise.
- `looks2.mjs` — Brian's looks of 2026-12-24: scoreboard in every mode up to 10 v 10 and 16 players (phones and computers), all 8 map tiles, the signs in the score box, contrast of the match screen, all 8 killstreaks (in quick.sh).
- `mpmatrix.mjs [a|b|c]` — test grid through the real lobby buttons (c also: host just watches; phones get no Host button): (a) every phone/laptop pairing with Start, rematch, Warm-up and Watch (`ROOM=1` also over the real room-code broker, needs internet), (b) every multiplayer mode on every map, (c) lobby settings (vehicles, no bots, same team, room size 16, pickups/power off, limits, bot skill and rules, Zombies difficulty). ~10 min for all three; `FPS_LOOPBACK=1` on the M14.
- `mplobby.mjs` — multiplayer through the real lobby buttons, phone host (touch, 915x356) + laptop joiner and the other pairings: Map list filled and the pick reaches the joiner, Ready -> Start, Warm-up, a spectator (list says "spectating", goes in watching in every MP mode, stays out after quitting), a lost start message heals.
- `relay.mjs` — built-in relay + phone host mode (one page at a time, no 3D drawing): `/api/turn` asked once per session and cached, no relay (204) or a slow one never holds up a room, the screen is kept awake in a room and let go on leaving, a phone host starts with 3 bots (FFA) and says so, a laptop host keeps its pick.
- `spawnsep.mjs` — nobody spawns inside another soldier (every mode x map). `spawnshot.mjs [mode] [map]` screenshots the countdown.
- `kczombie.mjs` — Zombies kill cam: orbit + claw swipe (/tmp/kc_zombie.png).
- `w3e.mjs` — 3e weapons: SCAR-H/Vector/crossbow hit, GL bursts, rail through two people, attachments (mag 45, recoil 0.75), power pickups spawn.
- `objshot.mjs [mode]` — screenshot of an objective zone.
- `endboard.mjs` — end-screen board in every mode, Infection timer win goes straight to the end screen.
- `veh3f.mjs` — ATV ride + Kestrel climb/fly on Gorge (/tmp/veh3f.png). `mapshot.mjs <map>` — map screenshots.
- `mapsmoke.mjs <map>` — new-map smoke (spawns/pickups clear, 4 modes run). `vehshot.mjs` — ATV/Kestrel look.
- `navworker.mjs` — real-time page (no fake clock): bots path via the worker.
- `editor.mjs` — map editor: place/rotate/remove/undo, colliders, spawns, test-play with bots (/tmp/editor.png).
- `quick.sh` — smoke suite: build, power, regress 6, mp. Run with `bash tests/quick.sh`; exits non-zero if the build or any test fails
  (bash `pipefail`, so `node … | tail -1` keeps the test's exit code). Every pass/fail test sets a non-zero exit code on FAIL;
  measurement and screenshot scripts (`perf`, `*shot`, `lineup`, `loshot`, `skins`, `vm`, `readme-shots`) always exit 0.
- `ship.sh "msg"` — build standalone + vite, commit, copy HTML to /mnt/user-data/outputs, re-zip project (no node_modules/dist).
  Then publish the artifact (Artifact tool, same URL).

Gotchas: set `__frontline.input.freeLook = true` before Deploy; scripted mouse events nudge free-look yaw, so reset yaw before
firing tests; dispatch key events on `window`; Escape pauses via window keydown; `G.player` is a new object each deploy.
- `touch.mjs` — phone touch controls: hidden on desktop; on a 915×412 touch screen the stick moves (rim = sprint, half push = slower), right-side drag looks, every button works (fire + slide to aim, aim, reload, crouch/prone, jump, grenade cook/throw, weapon switch, scoreboard, Use only with a prompt, pause/resume without mouse lock), light aim assist slows turning over an enemy, Balanced graphics at 2x sharpness on first start (once, touchV 2), the stick shows SPRINT at the rim, every menu screen keeps its main button on screen and the Loadout button bar stays narrow, portrait shows the rotate message. Finger events reach the page on the next real frame, so the test waits ~35 ms after each.
- `usehold.mjs` — phone Search & Destroy: on a bomb site the 'Hold Use to plant' hint and the Use button show, a quick tap acts once, holding Use shows 'Planting… N%' and plants, the key is let go on lift (GP-1, GP-2).
- `phoneui.mjs` — phone back buttons (top-left "‹ Back" on every screen, goes where Done / Leave went, floating Done hidden, Back stays visible when a panel scrolls), phone wording (Tap Streak, no "press B", touch Controls list, no Map editor), phones start a match looking level even after Android's tap mouse-moves; computers unchanged (Done buttons, key texts, mouse look).
- `offline.mjs` — offline play (2026-12-20): run `sh scripts/site.sh` first. The game is kept on the device, starts with the connection cut, the offline strip sits under the logo covering nothing and folds to a thin band, Multiplayer is greyed out and explains why, a solo match starts. `node tests/offline.mjs firefox` for Firefox.
- `offlinefull.mjs chromium|firefox cut|hang progress|pages|maps|signal`: run `sh scripts/site.sh` first. After one visit to the menu, with every request failing (cut) or never answered (hang): progress is kept after closing, reopening online and an update; every page, gun, killstreak, the editor, fonts and pictures; every mode and map.
- `looks.mjs`: Brian's look choices of 2026-12-22 measured: no HUD box covers another on phones (915×412, 800×360, 640×360), contrast of small text, kill feed under the ping, team accents, no chopper shadow.
- `lobbynote.mjs`: the lobby's rule line on phones takes no height, is not cut off and covers nothing.
- `infection.mjs [matches]`, `sndplant.mjs [matches]`: whole Infection and Search & Destroy matches in fast time (about a minute each) at several bot skills: who wins, how often the infected die, how often bots plant and defuse.
- `phonefit.mjs` — every menu / loading screen at five phone sizes (915×412, 915×356, 915×330, 740×360, 667×320): no control past the screen edge or cut off (scroll lists excepted), no "…" labels, Back on screen, no sideways page scroll. `node tests/phonefit.mjs /tmp/shots` saves a screenshot of each.
- `menulayout.mjs` — Brian's menu layouts at phone (915×330, 915×412) and computer (1366×768, 1920×1080) sizes: phone main menu in two columns with no scrolling, every Settings tab shows only its page and fits without scrolling (no Key bindings tab or mouse sensitivity on touch), Loadout in three columns with only the choices list scrolling and all 9 slots plus Done on screen.
- `stamina.mjs` — sprint stamina: a full bar lasts ~6 s of sprinting, then winded (no sprint) until it refills to 30%; it refills only after a 1 s rest; the gold bar under health shows only while not full (numbers: `STAMINA` in config.js).
- `storage.mjs` — node only, no browser: profile load and import rules in `core/storage.js`: Career medals kept, Match rules defaults for every mode, bad imports (unknown mode, map, Zombies difficulty, huge counts) reset to safe values (GP-3, GP-4, GP-5).
- `mpnode.mjs` — multiplayer session rules in node, no browser: succession order and phone host bot cap (MP-2), timer shift on a host clock reset (MP-5), kills/deaths/health past 255 in the snapshot codec, with ordinary units still 20 bytes (MP-15).
- `mpsession.mjs` — multiplayer session edge cases with manual codes and a faked broker: quitting during a host hand-over and spectators (MP-3), failed joins (MP-4), the host's tab hidden (MP-5), quick rejoins (MP-13), room full / closed messages (MP-6), kicks (MP-14), screen wake lock (MP-17).
- `ice.mjs` — connection helpers with no browser: manual-code waits start at Accept and close the link on time-out (MP-7), the relay ask is retried and read per connection (MP-9), a short STUN/TURN list (MP-16).
- `turnapi.mjs` — the relay login function in node with a fake request and a stubbed fetch: GET only, only the game's own site gets a login, 1-hour logins (MP-10), a short STUN/TURN list (MP-16). The free-limit cap (Brian 2026-12-10): no login at 800 GB of relay traffic in 31 days, fail closed when the usage check fails, the check reused for 5 minutes. The per-player limit (Brian 2026-12-15): 20 logins per visitor IP per hour, 429 past that, refused requests don't count, an IPv6 /64 is one visitor, bounded memory; the login lasts the reuse window plus the longest timed match.
- `guard.mjs` — host-side checks on joiner messages in node: no heal by fall, hits within the weapon's max, grenades/rockets counted per life and paced, vehicle damage paced, shots in the sender's own name, one drop per floor pickup, Zombies half price from the host's record (MP-11), ids and indexes range-checked (MP-12).
- `check0101.mjs`: the January 2027 check, whole matches in plain node: bots' spots in Domination, King of the Hill and Search & Destroy on every map, the Mac's Cmd key, Leave after copy-paste codes, sound after a phone call, "Reduce motion", a teammate in front of the jeep, bots waiting at a ladder, and barrel / door / start / Ready messages from a joiner (CK-1 to CK-9).
- `helptexts.mjs`: help texts against the numbers they name (match limits, killstreak times, vests, belts, how long the M4A1 and the AK-47 take to kill, claymores), and no fixed key letter in a description. Plain node, part of `node.sh`.
- `mpguard.mjs` — two pages: a modified joiner's bad messages (heal by fall, 1000-damage hit, grenade flood, rocket without a launcher, shot in a bot's name, RPG from nowhere) are ignored by the host (MP-11), as are out-of-range and `__proto__` ids (MP-12).
- `fullscreen.mjs` — phones ask for full screen from Join, Watch, Ready, Deploy (before the map is built) and Resume; Join without a code and computers never ask (PH-2).
- `phonecss.mjs` — node only, no browser: the phone-only CSS and page rules from the find pass are in place and computers are unchanged: no pinch zoom, no pull-to-refresh, short-phone Weapons button clear of 180° Turn, gun pictures without the image menu, menu buttons that grow with Firefox font scaling, hover looks only with a mouse, a valid Exit full screen font, no menu blur on phones (PH-4, PH-5, PH-6, PH-9, PH-10, PH-11, PH-12, PF-5).
- `dispose.mjs` — node only, no browser: the dispose helper frees an object's own geometry, materials and textures once, leaves shared ones alone (cached gun and vehicle models, claymore body, smoke texture, sprite quad), and every removal point uses it (PF-3).
- `gpumem.mjs` — GPU memory (renderer.info, one real frame each) does not climb over CTF, Zombies and S&D rematches or yard/outpost map switches; a taken power-up frees its mesh (PF-3).
- `zombierules.mjs` — node only, no browser: Zombies revive counts real frame time and the round-break banner and wait use the same `ZOMBIES` numbers in config.js (GP-9).
- `clip.mjs` — copying a manual code reports whether the clipboard really took it, and the lobby says "copied" only then, else "Tap the code box and copy it" (MP-8).
- `touchcancel.mjs` — phone: a cancelled touch only lets go (no reload, no tap-to-fire shot, no crouch toggle), and a button held through death and respawn does nothing on lift; normal taps still act (PH-7).
- `framechurn.mjs` — node only, no browser: ally name tags write to the page only when something changes, and the per-frame array copies (live-bot count, revive human list, phone pointer copies) are gone (PF-4).
- `favicon.mjs` — node only, no browser: index.html and the built one-file game have one inline SVG tab icon that loads nothing from the network (LK-1).
- `docsfresh.mjs` — node only, no browser: ARCHITECTURE.md, ONE_PAGER.md, README.md and overview.html match the code on the TURN relay (/api/turn), the master record (git, not the ship.sh zip) and hosting (Vercel; Netlify only as history) (LK-2).
- `docnumbers.mjs` — node only, no browser: README.md, docs/overview.html and docs/ONE_PAGER.md give the same modes, maps, room size and test-script numbers, and they match the code (LK-3).
- `names.mjs`: node only, no browser (a small fake page, `fakedom.mjs`): no name or number the player reads shows "undefined", "null", "NaN" or "Infinity": kill feed, death screen, bot callsigns past 14, joiner kill lines when a player just left, Domination / KotH "No limit", Gun Game tiers, Survival wave break, times and pings (KF-1 to KF-4, SW-1 to SW-5).
- `fakedom.mjs`: not a test; a tiny stand-in for document, window and localStorage so game modules can be imported in node.
- `review.sh`: every test of the December 2026 deep review (the DR-* items in docs/PLAN.md) one after the other; run it with `bash tests/review.sh` after a build. The files it runs:
  - `review-modes.mjs`: match flow and mode rules (respawn countdown, Search & Destroy clock and rounds, Redeploy, Zombies buy back, care package, Career, Gun Game end).
  - `review-combat.mjs`, `review-vehicles.mjs`, `review-combat-mp.mjs`: guns, grenades, knife, spawn protection, ammo and jump height at every frame rate; vehicles (exits, wrecks, sound, bot drivers); the same rules between a host and a joiner.
  - `review-session.mjs 1 | 2 | 3 | 4`: joining, reconnecting, host change, watching, warm-up, Play again (manual codes, no internet needed); 4 is the multiplayer half of the choices below.
  - `choices.mjs [15B]`: the gameplay choices of 2026-12-22 for one player and bots (Harbour doors, Redeploy in Zombies, rule lines, infected gear, streak aircraft between rounds, a cooldown per gun, enemy vehicles, Esc in menus, the draw sound).
  - `review-messages.mjs`: broken or made-up messages from another player change nothing and never freeze the picture; honest play is never refused.
  - `review-menus.mjs`: menus by keyboard and screen reader, phone stick and Crouch, saved settings, invite links.
  - `review-perf.mjs`: graphics memory over map changes and rematches, shadows, particles, soldier looks, menu music.
  - `review-sw.mjs` (node only, no browser): `web/sw.js` with a pretend cache and network: weak signal, slow site, new version, wrong pages, moving over from the older worker.
- `deadcode.mjs` (node only, no browser): fails when a file in `src/` imports something it never uses.
- `menuwords.mjs`: the Controls page shows your own keys and killstreaks, so does every other text that names a key (phone wording unchanged), the weapon-slot line in Loadout is whole and only over the guns, the points list stays above the hint box, the loading screen's name, the solo MVP line (in quick.sh).
