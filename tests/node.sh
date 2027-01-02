#!/usr/bin/env bash
# The tests without a browser: a few seconds together. quick.sh starts them first. Run with: bash tests/node.sh
[ -n "$BASH_VERSION" ] || exec bash "$0" "$@"
set -o pipefail
cd "$(dirname "$0")/.."
failed=()
t() { node "$@" | tail -1 || failed+=("${*#tests/}"); }
t tests/listed.mjs
t tests/names.mjs
t tests/ice.mjs
t tests/mpnode.mjs
t tests/pace.mjs
t tests/turnapi.mjs
t tests/zombierules.mjs
t tests/framechurn.mjs
t tests/dispose.mjs
t tests/favicon.mjs
t tests/docsfresh.mjs
t tests/docnumbers.mjs
t tests/phonecss.mjs
t tests/clip.mjs
t tests/secondlook.mjs
t tests/storage.mjs
t tests/guard.mjs
t tests/check0101.mjs
t tests/helptexts.mjs
t tests/deadcode.mjs
if [ ${#failed[@]} -gt 0 ]; then echo "node.sh: FAILED: ${failed[*]}"; exit 1; fi
echo "node.sh: all passed"
