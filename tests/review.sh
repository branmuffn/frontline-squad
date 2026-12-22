#!/usr/bin/env bash
# The December 2026 deep review's own tests (DR-*), one after the other. Run with: bash tests/review.sh
# (needs the built file: node scripts/build-standalone.mjs; FPS_LOOPBACK=1 where a firewall blocks local WebRTC, as for the mp tests).
# Prints each test's last line and exits non-zero if any fails.
[ -n "$BASH_VERSION" ] || exec bash "$0" "$@"
set -o pipefail
cd "$(dirname "$0")/.."
failed=()
t() { node "$@" | tail -1 || failed+=("${*#tests/}"); }
t tests/deadcode.mjs
t tests/guard.mjs
t tests/review-sw.mjs
t tests/review-modes.mjs
t tests/review-combat.mjs
t tests/review-vehicles.mjs
t tests/review-combat-mp.mjs
t tests/review-session.mjs 1
t tests/review-session.mjs 2
t tests/review-session.mjs 3
t tests/review-session.mjs 4
t tests/choices.mjs
t tests/infection.mjs
t tests/sndplant.mjs
t tests/storage.mjs
t tests/lobbynote.mjs
t tests/looks.mjs
t tests/review-messages.mjs
t tests/review-menus.mjs
t tests/review-perf.mjs
if [ ${#failed[@]} -gt 0 ]; then echo "review.sh: FAILED: ${failed[*]}"; exit 1; fi
echo "review.sh: all passed"
