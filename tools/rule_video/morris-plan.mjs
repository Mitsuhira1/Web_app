// ナインメンズモリス(3D 盤面)のルール動画 7 本の局面を作る。出力: tools/rule_video/morris-steps.json
// 24点 (0..23)。白(0)=あなた、黒(1)=CPU。
// 手の符号: 0..23=置く / 100+from*24+to=動かす / 1000+pos=相手のコマを取る
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import * as C from '../../web/pc-firebase/core/asobi-pc-core.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const mv = (f, t) => 100 + f * 24 + t;
const rm = (p) => 1000 + p;
const newG = () => C.newMatchNamed('morris', '', '1', '0', 1, 'あなた');
const view = (h) => JSON.parse(C.viewJson(h, 0));

function buildStep(prefix, live) {
  const h = newG();
  for (const m of prefix) {
    const v = view(h);
    if (!v.legal.includes(m)) throw new Error(`illegal morris prefix ${m} (toMove=${v.toMove}, rem=${v.board.removing}, legal=${v.legal.slice(0, 12)})`);
    C.playMove(h, m);
  }
  const startView = view(h);
  const rec = C.matchRecord(h);
  const liveMoves = [];
  for (const m of live) {
    const v = view(h);
    if (!v.legal.includes(m)) throw new Error(`illegal morris live ${m} (toMove=${v.toMove}, rem=${v.board.removing}, legal=${v.legal.slice(0, 12)})`);
    liveMoves.push({ seat: v.toMove, m });
    C.playMove(h, m);
  }
  const endView = view(h);
  C.dropMatch(h);
  return { rec, startMoves: startView.moves, live: liveMoves, endBoard: endView.board, outcome: endView.outcome || null };
}

// 盤の点番号:
// 外枠: 0(左上)-1(上中)-2(右上), 9(左中), 14(右中), 21(左下)-22(下中)-23(右下)
// 中枠: 3-4-5, 10, 13, 18-19-20
// 内枠: 6-7-8, 11, 12, 15-16-17
// ミル例: [0,1,2], [3,4,5], [6,7,8], [9,10,11], [12,13,14], [15,16,17], [18,19,20], [21,22,23], [0,9,21], [2,14,23]...

// Step 1: 何をするゲーム？
const s1 = buildStep([], []);

// Step 2: コマを置く (白 0 → 黒 3 → 白 1)
const s2 = buildStep([], [0, 3, 1]);

// Step 3: ミルで取る (白が 0,1 を持ち 2 に置いて [0,1,2] のミル → 黒 3 を取る)
const s3 = buildStep([0, 3, 1, 4], [2, rm(3)]);

// Step 4: コマを動かす (9個ずつ置き終わった直後。白が 14→2 と動かして [0,1,2] のミルを作り、黒を取る!)
// ミルを途中で作らずに9個ずつ置く:
// 白: 0, 1, 14, 9, 10, 15, 16, 20, 23 (9個。ミルなし!)
// 黒: 3, 4, 13, 6, 7, 17, 18, 21, 22 (9個。ミルなし!)
const placeAllNoMill = [
  0, 3,
  1, 4,
  14, 13,
  9, 6,
  10, 7,
  15, 17,
  16, 18,
  20, 21,
  23, 22,
];
// Check: after placing all 18, inHand=[0,0], white can slide 14->2 to form mill [0,1,2] and remove black 13!
const s4 = buildStep(placeAllNoMill, [mv(14, 2), rm(13)]);

// Step 5: ミルの中は取れない
// 黒が [3,4,5] のミルを持ち、ほかにミル外の黒 13 もいる状態。白が 2 に置いて [0,1,2] を作り、黒 13 のみ取れることを示す！
const s5Pre = [
  0, 3,
  1, 4,
  9, 5, rm(9), // 黒が [3,4,5] のミルを作り、白 9 を取る
  14, 13,      // 白 14, 黒 13 (黒のミル外コマ)
];
const s5 = buildStep(s5Pre, [2, rm(13)]);
// Verify that 3, 4, 5 are NOT removable when 13 is outside a mill
{
  const h = newG();
  for (const m of [...s5Pre, 2]) C.playMove(h, m);
  const leg = view(h).legal;
  if (leg.includes(rm(3)) || leg.includes(rm(4)) || leg.includes(rm(5)) || !leg.includes(rm(13))) {
    throw new Error('s5 mill protection check failed: ' + leg);
  }
  C.dropMatch(h);
}

