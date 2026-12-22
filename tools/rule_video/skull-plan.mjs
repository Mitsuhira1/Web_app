// スカルのルール動画の局面(node tools/rule_video/skull-plan.mjs → skull-steps.json)。4 人・標準のルール。席 0 があなた
// 手: 100 花を置く・101 ドクロを置く・1〜 枚数を宣言・0 パス・200+席 その席の山をめくる
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const dir = path.dirname(fileURLToPath(import.meta.url)), C = await import(path.join(dir, '../../web/pc-firebase/core/asobi-pc-core.mjs'));
const F = 100, S = 101, out = {};
const check = (k, seed, prefix, show, test) => { const h = C.newMatchNamed('skull', 'players=4', String(seed), '0', 2, 'あなた'), V = () => JSON.parse(C.viewJson(h, 0)); for (const [i, [s, m]] of [...prefix, ...show].entries()) { if (V().toMove !== s) throw new Error(`${k}: ${i} 手目は席 ${V().toMove}`); const n = V().moves; C.playMove(h, m); if (V().moves === n) throw new Error(`${k}: ${i} 手目 ${m} は打てない`); } if (!test(V())) throw new Error(k + ': 終わりの局面が違う ' + JSON.stringify(V().board).slice(0, 600)); C.dropMatch(h); out[k] = { seed: String(seed), prefix, show }; console.log(k, 'ok'); };
const seq = (first, ms) => ms.map((m, i) => (Array.isArray(m) ? m : [(first + i) % 4, m]));
const lay = seq(0, [F, F, F, S]), bid = seq(0, [F, F, 2, 0, 3, 0, 0]); // あなたの山は花 2 枚・2 番も花 2 枚。3 枚で宣言
const flip = [[0, 200], [0, 200], [0, 201]];
check(1, 11, [], lay, (v) => v.board.phase === 'play_or_bid');
check(2, 11, lay, bid, (v) => v.board.phase === 'reveal' && v.board.challenger === 0);
check(3, 11, [...lay, ...bid], flip, (v) => v.board.points[0] === 1);
// 4: 2 枚で宣言して、4 番の山をめくるとドクロ
check(4, 11, [...lay, [0, 2], [1, 0], [2, 0], [3, 0]], [[0, 200], [0, 203]], (v) => v.board.lastRound && !v.board.lastRound.success && v.board.totalCards[0] === 3);
// 5: 1 点取った次のラウンドで、もう 1 点
const lay2 = seq(0, [F, F, S, F]);
check(5, 11, [...lay, ...bid, ...flip, ...lay2, [0, F], [1, F], [2, 0 + 1], [3, 0], [0, 3], [1, 0], [2, 0]], flip, (v) => v.board.done && v.board.points[0] === 2);
fs.writeFileSync(path.join(dir, 'skull-steps.json'), JSON.stringify(out));
