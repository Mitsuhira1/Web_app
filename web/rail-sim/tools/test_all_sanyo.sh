#!/bin/sh
# 山陽新幹線の計算の検査を全部(4 つずつ並べて)。画面の検査は test_ui_sanyo.js と LINE=2 check_layout.js
cd "$(dirname "$0")" && export LINE=sanyo && { echo "test_jr.js plan"; for h in 6 7 8 10 12 14 17 20 21 22; do echo "test_jr.js day $h"; done; for s in 1 2 3 4; do echo "test_jr.js lock $s"; done; for s in 1 2 3 4 5 6 7 8; do echo "test_jr.js ops $s"; done; for t in quake feed tc brake wind turn body intrude train ctc hold; do echo "test_sanyo.js $t"; done; } | xargs -P 4 -I{} sh -c 'o=$(node {} 2>&1) || echo "NG {}: $(echo "$o" | tail -3)"; echo . >&2' 2>/tmp/rail_ns; echo "検査 $(grep -c . /tmp/rail_ns) 件"
