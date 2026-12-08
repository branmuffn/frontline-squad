# Find-only bug and quality pass, December 2026

Commit checked: `e2aa9a9` on `main` (2026-11-21). No game code was changed and no tests were added. Line numbers below are for that commit, and paths are under `src/` unless they say otherwise.

## Summary

51 findings: 4 High, 21 Medium, 26 Low.

| Area | High | Medium | Low | Total |
| --- | --- | --- | --- | --- |
| Gameplay (GP) | 1 | 6 | 7 | 14 |
| Multiplayer and WebRTC (MP) | 1 | 9 | 7 | 17 |
| Phone layout and touch (PH) | 0 | 5 | 7 | 12 |
| Performance (PF) | 2 | 1 | 2 | 5 |
| Links, docs and console (LK) | 0 | 0 | 3 | 3 |
| **Total** | **4** | **21** | **26** | **51** |

Fix these first:

1. **GP-1 and GP-2:** on phones you can't plant, defuse or revive, and the S&D prompts never show for anyone.
2. **PF-1 and PF-2:** auto resolution only ever goes down, and the 60 fps cap gives 45 fps on a 90 Hz phone. Together they can leave a Pixel at 50% sharpness. That may be the "too blurry" problem.
3. **MP-1:** a joiner whose own connection drops acts as if the host left, so it re-hosts alone or gets stuck.

## How this was checked, and how far to trust it

**What actually ran:**

- `npm install` worked.
- `node scripts/build-standalone.mjs` built `dist-standalone/frontline_solo_ops.html` (1412.6 KB). `npx vite build` built too. I put the built file back as it was, so this branch only adds the report.
- `node tests/buildlabel.mjs`: 4 of 4 passed.
- The `merge()` function from `core/storage.js`, run in node, confirmed GP-3.
- The live site https://frontlinesquad.vercel.app loads (title "Frontline: Solo Ops", no favicon link), and the portfolio link https://briantea.vercel.app loads.

**What could not run:**

- **Every other test** (`bash tests/quick.sh` and the 80+ Playwright scripts). This cloud workspace blocks Playwright's browser downloads (`npx playwright install chromium firefox` fails with "Failed to download Chrome for Testing 158.0.8127.18 ... connect ECONNREFUSED 127.0.0.1:1"), and no other Chromium or Firefox is installed. So this pass has no test results beyond the build and buildlabel. Running `bash tests/quick.sh` on the M4 is the next step.
- **Playing the game.** The cloud browser I could use has no WebGL, so the live site stops at its own "couldn't start 3D graphics (NO_3D)" screen. That screen is the environment's limit, not a game bug.
- **No Firefox for Android check on a device or in Gecko.** The Firefox points below come from reading the code against how Gecko behaves.

**So every finding below comes from reading the code.**

- **Re-checked line by line:** GP-1, GP-2, GP-3, GP-4, GP-7, MP-1, PF-1 and PF-2. The PF-2 math is checked; whether Firefox runs at 90 Hz on the phone still needs the phone.
- **The rest:** traced through the code with the file and line given. Treat them as strong leads, not confirmed repros.
- Each finding's "Checked" line says which kind it is.

---

## Gameplay (GP)

### GP-1. Phones can't plant, defuse or revive, because the Use button can't be held
- **What happens:** On touch, Use only acts when the thumb lifts. It then presses and releases the key in the same instant (`core/touch.js:120` puts `use` in DEFER, and `:143` and `:189` call `tap('interact')`). Plant (3 s), defuse (5 s) and Zombies revive (3 s) all need the key held across frames (`game/objectives.js:15`, `:161`, `:170`; `game/modes.js:301`, `:361`), so they never start. This looks like a side effect of the "act on lift" change of 2026-11-16, since PLAN.md promises "Hold USE to plant".
- **Steps to reproduce:**
  1. On a phone, play Search and Destroy as an attacker.
  2. Stand on site A and hold Use: nothing happens.
  3. Or play Zombies co-op on a phone and hold Use next to a downed teammate: nothing happens.
- **Who sees it:** Every phone player (solo, host and joiner), including Firefox on Android.
- **Severity:** High.
- **Suggested fix:** Take `use` out of DEFER, or press the key when the finger lands on Use and release it when the finger lifts.
- **Checked:** Code, re-checked.

### GP-2. Search and Destroy prompts are erased every frame
- **What happens:** S&D writes "Hold E to plant", "Planting… 40%" and "Defusing…" during `updateMatch` (`game/objectives.js:163`, `:172`, `:181`, `:182`). Later in the same frame, `entities/worldprops.js:127` overwrites the prompt with an empty string, because the S&D hook has no `prompting: true` (Zombies has one, `modes.js:310`).
  - Nobody sees the plant or defuse prompt or the progress.
  - On phones the Use button only shows while the prompt has text (`core/touch.js:300`), so Use is also hidden at bomb sites.
  - `objectives.js:14` builds its own key name, so it would read "E" on phones instead of going through `hud.keyName`.
- **Steps to reproduce:** Solo S&D as an attacker, then walk onto site A. No prompt appears.
- **Who sees it:** Everyone in S&D; phone players are hit hardest.
- **Severity:** Medium.
- **Suggested fix:** Add `prompting: true` to the S&D hook, and use `hud.keyName('interact')` in `objectives.js`.
- **Checked:** Code, re-checked (frame order in `main.js:317` and `:334`).