// Step 6: 残り3つで飛べる (白の盤上コマをちょうど3つにする！)
// Placement where black forms mills repeatedly to reduce white down to 3 pieces once placement ends!
// Wait: let's build a clean sequence where white finishes placing with 4 pieces, black forms a mill to drop white to 3 pieces, then it's white's turn with 3 pieces and white FLIES across the board!
// White places 9 pieces, Black makes 6 removals during/after placement!
// Easier: during placement Black makes 3 mills (removes 3 white -> white has 6), then after placement Black slides to make 3 more mills -> white has 3!
const s6Pre = [
  // 1-3: Black forms mill [3,4,5], takes white 20
  0, 3,
  1, 4,
  20, 5, rm(20),
  // 4-6: Black forms mill [6,7,8], takes white 19
  14, 6,
  15, 7,
  19, 8, rm(19),
  // 7-9: Black forms mill [18,19,20], takes white 23
  16, 18,
  22, 19,
  23, 20, rm(23),
  // Now inHand=[0,0], White has 6 pieces (0,1,14,15,16,22), Black has 9 (3,4,5,6,7,8,18,19,20).
  // Phase 2: Black opens & closes [6,7,8] via 8->12->8 three times to remove white 14, 15, 16!
  mv(22, 23), mv(8, 12),
  mv(23, 22), mv(12, 8), rm(14),
  mv(22, 23), mv(8, 12),
  mv(23, 22), mv(12, 8), rm(15),
  mv(22, 23), mv(8, 12),
  mv(23, 22), mv(12, 8), rm(16),
];
// Now White has EXACTLY 3 pieces: 0, 1, 22! (0 & 1 need 2 for a mill! 22 is at bottom center!)
// Live: White FLIES 22 -> 2 (non-adjacent jump across the whole board!) forming mill [0,1,2] and removing Black 18!
// Wait: Black's pieces are ALL in mills ([3,4,5], [6,7,8], [18,19,20]) so ALL are removable, or move Black 20->13 first?
// Even simpler: White flies 22 -> 2 (forms mill [0,1,2]) -> removes Black 20!
const s6 = buildStep(s6Pre, [mv(22, 2), rm(20)]);
{
  const h = newG();
  for (const m of s6Pre) C.playMove(h, m);
  const v = view(h);
  const wCount = v.board.board.filter((x) => x === 1).length;
  if (wCount !== 3 || !v.legal.includes(mv(22, 2))) throw new Error(`s6 flying check failed: wCount=${wCount}`);
  C.dropMatch(h);
}

// Step 7: 勝ち方 (黒を残り3つまで減らした状態から、白が動かしてミルを作り、黒の3つ目を取って2つにして勝利！)
const s7Pre = [
  // White makes 3 mills during placement -> removes 3 black (20, 19, 18)
  0, 20,
  1, 19,
  2, rm(20), 17,
  9, 13,
  21, rm(19), 12,
  22, 18,
  23, rm(18), 16,
  3, 7,
  4, 6,
  // Now inHand=[0,0], White has 9, Black has 6 (17,13,12,16,7,6).
  // White opens & closes [0,1,2] via 2->14->2 three times to drop Black from 6 to 3 (removing 17,13,12)!
  mv(2, 14), mv(6, 11),
  mv(14, 2), rm(17), mv(11, 6),
  mv(2, 14), mv(6, 11),
  mv(14, 2), rm(13), mv(11, 6),
  mv(2, 14), mv(6, 11),
  mv(14, 2), rm(12), mv(11, 6),
  // Open 2->14 one last time so live starts right before closing the winning mill!
  mv(2, 14), mv(6, 11),
];
// Now Black has 3 pieces left (16, 15, 11). Live: White slides 14->2 forming [0,1,2] -> removes Black 11 -> Black has 2 -> White WINS!
const s7 = buildStep(s7Pre, [mv(14, 2), rm(11)]);
if (!s7.outcome || s7.outcome.winner !== 0) throw new Error('s7 must win: ' + JSON.stringify(s7.outcome));

const out = { id: 'morris', seed: '1', steps: { 1: s1, 2: s2, 3: s3, 4: s4, 5: s5, 6: s6, 7: s7 } };
fs.writeFileSync(path.join(__dirname, 'morris-steps.json'), JSON.stringify(out, null, 2));
console.log('morris-steps.json OK:', Object.fromEntries(Object.entries(out.steps).map(([k, v]) => [k, { start: v.startMoves, live: v.live, winner: v.outcome?.winner ?? null }])));
