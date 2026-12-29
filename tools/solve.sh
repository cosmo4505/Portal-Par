#!/bin/sh
# Headless playtest of every level, one process per level (macOS, no installs needed).
cd "$(dirname "$0")/.." || exit 1
JSC=/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc
JOBS=$(( $(sysctl -n hw.ncpu) - 2 )); [ "$JOBS" -lt 1 ] && JOBS=1
# Slowest first, so the parallel run ends sooner. Name levels to check only those: ./tools/solve.sh 2-6
[ $# -gt 0 ] || set -- 1-8 3-8 3-7 3-6 3-5 3-4 3-3 3-2 3-1 2-8 1-7 2-7 2-6 1-5 1-6 1-3 2-3 1-4 1-2 1-1 2-1 2-2 2-4 2-5
printf '%s\n' "$@" | xargs -P "$JOBS" -I{} "$JSC" -m tools/solve.js -- w{} \
  && echo "All levels can be crowned" || { echo "Some levels need work"; exit 1; }
