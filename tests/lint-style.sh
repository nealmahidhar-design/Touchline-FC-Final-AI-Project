#!/bin/sh
# Fails if banned styles creep back (DESIGN.md §15.2). Run: sh tests/lint-style.sh
bad=0
# with no argument: lint the stylesheet, the scripts and the page; with one: lint that file
if [ -n "$1" ]; then f="$1"; else f=$(mktemp); cat src/styles.css src/sim/engine.js src/ui/app.js index.html > "$f"; fi
check() { n=$(grep -c -E "$2" "$f"); if [ "$n" -gt 0 ]; then echo "FAIL $1: $n"; grep -n -o -E ".{0,50}($2).{0,30}" "$f" | head -5; bad=1; fi; }
check "border-radius other than 0" 'border-radius:[^0;]|border-radius:0[.0-9]*[1-9]'
check "gradient" 'gradient\('
check "blurred box-shadow" 'box-shadow:[^;}]*[0-9]px +-?[0-9]+px +[1-9]'
check "old fonts" 'Press Start|VT323|Anton'
# no decorative emoji (§3 rule 8); status glyphs that sit beside text (✓ ✕ ★ ✚, arrows) are allowed
em=$(python3 -c "import re,sys;s=open(sys.argv[1],encoding='utf-8').read();e=re.compile('[\U0001F300-\U0001FAFF\u2600-\u26FF\u2700-\u27BF\u2B50\u23E9-\u23FA]');ok=set('★☆✓✕✗➜✚');print('\n'.join(f'{i+1}: '+m.group() for i,l in enumerate(s.split(chr(10))) for m in e.finditer(l) if m.group() not in ok))" "$f")
if [ -n "$em" ]; then echo "FAIL emoji: $(echo "$em" | wc -l | tr -d ' ')"; echo "$em" | head -5; bad=1; fi
[ $bad -eq 0 ] && echo "style lint: clean"; exit $bad
