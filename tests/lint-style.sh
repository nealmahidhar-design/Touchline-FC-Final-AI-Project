#!/bin/sh
# Fails if banned styles creep back (DESIGN.md §15.2). Run: sh tests/lint-style.sh
f="${1:-touchline.html}"; bad=0
check() { n=$(grep -c -E "$2" "$f"); if [ "$n" -gt 0 ]; then echo "FAIL $1: $n"; grep -n -o -E ".{0,50}($2).{0,30}" "$f" | head -5; bad=1; fi; }
check "border-radius other than 0" 'border-radius:[^0;]|border-radius:0[.0-9]*[1-9]'
check "gradient" 'gradient\('
check "blurred box-shadow" 'box-shadow:[^;}]*[0-9]px +-?[0-9]+px +[1-9]'
check "old fonts" 'Press Start|VT323|Anton'
[ $bad -eq 0 ] && echo "style lint: clean"; exit $bad