### GP-3. The Career medal case is emptied on every reload and every profile import
- **What happens:** In `core/storage.js:61-62`, the `__open` branch copies the saved medals. The next line is a plain `if`, so it then replaces them with `merge(b, s)`, which returns `{ __open: true }`. Line 77 deletes `__open`, which leaves `{}`. I ran the function in node: a saved `{ headshot: 3 }` comes back as `{ "__open": true }`.
- **Steps to reproduce:**
  1. Earn any medal.
  2. Open Career and note the count.
  3. Reload the page: the count is 0.
- **Who sees it:** All players.
- **Severity:** Medium.
- **Suggested fix:** Change line 62 to `else if`.
- **Checked:** Code plus the node run.

### GP-4. Match rules in solo Domination, King of the Hill and S&D throw an error, and the highlighted default is wrong
- **What happens:**
  - The lobby defaults (`core/storage.js:43`) have no `limits` entries for `dom`, `koth` or `snd`. Clicking a score or time limit runs `L.limits[L.mode][k] = ...` (`ui/menus.js:112`) on `undefined`, which throws a TypeError in the console, and the choice is not kept.
  - Before any click, the card highlights the first option (for example Dom 100), not the real default (Dom 150, KotH 120, S&D 4 rounds, 10 min).
  - The squad size for these modes is also not saved, since `counts` has no entry for them.
- **Steps to reproduce:**
  1. Main menu, pick Domination, open Match rules.
  2. Tap 250. The console shows a TypeError.
  3. Deploy: the HUD still says first to 150.
- **Who sees it:** Solo players of those three modes.
- **Severity:** Medium.
- **Suggested fix:** Add `dom`, `koth` and `snd` to the `limits` and `counts` defaults. In `menus.js` use `(L.limits[L.mode] ||= {})` and show the real default, as the MP lobby does.
- **Checked:** Code, re-checked.

### GP-5. A bad profile import can leave the game stuck on its error screen
- **What happens:** `fromSaved` (`core/storage.js:56-66`, `:105-116`) checks types only.
  - An unknown `lobby.mode` (hand-edited, or from a newer build) makes `MODES[L.mode].desc` throw at boot (`ui/menus.js:66`). The bad profile stays in localStorage, so the error returns on every visit.
  - A huge `lobby.counts.tdm` asks for hundreds of bots (`game/match.js:73-74`) and freezes the tab.
  - An unknown `lobby.map` breaks the Loadout screen (`menus.js:274`).
- **Steps to reproduce:**
  1. Career, Export.
  2. Change `"mode":"ffa"` to `"mode":"x"` in the file.
  3. Import it. After the reload the game doesn't start.
- **Who sees it:** Anyone moving a profile between versions or editing one.
- **Severity:** Medium.
- **Suggested fix:** In `fromSaved`, reset mode, map and zdiff to defaults when they aren't known ids, and clamp counts to each mode's range.
- **Checked:** Code.

### GP-6. A player who quits mid-match leaves a ghost that keeps a CTF flag or a vehicle seat
- **What happens:** `removeRemoteUnit` (`net/net.js:387-391`) takes the unit out of `G.units` but never marks it dead or takes it out of its vehicle.
  - CTF only drops a carried flag when the carrier is not alive (`game/modes.js:142`), so the flag stays "taken" for the rest of the match.
  - Seats are only freed when the occupant is dead or has left the vehicle (`entities/vehicles.js:525`), so the seat stays blocked.
- **Steps to reproduce:**
  1. Multiplayer CTF.
  2. A joiner grabs the enemy flag, then closes the tab.
  3. The flag never comes home. The same happens if a joiner is driving the jeep.
- **Who sees it:** Everyone in that room.
- **Severity:** Medium.
- **Suggested fix:** In `removeRemoteUnit`, set `alive = false`, call `exitVehicle(u)`, and drop or return any flag it carries.
- **Checked:** Code.

### GP-7. Bots stop crewing vehicles after a rematch
- **What happens:** `let crewAt = 0` (`entities/vehicles.js:617`) is never reset. `G.now` starts again at 0 each match, so after a 10-minute match no crews are assigned until the next match also reaches about 600 s (`:537`).
- **Steps to reproduce:**
  1. TDM on Cascade Gorge with Vehicles On.
  2. Play to the time limit, then press Play again.
  3. Bots never board.
- **Who sees it:** Solo players and multiplayer hosts with vehicles on.
- **Severity:** Medium.
- **Suggested fix:** Reset `crewAt = 0` in `resetVehicles()`.
- **Checked:** Code, re-checked.

### GP-8. A timed Sandbox match ends as "Overrun, wave 0" and counts toward Career
- **What happens:** Sandbox has no hook, so the end screen falls to the Survival branch (`game/match.js:342-345`). `progression.js:68` then adds the match to Career stats, although the menu says nothing in Sandbox counts (`ui/menus.js:139`).
- **Steps to reproduce:** Sandbox, Match rules time 5 min, then wait for the timer.
- **Who sees it:** Sandbox players.
- **Severity:** Low.
- **Suggested fix:** Give Sandbox a neutral "Time's up" result, and skip Career updates for Sandbox and Range.
- **Checked:** Code.

### GP-9. Zombies revive speed depends on frame rate, and the round-break text is off by 2 s
- **What happens:**
  - `reviveTick(1 / 60)` runs once per frame (`game/modes.js:422`), so the 3 s revive takes about 6 s at 30 fps (the phone battery cap) and about 1.25 s at 144 Hz.
  - The banner says "Next round in 8 seconds" while the code waits 10 (`:398`).
