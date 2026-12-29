// 五目ならべ(3D 盤面)のルール動画 5 本の局面を作る。出力: tools/rule_video/gomoku-steps.json
// 15×15 (r0..r14, c0..c14, i = r*15+c)。黒(0)=あなた、白(1)=CPU。
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import * as C from '../../web/pc-firebase/core/asobi-pc-core.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pt = (r, c) => r * 15 + c;
const newG = () => C.newMatchNamed('gomoku', '', '1', '0', 1, 'あなた');
const view = (h) => JSON.parse(C.viewJson(h, 0));

function buildStep(prefix, live) {
  const h = newG();
  for (const m of prefix) {
    if (!view(h).legal.includes(m)) throw new Error(`illegal gomoku prefix ${m}`);
    C.playMove(h, m);
  }
  const startView = view(h);
  const rec = C.matchRecord(h);
  const liveMoves = [];
  for (const m of live) {
    const v = view(h);
    if (!v.legal.includes(m)) throw new Error(`illegal gomoku live ${m}`);
    liveMoves.push({ seat: v.toMove, m });
    C.playMove(h, m);
  }
  const endView = view(h);
  C.dropMatch(h);
  return { rec, startMoves: startView.moves, live: liveMoves, win: endView.board.win || [], outcome: endView.outcome || null };
}

// Step 1: 何をするゲーム？ (初期盤面)
const s1 = buildStep([], []);

// Step 2: 石を置く (中央付近で交互に打つ)
const s2 = buildStep([], [pt(7, 7), pt(7, 8), pt(6, 7)]);

// Step 3: 相手の四を止める (白が (8,5)(8,6)(8,7) に3つ並べ、次の手で (8,8) に4つ目 → 黒が (8,9) で止める)
// 黒は (8,4) 側を先に押さえているので、白は (8,9) の片側だけ空き。
const s3 = buildStep(
  [pt(7, 7), pt(8, 5), pt(8, 4), pt(8, 6), pt(6, 7), pt(8, 7), pt(6, 8)],
  [pt(8, 8), pt(8, 9)] // CPU plays (8,8) making 4, human blocks at (8,9)
);

// Step 4: 5つ並べて勝ち (斜めに4つ並んだ黒が5つ目を置いて勝利！)
const s4 = buildStep(
  [pt(5, 5), pt(5, 8), pt(6, 6), pt(6, 8), pt(7, 7), pt(7, 9), pt(8, 8), pt(9, 6)],
  [pt(9, 9)]
);
if (!s4.outcome || s4.outcome.winner !== 0 || s4.win.length !== 5) throw new Error('s4 must win with 5: ' + JSON.stringify(s4));

// Step 5: 長連(6つ以上)は勝ちにならない (黒 (7,4)(7,5)(7,6) + (7,8)(7,9) の間 (7,7) に打って6連 → 終局せずCPUが続けて打つ)
const s5 = buildStep(
  [pt(7, 4), pt(5, 5), pt(7, 5), pt(5, 6), pt(7, 6), pt(5, 8), pt(7, 8), pt(6, 5), pt(7, 9), pt(6, 6)],
  [pt(7, 7), pt(6, 7)]
);
if (s5.outcome) throw new Error('s5 6-in-a-row should NOT win under standard rules: ' + JSON.stringify(s5.outcome));

const out = { id: 'gomoku', seed: '1', steps: { 1: s1, 2: s2, 3: s3, 4: s4, 5: s5 } };
fs.writeFileSync(path.join(__dirname, 'gomoku-steps.json'), JSON.stringify(out, null, 2));
console.log('gomoku-steps.json OK:', Object.fromEntries(Object.entries(out.steps).map(([k, v]) => [k, { start: v.startMoves, live: v.live, winLen: v.win.length, winner: v.outcome?.winner ?? null }])));
