// バトルシップのルール動画の局面(node tools/rule_video/battleship-plan.mjs → battleship-steps.json)。標準のルール。席 0 があなた
// 配置の手 = 艦の番号×1000 + 向き(0 横・1 縦)×100 + 左上のマス、攻撃の手 = マス(行×10 + 列)
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const dir = path.dirname(fileURLToPath(import.meta.url)), C = await import(path.join(dir, '../../web/pc-firebase/core/asobi-pc-core.mjs')), out = {};
const MINE = [11, 1128, 2082, 3140, 4065], FOE = [136, 1081, 2021, 3109, 4053], lay = [...MINE.map((m) => [0, m]), ...FOE.map((m) => [1, m])];
const alt = (me, foe) => me.flatMap((m, i) => (foe[i] == null ? [[0, m]] : [[0, m], [1, foe[i]]]));
const check = (k, prefix, show, test) => { const h = C.newMatchNamed('battleship', '', '5', '0', 2, 'あなた'), V = () => JSON.parse(C.viewJson(h, 0)); for (const [i, [s, m]] of [...prefix, ...show].entries()) { if (V().toMove !== s) throw new Error(`${k}: ${i} 手目は席 ${V().toMove}`); const n = V().moves; C.playMove(h, m); if (V().moves === n) throw new Error(`${k}: ${i} 手目 ${m} は打てない`); } const b = V().board; if (!test(b)) throw new Error(k + ': 終わりが違う ' + JSON.stringify(b.lastAction)); C.dropMatch(h); out[k] = { seed: '5', prefix, show }; console.log(k, 'ok'); };
const water = [4, 77, 33, 95, 20, 57, 72, 6, 99, 45, 1, 87, 63, 36, 90, 25];   // 相手が外すマス(自分の艦が無い所)
check(1, [...lay, ...alt([45, 21, 22, 23, 70, 56], [33, 12, 13, 77, 6, 95])], [], (b) => b.enemyShips.filter((s) => s.sunk).length === 1);
check(2, [], lay, (b) => b.phase === 'battle');
check(3, lay, [[0, 45], [1, 12], [0, 21]], (b) => b.lastAction.hit);
check(4, [...lay, ...alt([45, 21], [33, 77])], [[0, 22], [1, 95], [0, 23]], (b) => b.lastAction.sunk);
const all = [21, 22, 23, 9, 19, 29, 81, 82, 83, 84, 36, 46, 56, 66, 76, 53];
check(5, [...lay, ...alt(all, water)], [[0, 54]], (b) => b.done || b.phase === 'done');
fs.writeFileSync(path.join(dir, 'battleship-steps.json'), JSON.stringify(out));