- **Steps to reproduce:** Revive a teammate with the 30 fps cap on, and time it.
- **Who sees it:** Zombies co-op players; the host's frame rate decides it for everyone.
- **Severity:** Low.
- **Suggested fix:** Pass `dt` through to `reviveTick(dt)`, and use one constant for the round break.
- **Checked:** Code.

### GP-10. Multiplayer Infection never picks a joiner as patient zero, and a watching host can leave nobody infected
- **What happens:** `hook.setup` runs (`game/match.js:92`) before the remote units exist (`:94`), so patient zero is always the host or a bot. If the host is only watching and was picked, nobody is infected.
- **Steps to reproduce:** Host Infection with "host just watches" and no bots, then start. Nobody is infected.
- **Who sees it:** Multiplayer Infection rooms.
- **Severity:** Low.
- **Suggested fix:** Pick patient zero after remotes are made and after the host-watch step, from every playing unit.
- **Checked:** Code.

### GP-11. Teammate name tags only show over bots
- **What happens:** The ally tag loop goes over `G.bots` only (`ui/hud.js:293`). Joiners have no bots locally, and human players are never in `G.bots`.
- **Steps to reproduce:** Multiplayer TDM. Look at a human teammate, from the host or a joiner: no tag.
- **Who sees it:** Multiplayer players.
- **Severity:** Low. It may be by design, but PLAN.md doesn't say so.
- **Suggested fix:** Loop over `G.units` (skipping yourself) with the same team test.
- **Checked:** Code.

### GP-12. Map editor undo removes the wrong piece after a delete
- **What happens:** Undo of "add" pops the last object (`game/editor.js:48`). Undoing a delete pushes the deleted piece to the end, so the next undo removes that piece instead of the one you added.
- **Steps to reproduce:**
  1. Place piece A.
  2. Delete an older piece B.
  3. Press Z twice: A stays and B is gone.
- **Who sees it:** Map editor users.
- **Severity:** Low.
- **Suggested fix:** Record the added object and remove it by identity on undo.
- **Checked:** Code.

### GP-13. A delayed end-of-match timer can end the next match
- **What happens:** `setTimeout(() => endMatch(...), 1600)` (`game/match.js:194`, `:202`, and a 300 ms one at `:207`) doesn't check that it's still the same match.
- **Steps to reproduce:**
  1. Survival: lose your last life.
  2. Within 1.6 s, press Esc, then Restart.
  3. The new match ends at once.
- **Who sees it:** Solo players who restart quickly.
- **Severity:** Low.
- **Suggested fix:** Capture the match first: `const m = G.match`. Then in the timer, `if (G.match === m) endMatch(...)`.
- **Checked:** Code.

### GP-14. Sliding doors keep their open or closed state into the next match on the same map
- **What happens:** The map is cached (`world/maps/index.js:28`), and `resetWorldProps` (`entities/worldprops.js:28`) resets barrels but not doors.
- **Steps to reproduce:**
  1. Cascade Gorge: close a boxcar door.
  2. Play again on Gorge: the door is still closed.
- **Who sees it:** Players who replay Gorge.
- **Severity:** Low.
- **Suggested fix:** Reset each door to its map value in `resetWorldProps`.
- **Checked:** Code.

---

## Multiplayer and WebRTC (MP)

### MP-1. A joiner whose own link drops acts as if the host left
- **What happens:** When the link closes mid-match, `attach`'s close handler runs host migration whenever a succession list exists (`net/net.js:237-244`). `S.leaving` is never set anywhere, so the check does nothing. The joiner can't tell "the host left" from "my own Wi-Fi died", and this often happens after the host's watchdog drops a silent joiner (`:153`).
  - If the joiner is first in line, it opens a new room and plays alone with bots while everyone else carries on in the real room.
  - Otherwise it tries the next room code 9 times and stops on an empty map with no message.
  - The "rejoin keeps your score" path is never used here.
- **Steps to reproduce:**
  1. Room-code match: computer host plus two joiners.
  2. On the first joiner's phone, switch apps or turn Wi-Fi off for 20 s, then come back.
- **Who sees it:** Joiners, phones most of all.
- **Severity:** High.
- **Suggested fix:** On an unexpected close, first try to rejoin the original room code for a few seconds. Only migrate after a "closed" message, or when the original code is gone.
- **Checked:** Code, re-checked.

### MP-2. Host migration can hand the match to a phone, although phones can't host
- **What happens:** The succession order is by slot only (`net/net.js:284-288`). `migrate` calls `hostOpen` directly (`:296`), which skips both the phone host block (`net/lobby.js:88-94`) and the phone bot cap (`lobby.js:82-87`).
- **Steps to reproduce:**
  1. Computer host. A phone joins first, then a computer.
  2. Start the match, then close the host tab. The phone becomes the host.
- **Who sees it:** Everyone in that room.
- **Severity:** Medium.
- **Suggested fix:** Put non-phone players first in the succession list, and apply the phone bot cap if a phone does take over.
- **Checked:** Code.

### MP-3. Migration retries keep running after you quit, and can pull you back into a match
- **What happens:**
  - The retry timer in `migrate` (`net/net.js:304`) only checks for a link and a try counter, and `leave()` (`:249-263`) doesn't cancel it or clear `S.succ` and `S.code`.
  - Spectators come back as players, because `joinCode` is called without the spectator flag.
  - An old succession code can leak into a later room.
