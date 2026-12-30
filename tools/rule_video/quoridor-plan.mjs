// コリドール(3D 盤面)のルール動画 6 本の局面を作る。出力: tools/rule_video/quoridor-steps.json
// 9×9 (x=0..8, y=0..8)。赤(0)=あなた(開始 4,8 → ゴール y=0)、青(1)=CPU(開始 4,0 → ゴール y=8)。
// 手の符号: コマ移動 = y*9+x (<100) / 壁 = 100 + (y*8+x)*2 + (vertical?1:0)
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import * as C from '../../web/pc-firebase/core/asobi-pc-core.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const mv = (x, y) => y * 9 + x;
const wall = (x, y, v = false) => 100 + (y * 8 + x) * 2 + (v ? 1 : 0);
const newG = () => C.newMatchNamed('quoridor', '', '1', '0', 1, 'あなた');
const view = (h) => JSON.parse(C.viewJson(h, 0));

function buildStep(prefix, live) {
  const h = newG();
  for (const m of prefix) {
    const v = view(h);
    if (!v.legal.includes(m)) throw new Error(`illegal quoridor prefix ${m} (toMove=${v.toMove}, pawns=${JSON.stringify(v.board.pawns)})`);
    C.playMove(h, m);
  }
  const startView = view(h);
  const rec = C.matchRecord(h);
  const liveMoves = [];
  for (const m of live) {
    const v = view(h);
    if (!v.legal.includes(m)) throw new Error(`illegal quoridor live ${m} (toMove=${v.toMove}, pawns=${JSON.stringify(v.board.pawns)}, legalSample=${v.legal.slice(0, 12)})`);
    liveMoves.push({ seat: v.toMove, m });
    C.playMove(h, m);
  }
  const endView = view(h);
  C.dropMatch(h);
  return { rec, startMoves: startView.moves, live: liveMoves, outcome: endView.outcome || null };
}

// Step 1: 何をするゲーム？
const s1 = buildStep([], []);

// Step 2: コマを進める (赤 (4,8)->(4,7) → CPU 青 (4,0)->(4,1))
const s2 = buildStep([], [mv(4, 7), mv(4, 1)]);

// Step 3: 壁を置いて回り道させる (赤 (4,7), 青 (4,1) のあと、赤が (3,1) に横壁を置いて青の前をふさぐ → 青は (3,1) へ回り道!)
const s3 = buildStep([mv(4, 7), mv(4, 1)], [wall(3, 1, false), mv(3, 1)]);

