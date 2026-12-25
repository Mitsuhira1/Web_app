#!/bin/sh
# 計算の検査を全部(4 つずつ並べて)。画面の検査は test_ui.js と shot.js
cd "$(dirname "$0")" && { echo "test_plan.js"; for h in 7 8.5 10 12 14 16 17 18.5 20 21 22.5; do echo "test_day.js $h 1.5"; done; for s in 1 2 3 4; do echo "test_lock.js $s"; done; for t in track order hold turn0 turn1 turn2 turn3 turn4 turn5 turn6 turn7 quick cancel extra point ctc tc body wind 1 2 3 4 5 6 7 8 9 10 11 12; do echo "test_ops.js $t"; done; } | xargs -P 4 -I{} sh -c 'o=$(node {} 2>&1) || echo "NG {}: $(echo "$o" | tail -3)"; echo . >&2' 2>/tmp/rail_n; echo "検査 $(grep -c . /tmp/rail_n) 件"