- **Steps to reproduce:**
  1. A 3-player match. The host closes the tab.
  2. On the second joiner, press Esc, Quit, then Back within 2 s.
  3. A few seconds later they are joining again.
- **Who sees it:** Joiners and spectators.
- **Severity:** Medium.
- **Suggested fix:** Use a migration token that `leave()` clears and the retry checks. Clear `S.succ` and `S.code` in `leave()`, and pass the spectator flag through.
- **Checked:** Code.

### MP-4. A failed join leaves a half-open session: Restart is dead, Quit opens Multiplayer, and the screen stays on
- **What happens:**
  - The lobby's join error paths only reset the screen (`net/lobby.js:244`, `:271`). Back from that screen doesn't call `net.leave()` (`:277-278`).
  - `G.mp` was already set (`net/net.js:207-213`, `:225-232`), and the PeerJS peer isn't destroyed when the join is rejected (`net/transport.js:139-144`).
  - Afterwards, solo Restart does nothing (`main.js:81`), Quit goes to the Multiplayer screen (`main.js:208-212`), and the Wake Lock keeps the phone screen on.
- **Steps to reproduce:**
  1. Multiplayer, type room code ZZZZZ, Join.
  2. Wait for "Room not found", then Back, Back.
  3. Play a solo match to the end and press Restart.
- **Who sees it:** Anyone who mistypes a code.
- **Severity:** Medium.
- **Suggested fix:** Call `net.leave(true)` in both catch paths and on Back from the choose screen, and destroy the Peer when `joinRoom` rejects.
- **Checked:** Code.

### MP-5. When the host's tab is hidden, the match freezes for everyone with no message, and joiners' timers jump when it returns
- **What happens:** The game runs only inside `requestAnimationFrame` (`main.js:300-310`), so a hidden host stops sending snapshots. Its pings still run, so joiners don't time out, but they see a frozen world. When the host returns, joiners reset their clock backwards by the time it was away (`net/net.js:779-782`, `:816-818`), which stalls any reload or fire cooldown that was running.
- **Steps to reproduce:**
  1. Computer host plus one joiner.
  2. The host switches browser tabs for 20 s while the joiner is reloading.
  3. The joiner sees a freeze, then a reload that takes about 20 s longer.
- **Who sees it:** Joiners.
- **Severity:** Medium.
- **Suggested fix:**
  - The host sends "paused" and "resumed" on visibilitychange, and joiners show a banner.
  - On a big backward clock reset, joiners shift their own timers by the same amount.
- **Checked:** Code.

### MP-6. "Room is full" and "host closed the room" flash for half a second, then turn into reconnect attempts
- **What happens:** After "full" or "closed" in the lobby, `S.joined` is still set, so the close handler calls `rejoin` (`net/net.js:237-243`). The real reason is replaced by "Lost the host. Reconnecting… (1/5)" (`:103`, `:463`, `:529`, `:535`).
- **Steps to reproduce:** Try to join a full 12-player room, or have the host press Back while a joiner waits in the lobby.
- **Who sees it:** Joiners.
- **Severity:** Low.
- **Suggested fix:** On "full" or "closed", clear `S.joined` and keep the host's message on screen.
- **Checked:** Code.

### MP-7. Manual invite codes expire 30 s after they are made, with an uncaught promise error
- **What happens:**
  - The 30 s timer starts when the invite is created (`net/transport.js:182`). Copying the code through a chat app and back usually takes longer, so Accept fails with "Couldn't connect".
  - If the host hasn't pressed Accept by then, the rejection is unhandled and the console shows "Uncaught (in promise)".
  - The peer connection isn't closed, so a late reply can half-connect: the joiner shows "Connected" but the host never adds them.
- **Steps to reproduce:**
  1. Make an invite code and wait 35 s.
  2. Finish the reply and press Accept.
- **Who sees it:** Manual-code users, which is the fallback the error messages point people to.
- **Severity:** Medium.
- **Suggested fix:** Start the timeout when Accept is pressed (or allow 3 to 5 minutes), add a no-op catch, and close the connection on timeout.
- **Checked:** Code.

### MP-8. Manual codes say "copied" even when the copy failed (Firefox and Safari)
- **What happens:** The clipboard write happens several seconds after the tap, once the relay check and ICE gathering finish. Firefox (Android included) and Safari only allow the write right after a tap, so it is refused. The error is swallowed (`net/lobby.js:190-194`), and the status still says "Invite copied" or "Reply copied" (`:255`, `:269`).
- **Steps to reproduce:**
  1. Firefox on Android: Multiplayer, make an invite code.
  2. Paste into another app: you get the old clipboard.
- **Who sees it:** Manual-code users on Firefox, including the owner's phone.
- **Severity:** Low.
- **Suggested fix:** Show "Copied" only when the write succeeds. Otherwise say "Tap the code box and copy it".
- **Checked:** Code. The Firefox clipboard rule is known Gecko behavior, not tested here.

### MP-9. One slow relay check means no TURN relay for the rest of the page session
- **What happens:** The `/api/turn` fetch is aborted after 2.5 s, and the empty result is cached and never retried (`net/transport.js:23-35`). The host's Peer copies the ICE servers once (`:57-58`, `:118`). One slow answer, such as a Vercel cold start on mobile data, makes every later room direct-only until a reload.
- **Steps to reproduce:**
  1. Throttle the network to Slow 3G on first load.
  2. Open a room and read the peer connection's ICE servers: there is no `turn:` entry.