// Step 4: 壁の置けない置き方 (盤上に壁が並んでいる状態:
//   - 横壁 (3,1) がすでにある → (3,1) の縦壁は交差で赤(置けない)!
//   - さらに (0,2),(2,2),(4,2),(6,2) に横壁を置くと、縦壁 (7,1) や最後のすき間をふさぐ壁で青の道が完全封鎖!
//   Wait: 9 columns across needs 4 walls of length 2 (x=0,2,4,6) covering cols 0-1, 2-3, 4-5, 6-7, leaving ONLY col 8!
//   If we also put vertical wall at (7,0) or horizontal wall at (7,2)? No, (7,2) overlaps (6,2)!
//   Put horizontal walls at (0,2), (2,2), (4,2) (cols 0-5) + (7,1) horizontal (cols 7-8, y=1) + vertical (6,1) (between col 6 and 7, y=1..2)!
//   Wait: easiest sealed-path proof: box Blue in corner or across row 1!
//   Blue is at (4,0). Put horizontal wall (3,0) [blocks (3,0)-(3,1) and (4,0)-(4,1)]? Wait that only blocks downward from (3,0),(4,0).
//   Even cleaner: Blue is at (0,0) (top-left corner!), horizontal wall at (0,0) blocks downward from (0,0)&(1,0), vertical wall at (1,0) blocks right from (1,0)&(1,1) -> wait then vertical wall (0,0) would trap Blue at (0,0)!
//   YES!! Look how simple that is:
//   Blue moves (4,0)->(3,0)->(2,0)->(1,0)->(0,0), Red places horizontal wall (0,0), then trying to place vertical wall (0,0) BOTH crosses horizontal wall (0,0) AND look: if horizontal wall is at (0,0) [y=0, cols 0..1], placing vertical wall at (1,0) [between col 1 and 2, rows 0..1] COMPLETELY TRAPS Blue in {(0,0),(1,0)} with NO crossing!
//   WAIT A SECOND! That's GENIUS!!
//   Check:
//   - Wall 1 (already placed): horizontal wall at (3,3) -> trying vertical (3,3) shows CROSSING illegal (red)!
//   - Wall 2 (already placed): horizontal wall at (0,0) (blocks y=0->1 at cols 0,1) while Blue is at (0,0)!
//   - Trying vertical wall at (1,0) (between col 1 and col 2, y=0..1): does NOT overlap or cross anything, YET completely seals Blue inside {(0,0),(1,0)} so it turns RED (completely blocks path)!
const s4Pre = [
  wall(3, 3, false), mv(3, 0),
  mv(4, 7),          mv(2, 0),
  mv(4, 6),          mv(1, 0),
  wall(0, 0, false), mv(0, 0),
];
const s4 = buildStep(s4Pre, []);
// Verify both illegal wall codes are indeed NOT in legal!
{
  const h = newG();
  for (const m of s4Pre) C.playMove(h, m);
  const leg = view(h).legal;
  if (leg.includes(wall(3, 3, true))) throw new Error('s4 crossing wall should be illegal');
  if (leg.includes(wall(1, 0, true))) throw new Error('s4 sealing wall should be illegal');
  C.dropMatch(h);
}

// Step 5: 飛び越える (赤 (4,5) と青 (4,4) が正面で向き合う → 赤が (4,3) へ 1 手で 2 マス飛び越える!)
const s5 = buildStep(
  [
    mv(4, 7), mv(4, 1),
    mv(4, 6), mv(4, 2),
    mv(4, 5), mv(4, 3),
    mv(4, 4), // wait: after (4,5) vs (4,3), Red moves to (4,4) -> now (4,4) and (4,3) face each other, Blue's turn!
  ].slice(0, 6), // Wait: after 6 moves: Red=(4,5), Blue=(4,3). Add Red=(3,5)? No, let Blue move to (4,4)!
  []
);
// Wait: let's make it Red's turn with Red=(4,5) and Blue=(4,4)!
// 1. R(4,7) B(4,1)  2. R(4,6) B(4,2)  3. R(4,5) B(4,3)  4. R(wall 0,7) B(4,4) -> Red=(4,5), Blue=(4,4), Red's turn!
const s5Real = buildStep(
  [
    mv(4, 7), mv(4, 1),
    mv(4, 6), mv(4, 2),
    mv(4, 5), mv(4, 3),
    wall(0, 7, false), mv(4, 4),
  ],
  [mv(4, 3)]
);

// Step 6: 勝ち方 (赤が (4,1) まで到達 → (4,0) の赤い線の列に入って勝利!)
const s6 = buildStep(
  [
    mv(4, 7), mv(4, 1),
    mv(4, 6), mv(4, 2),
    mv(4, 5), mv(3, 2),
    mv(4, 4), mv(3, 3),
    mv(4, 3), mv(3, 4),
    mv(4, 2), mv(3, 5),
    mv(4, 1), mv(3, 6),
  ],
  [mv(4, 0)]
);
if (!s6.outcome || s6.outcome.winner !== 0) throw new Error('quoridor s6 must win: ' + JSON.stringify(s6.outcome));

const out = { id: 'quoridor', seed: '1', steps: { 1: s1, 2: s2, 3: s3, 4: s4, 5: s5Real, 6: s6 } };
fs.writeFileSync(path.join(__dirname, 'quoridor-steps.json'), JSON.stringify(out, null, 2));
console.log('quoridor-steps.json OK:', Object.fromEntries(Object.entries(out.steps).map(([k, v]) => [k, { start: v.startMoves, live: v.live, winner: v.outcome?.winner ?? null }])));
