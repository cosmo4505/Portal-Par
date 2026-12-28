#!/bin/sh
# Headless playtest of every level, one process per level (macOS, no installs needed).
cd "$(dirname "$0")/.." || exit 1
JSC=/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc
JOBS=$(( $(sysctl -n hw.ncpu) - 2 )); [ "$JOBS" -lt 1 ] && JOBS=1
printf '%s\n' 8 7 5 6 3 4 2 1 | xargs -P "$JOBS" -I{} "$JSC" -m tools/solve.js -- w1-{} \
  && echo "All levels can be crowned" || { echo "Some levels need work"; exit 1; }
