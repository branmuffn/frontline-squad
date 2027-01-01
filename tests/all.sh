#!/usr/bin/env bash
# Every test there is, one at a time. Run with: bash tests/all.sh [part ...]   (FPS_LOOPBACK=1 on the M14)
#   base      node.sh, quick.sh, review.sh
#   phone     touch, full screen, quick answers, slow start and offline
#   online    the multiplayer tests quick.sh doesn't have
#   features  weapons, vehicles, kill cam, maps, range, menus
# No part named: all four, which takes long. Names what failed and ends with 1. Files that only make pictures are listed in README.md.
[ -n "$BASH_VERSION" ] || exec bash "$0" "$@"
set -o pipefail
cd "$(dirname "$0")/.."
failed=()
t() { echo "-- ${*#tests/}"; node "$@" | tail -1 || failed+=("${*#tests/}"); }
s() { bash "$1" || failed+=("${1#tests/}"); }
base() { s tests/quick.sh; s tests/review.sh; }
phone() {
  t tests/touchcancel.mjs
  t tests/fullscreen.mjs
  t tests/usehold.mjs
  t tests/snappy.mjs
  sh scripts/site.sh >/dev/null || failed+=("scripts/site.sh")
  t tests/slowstart.mjs
  t tests/offline.mjs
  t tests/offlinefull.mjs firefox cut pages
  t tests/offlinefull.mjs firefox hang pages
}
online() {
  t tests/mpdrop.mjs
  t tests/mpguard.mjs
  t tests/mpmigrate.mjs
  t tests/mpsession.mjs
  t tests/mplobby.mjs
  t tests/mplate.mjs
  t tests/mpmodes.mjs
  t tests/mpstreaks.mjs
  t tests/mpveh.mjs
  t tests/mpvote.mjs
  t tests/mpwarm.mjs
  t tests/mpmatrix.mjs a
  t tests/mp3.mjs
  t tests/mp12.mjs
}
features() {
  for f in a1 a4 bots doorways drill editor endboard finale fire fit gear gorge gpumem graphics heli hitbox kcrespawn kcscope kcvictim kczombie \
    killcam ladder lostable medals navworker ping profile prone rack range rev3a scope seats sndout spawnsep streaks3c veh3f vehbots \
    vehcrew vehicles w3e walls wheelswitch xhmvp zsurvive; do t "tests/$f.mjs"; done
  t tests/mapsmoke.mjs gorge
  t tests/p5.mjs ctf gorge
}
for part in "${@:-base phone online features}"; do for p in $part; do "$p"; done; done
if [ ${#failed[@]} -gt 0 ]; then printf 'all.sh: FAILED:\n'; printf '  %s\n' "${failed[@]}"; exit 1; fi
echo "all.sh: all passed"