- **Who sees it:** Players on mobile data or strict networks.
- **Severity:** Medium.
- **Suggested fix:** Cap only the wait, not the fetch. Clear the cache on failure, and read the ICE servers when each connection is made.
- **Checked:** Code.

### MP-10. `/api/turn` gives relay logins to anyone
- **What happens:** `api/turn.js:8-26` answers any method from any origin, with no rate limit, and returns a fresh 6-hour Cloudflare TURN login each time. Relayed traffic is billed to the owner's Cloudflare account. No secret is exposed.
- **Steps to reproduce:** Run `curl https://frontlinesquad.vercel.app/api/turn` repeatedly. Each call returns new credentials. (Not run here, on purpose.)
- **Who sees it:** The owner (cost and abuse).
- **Severity:** Medium.
- **Suggested fix:** Allow GET only, check that the Origin is the game's own domain, use a TTL of about 1 hour, and add a Vercel rate limit.
- **Checked:** Code.

### MP-11. The host trusts joiner messages that have consequences
- **What happens:** These break the "one owner" rule in CLAUDE.md. A modified joiner can:
  - heal itself or become unkillable: `'self'` takes any amount, and a negative or text value heals or makes health NaN (`net/net.js:500`);
  - drop any weapon, RPG included, with any ammo (`'drop'`, `:512`);
  - replay any grenade or rocket with no count check (`'gr'` and `'rk'`, `:502`);
  - deal 400 vehicle damage per message with no rate limit (`'vdm'`, `net/netveh.js:70`);
  - claim 1000 damage with any weapon (`'hit'`, `:495`) and name any unit as the shooter (`'sh'`, `:501`);
  - buy any wall gun in Zombies at half price (`'buy'` trusts the joiner's list, `game/modes.js:343-349`).
- **Steps to reproduce:** From a joiner's devtools, run `G.mp.send({t:'self', a:-500, w:'fall'})`. On the host, that joiner's health becomes 600.
- **Who sees it:** Everyone in a match with a modified joiner.
- **Severity:** Medium. It needs a modified client.
- **Suggested fix:**
  - Clamp `'self'` to 0 to 999.
  - Accept `'drop'` only for the weapon the host just gave.
  - Count grenades and rockets per life, and check the origin is near the unit.
  - Cap hit damage at the weapon's maximum, and rate-limit `'vdm'`.
  - Ignore `'sh'` unless the shooter is the sender's own unit.
- **Checked:** Code.

### MP-12. Joiner indexes aren't range-checked, and `__proto__` gets through
- **What happens:** Array and map lookups trust joiner ids (`net/net.js:495`, `:503`, `:504`, `:512`, `:521`; `game/modes.js:344-349`; `entities/worldprops.js:39-44`).
  - A Zombies `'buy'` with station `__proto__` turns the squad's points into NaN, which makes every purchase free.
  - A `'brl'` message writes onto `Array.prototype`.
- **Steps to reproduce:** As a joiner in Zombies, run `G.mp.send({t:'buy', s:'__proto__', have:[]})`. The points show NaN.
- **Who sees it:** Everyone. It needs a modified client.
- **Severity:** Low.
- **Suggested fix:** Check indexes with `Number.isInteger` and a range test, and look up ids with `Object.hasOwn`.
- **Checked:** Code.

### MP-13. Rejoining within 15 s leaves a ghost, and you come back as NAME2 with no score
- **What happens:** The host keeps a silent link for up to 15 s (`net/net.js:146`, `:153`). A quick rejoin is renamed NAME2 (`:464-466`), so the saved score doesn't match (`:312-315`). The old unit stands in the match as a free kill. In the lobby, a ghost that isn't ready blocks Start.
- **Steps to reproduce:**
  1. A joiner turns on airplane mode for 5 s mid-match.
  2. They reload and join the same code quickly.
- **Who sees it:** Joiners (mostly phones) and the host.
- **Severity:** Medium.
- **Suggested fix:** On hello, if a remote with the same base name has been silent for more than 3 s, drop it first and hand its score and slot to the new link.
- **Checked:** Code.

### MP-14. Kicked players can rejoin at once with their score
- **What happens:** `dropRemote` saves the score of kicked players too (`net/net.js:114`, `:131-134`), and nothing stops the same name from joining again.
- **Steps to reproduce:** The host kicks a joiner, and the joiner presses Join again.
- **Who sees it:** The host and the room.
- **Severity:** Low.
- **Suggested fix:** Keep a per-room kicked list and answer "You were removed from this room". Don't save the score on a kick.
- **Checked:** Code.

### MP-15. Kills, deaths and health stop at 255 on joiners
- **What happens:** The snapshot writes these as single bytes (`net/codec.js:16-17`), and the joiner copies them back (`net/net.js:786`).
- **Steps to reproduce:** A long co-op Zombies run as a joiner, past 255 kills.
- **Who sees it:** Joiners in long Zombies runs, and anyone looking at a high-health zombie.
- **Severity:** Low.
- **Suggested fix:** Use 16-bit fields for kills, deaths and health.
- **Checked:** Code.

### MP-16. Firefox: too many STUN and TURN addresses
- **What happens:** Two Google STUN servers plus about six Cloudflare entries (`net/transport.js:20`, `:40`; `api/turn.js:22`). Firefox warns in the console when there are five or more, and gathering is slower. Manual codes wait at most 4.5 s for gathering (`transport.js:171`), so the slow relay addresses may miss the code.
- **Steps to reproduce:** In Firefox, open a room with the relay on and check the console.
- **Who sees it:** Firefox users, including the owner's phone.
- **Severity:** Low.
- **Suggested fix:** When the relay is present, drop the Google STUN and keep only TURN UDP 3478 and TURNS 443.
- **Checked:** Code. The warning wording is from known Firefox behavior and wasn't seen here.

### MP-17. Manual-code joiners on phones don't keep the screen awake
- **What happens:** `joinManual` (`net/net.js:225-228`) never calls `awake(true)`, while room-code joins do.
- **Steps to reproduce:** On a phone, join with a manual code and leave it idle in the lobby: the screen sleeps.
- **Who sees it:** Phone players using manual codes.
- **Severity:** Low.
- **Suggested fix:** Call `awake(true)` in `joinManual`.
- **Checked:** Code.

---

## Phone layout and touch (PH)

Overall: touch detection, Pointer Events, `touch-action` on the controls, and the CSS features used all work in current Gecko. The issues below are the gaps.

### PH-1. The final replay says "Tap to skip", but taps do nothing on phones
- **What happens:** During the "Final kill" replay the game state is `finale`, which `isLive` leaves out (`core/state.js:19`). So the touch layer is hidden (`core/touch.js:274-278`), and its finale branch (`:166`) is never reached. Taps hit the canvas, which ignores replays (`main.js:71`). `tests/finale.mjs` only tests a key press.
- **Steps to reproduce:** On a phone with Kill cam on, end a match on a kill. Tap the banner during the replay: nothing happens.
- **Who sees it:** All phone players.
- **Severity:** Medium.
- **Suggested fix:** Keep the touch layer on during `finale` (only a banner tap acts), or add a pointerdown on the banner that calls `skipKillcam()`.
- **Checked:** Code.

### PH-2. Phone joiners never get full screen, and nothing brings it back mid-match
- **What happens:** A joiner's match starts from a network message (`net/net.js:588`), not from a tap, so `goFullscreen()` (`main.js:134`) is refused and the landscape lock fails with it. Firefox logs "Request for fullscreen was denied". Phones can't host, so every phone multiplayer match is affected. In solo play, the Android Back gesture leaves full screen, and Resume never asks again (`main.js:176-187`). In solo deploy, the map and nav build run before the full screen request (`main.js:129` vs `:134`), which Firefox may treat as no longer part of the tap.
- **Steps to reproduce:**
  1. Phone joins a computer host's room and presses Ready.
  2. The host starts: Firefox's toolbar stays visible.
- **Who sees it:** All phone joiners. Firefox's bottom toolbar also eats about 56 px.
- **Severity:** Medium.
- **Suggested fix:** Call `goFullscreen()` from the Join, Ready, Watch and Resume taps, and before `startMatch` in deploy.
- **Checked:** Code.

### PH-3. Turning the phone upright mid-match covers the game but doesn't pause it
- **What happens:** The "Turn your phone sideways" cover is CSS only (`styles.css:668-670`). Nothing in the JS pauses a solo match, so bots keep shooting you.
- **Steps to reproduce:**
  1. Solo match. Swipe Back to leave full screen.
  2. Hold the phone upright for 10 s, then turn it back: you've been shot.
- **Who sees it:** Phone players whose landscape lock isn't on (see PH-2).
- **Severity:** Medium.
- **Suggested fix:** In `touchTick`, pause a live solo match while `matchMedia('(orientation: portrait)')` matches.
- **Checked:** Code.

### PH-4. Pinch zoom works in the menus and can't be undone in a match
- **What happens:** The viewport tag (`index.html:5`) doesn't limit zoom, and `touch-action` is only set on the touch controls and a few scroll areas. A pinch in a menu carries into the match, where `#touchUI` blocks pinching back out, so the HUD stays offset.
- **Steps to reproduce:** Pinch outward on the main menu, then Deploy. Part of the screen is out of view.
- **Who sees it:** All phone players. Firefox's "Zoom on all websites" setting overrides the viewport tag, but not `touch-action`.
- **Severity:** Medium.
- **Suggested fix:**
  - Add `maximum-scale=1` to the viewport tag.
  - Set `touch-action: manipulation` on `body.touch`, keeping `pan-y` on the scroll lists.
- **Checked:** Code.

### PH-5. Nothing blocks pull-to-refresh outside the in-match controls
- **What happens:** `html` and `body` have no `overscroll-behavior` (`styles.css:17`), and the canvas has no `touch-action`. A downward drag in the lobby, Loadout or the final replay can reload the page. In the lobby that silently leaves the room, because the leave warning only covers matches (`main.js:94`).
- **Steps to reproduce:** Firefox on Android, not full screen, in a multiplayer room. Drag down from the top of the panel.
- **Who sees it:** Phone players. It is most likely on Firefox when not full screen.
- **Severity:** Medium.
- **Suggested fix:** Add `html, body { overscroll-behavior: none; }` and `#game canvas { touch-action: none; }`.
- **Checked:** Code. It depends on the browser version.

### PH-6. The Weapons button overlaps the 180° Turn button on short phones (Sandbox and Range)
- **What happens:** At 320 to 340 px tall, `.t-armory` (`styles.css:642-645`) and `.t-turn` (`:956`) overlap by up to 26 px. Turn is later in the page, so it wins the tap. Turn also covers the top of the stick's forgiving ring. `tests/phoneui.mjs` only runs at 915x356.
- **Steps to reproduce:** At 667x320 or 915x330, in Sandbox, tap the bottom edge of Weapons: you turn around.
- **Who sees it:** Phones with a short landscape height.
- **Severity:** Low.
- **Suggested fix:** In the max-height 340px block, move Weapons beside the radar or lower Turn's minimum. Add the in-match HUD to `phonefit.mjs` sizes.
- **Checked:** Code (CSS math).

### PH-7. A cancelled touch counts as a tap, and a button held through death acts after death
- **What happens:** `pointercancel` goes to the normal lift handler (`core/touch.js:78`), so an Android edge-Back or a notification pull fires a held Reload, Jump, Grenade or Use, or shoots. A button held while you die sends its key on lift, which skips the kill cam (`main.js:248`), although only a banner tap should.
- **Steps to reproduce:**
  1. Rest a thumb on Jump and die.
  2. Keep holding for more than 1 s, then lift: the kill cam ends early.
- **Who sees it:** Phone players.
- **Severity:** Low.
- **Suggested fix:** Give `pointercancel` its own handler that only releases. In the lift handler, check again that the player is alive and playing before acting.
- **Checked:** Code.

### PH-8. Firefox: the first tap opens a "persistent storage" permission prompt
- **What happens:** `navigator.storage.persist()` runs on the first pointerdown (`engine/power.js:55-58`). Chrome decides this silently, but Firefox asks the user, sometimes just as they press Deploy.
- **Steps to reproduce:** Fresh Firefox profile: open the site and tap anything.
- **Who sees it:** Firefox players.
- **Severity:** Low.
- **Suggested fix:** Ask only from an explicit control, such as next to Export, with one line of explanation.
- **Checked:** Code. Confirmed Firefox behavior on desktop; likely on Android.

### PH-9. Long-pressing a gun card opens the browser's image menu
- **What happens:** Gun cards hold an `<img>` (`ui/menus.js:221`), and the context menu is only blocked in a match (`core/input.js:63`). `-webkit-touch-callout` is only on the controls, and Firefox ignores it anyway.
- **Steps to reproduce:** Loadout, Guns tab: long-press a gun picture.
- **Who sees it:** Android phone players.
- **Severity:** Low.
- **Suggested fix:** Add `.lo-card img { pointer-events: none; }`, or block contextmenu on `body.touch`.
- **Checked:** Code.

### PH-10. In-match text is very small on phones, and Firefox's font scaling can overflow fixed-height buttons
- **What happens:**
  - The score box is scaled to 0.6 (`styles.css:653`), so its 13 px labels show at about 8 px. Killfeed text is 9 to 12 px (`:661`), and touch button labels are 9 px (`:621`).
  - Firefox's automatic font sizing follows Android's font size and enlarges text but not the 34 px buttons (`:688`, `:698`). The Chromium phone-fit test can't see this.
- **Steps to reproduce:**
  1. Look at the score labels on a 915x412 phone.
  2. Set Android font size to Large and open the Firefox main menu.
- **Who sees it:** Phone players; the font scaling part is Firefox only.
- **Severity:** Low.
- **Suggested fix:** Scale the score box less, raise the smallest sizes, and use `min-height` for phone menu buttons.
- **Checked:** Code.

### PH-11. Buttons keep their hover look after a tap
- **What happens:** The `:hover` rules (`styles.css:51`, `:53`, `:83`, `:96`, `:126`, `:737`) aren't inside `@media (hover: hover)`, so a tapped button looks selected.
- **Steps to reproduce:** Tap any menu button on a phone and look at it after the screen changes back.
- **Who sees it:** Phone players.
- **Severity:** Low.
- **Suggested fix:** Wrap those hover rules in `@media (hover: hover)`.
- **Checked:** Code.

### PH-12. The "Exit full screen" button's font rule is invalid
- **What happens:** `font: 600 12px/1 inherit;` (`styles.css:962-963`) is invalid, because `inherit` can't be mixed with other values, so the browser drops the rule and uses its default font. Tests never run in full screen, so they can't see it.
- **Steps to reproduce:** On a phone in full screen, look at the Exit full screen button.
- **Who sees it:** Phone players in full screen.
- **Severity:** Low.
- **Suggested fix:** Use `font: 600 12px/1 var(--font);`.
- **Checked:** Code.

---

## Performance (PF)

### PF-1. Auto resolution only ever goes down, never back up
- **What happens:**
  - With the default 60 fps cap (`core/storage.js:19`, `:26`), the measured rate can't go over about 60. Raising resolution needs more than 54 x 1.12 = 60.48 fps (`main.js:289-299`), which is never reached.
  - `G.dynScale` is never reset, so it carries into later matches until a reload.
  - One slow stretch (smoke, grenades, a hitch after switching apps) lowers sharpness in 10% steps down to 50%, and it stays there. The storage comment about phone graphics being "too blurry on a Pixel 7" may be partly this.
- **Steps to reproduce:**
  1. Settings: turn on the performance readout.
  2. Cause a slow moment in a match: the readout shows "res 90%" or lower.
  3. Stand still for a minute: it never returns to 100%. Start a new match: still low.
- **Who sees it:** Everyone on the Battery or Balanced presets; phones the most.
- **Severity:** High.
- **Suggested fix:** Reset `G.dynScale` at match start. Raise resolution when frame time has headroom, or when fps is at least 0.97 of the cap. Ignore single gaps over 0.25 s.
- **Checked:** Code, re-checked (the math above).

### PF-2. The 60 fps cap gives 45 fps on 90 Hz screens and 48 fps on 144 Hz screens
- **What happens:** The cap skips a frame when less than 15.2 ms has passed (`main.js:306-307`).
  - At 90 Hz, frames come every 11.1 ms, so every other frame is skipped: 45 fps.
  - At 144 Hz it draws every third frame: 48 fps.
  - Both are under the 54 fps target, so PF-1 then lowers resolution to 50% and keeps it there.
- **Steps to reproduce:** A Pixel 7 (90 Hz Smooth Display) with the performance readout on. In a match the FPS shows about 45 and "res" keeps falling.
- **Who sees it:** Phones and monitors at 90 Hz or 144 Hz where the browser runs at the full refresh rate.
- **Severity:** High.
- **Suggested fix:** Pace with a "next due" time: `if (t < due - 2) return; due = Math.max(due + 1000 / cap, t);`.
- **Checked:** Code, re-checked. Whether Firefox on the phone runs at 90 Hz still needs a check on the device.

### PF-3. GPU memory grows across rematches: meshes are removed but never disposed
- **What happens:** These objects are removed from the scene without `.dispose()`, so their GPU buffers and textures pile up:
  - CTF flags (`game/modes.js:113-118` and `:189`);
  - Zombies buy stations, each with its own canvas texture (`:215-237`), and Zombies power-ups (`:263`, `:267`);
  - the S&D bomb, every round (`game/objectives.js:118-123`);
  - sentries (`entities/streaks.js:137-148`) and choppers (`:276-278`);
  - claymores (`entities/gear.js:74-75`, `:134-137`);
  - pickups, rebuilt on every map change (`entities/pickups.js:13-26`, `:40`).
- **Steps to reproduce:** Play 20 Zombies or CTF rematches and watch `renderer.info.memory` climb.
- **Who sees it:** Long sessions, phones most (it adds to the "graphics lost" risk).
- **Severity:** Medium.
- **Suggested fix:** Use one traverse-and-dispose helper (like `disposeZones` in `objectives.js:48`) at each removal point, or share geometry and materials.
- **Checked:** Code.

### PF-4. Ally name tags rewrite the page every frame
- **What happens:** `ui/hud.js:300-302` sets `className` and `textContent` for every visible tag every frame, without the change check used elsewhere. Smaller per-frame churn:
  - `G.bots.filter` each frame (`game/match.js:248`, `game/modes.js:394`);
  - `humans()` built three times a frame (`modes.js:296-306`);
  - `[...ptrs.values()]` twice a frame (`core/touch.js:269`, `:286`).
- **Steps to reproduce:** A TDM match with allies in view. The performance panel shows style recalcs every frame.
- **Who sees it:** Everyone; it matters most on phones.
- **Severity:** Low.
- **Suggested fix:** Write only when the text or class changes, and count live bots inside the existing loops.
- **Checked:** Code.

### PF-5. Every menu panel blurs the live 3D view behind it
- **What happens:** `.screen` uses `backdrop-filter: blur(3px)` (`styles.css:35`). In a multiplayer pause the match keeps drawing at full rate, so the blur is redone every frame. The Loadout also runs a second WebGL renderer (`ui/preview.js:11`).
- **Steps to reproduce:** On a phone, pause in a multiplayer match and watch battery and heat over a few minutes.
- **Who sees it:** Phone players.
- **Severity:** Low.
- **Suggested fix:** Add `body.touch .screen { backdrop-filter: none; }` and use a darker background instead.
- **Checked:** Code.

---

## Links, docs and console errors (LK)

All relative links in README.md and docs/ point at files that exist, every element id the code looks up exists, and every test named in tests/README.md exists. The live site and the portfolio link load. Console errors found in code are covered above: GP-4 (TypeError), GP-5 (boot error after a bad import), MP-7 (uncaught promise), MP-16 (Firefox ICE warning) and PH-2 (Firefox full screen denial).

### LK-1. No favicon, so every visit logs a 404 for `/favicon.ico`
- **What happens:** `index.html` has no `<link rel="icon">`. The live page confirms it.
- **Steps to reproduce:** Open the site with devtools open and check the Network tab.
- **Who sees it:** Everyone (a console 404 and no tab icon).
- **Severity:** Low.
- **Suggested fix:** Add an inline data-URI SVG icon to `index.html`, which keeps the single-file rule.
- **Checked:** Code and the live page.

### LK-2. Some docs are out of date
- **What happens:**
  - `docs/ARCHITECTURE.md` says PeerJS's free TURN relay is always offered, but `net/transport.js:15-20` says it was replaced by `/api/turn`.
  - `ARCHITECTURE.md:41-43` treats the zip and `tests/ship.sh` as the master record, which CLAUDE.md says not to use.
  - `docs/ONE_PAGER.md:59` still says Netlify auto-deploys.
- **Steps to reproduce:** Read those lines.
- **Who sees it:** Readers of the repo, and future AI sessions.
- **Severity:** Low.
- **Suggested fix:** Update those lines to Vercel and `/api/turn`.
- **Checked:** Code.

### LK-3. Numbers disagree between docs
- **What happens:**
  - Test scripts: the README says 68, `docs/overview.html` says 67, and the repo has 83.
  - Modes: the overview says 13, while the README and `index.html` say 12.
  - Players: the README says up to 12, and the overview says 12 to 16.
- **Steps to reproduce:** Compare README.md with `docs/overview.html`.
- **Who sees it:** Portfolio readers.
- **Severity:** Low.
- **Suggested fix:** Pick one set of numbers and use it everywhere.
- **Checked:** Code.
