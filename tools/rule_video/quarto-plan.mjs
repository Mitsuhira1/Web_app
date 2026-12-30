// クアルト(3D 盤面)のルール動画 5 本の局面を作る。出力: tools/rule_video/quarto-steps.json
// 4×4 (0..15)、駒 0..15 (bit0=濃い木, bit1=高い, bit2=四角い, bit3=穴あり)。
// 先手(0)=あなた、後手(1)=CPU。手番は pick(渡す) → 相手が place(置く) → pick(渡す) の順。
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import * as C from '../../web/pc-firebase/core/asobi-pc-core.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const newG = () => C.newMatchNamed('quarto', '', '1', '0', 1, 'あなた');
const view = (h) => JSON.parse(C.viewJson(h, 0));

function buildStep(prefix, live) {
  const h = newG();
  for (const m of prefix) {
    const v = view(h);
    if (!v.legal.includes(m)) throw new Error(`illegal quarto prefix ${m} (phase=${v.board.phase}, toMove=${v.toMove}, legal=${v.legal})`);
    C.playMove(h, m);
  }
  const startView = view(h);
  const rec = C.matchRecord(h);
  const liveMoves = [];
  for (const m of live) {
    const v = view(h);
    if (!v.legal.includes(m)) throw new Error(`illegal quarto live ${m} (phase=${v.board.phase}, toMove=${v.toMove}, legal=${v.legal})`);
    liveMoves.push({ seat: v.toMove, phase: v.board.phase, m });
    C.playMove(h, m);
  }
  const endView = view(h);
  C.dropMatch(h);
  return { rec, startMoves: startView.moves, live: liveMoves, winLine: endView.board.winLine || null, outcome: endView.outcome || null };
}

// Step 1: 何をするゲーム？
const s1 = buildStep([], []);

// Step 2: 駒を渡す (最初の番: あなたが駒 2(明・高・丸・穴なし)を選んで渡す → CPU がマス 5 に置く)
const s2 = buildStep([], [2, 5]);

// Step 3: 駒を置く (CPU があなたに駒 9(濃・低・丸・穴あり)を渡した直後 → あなたがマス 6 に置き、次に駒 4(明・低・四角・穴なし)を CPU へ渡す)
const s3 = buildStep([2, 5, 9], [6, 4]);

// Step 4: 危ない駒は渡さない
// 上段 0, 1, 2 に「高い(bit1=2)」駒が 3 つ並んでいる状態を作る!
// 駒 2(0010:明高丸無), 駒 7(0111:濃高角無), 駒 10(1010:明高丸穴) → 共通点は「高い(bit1)」のみ!
// Prefix:
//   m0: P0 pick 2
//   m1: P1 place 0 (cell 0 = 2), m2: P1 pick 7
//   m3: P0 place 1 (cell 1 = 7), m4: P0 pick 10
//   m5: P1 place 2 (cell 2 = 10), m6: P1 pick 0 (safe short piece 0!)
//   m7: P0 place 12 (cell 12 = 0) -> Now P0 is in `pick` phase!
//   If P0 gave any tall piece (e.g. 15 = 濃高角穴), CPU would place at cell 3 and WIN!
//   Instead P0 gives safe short piece 1 (濃低丸無) -> CPU places at cell 3, NO WIN!
const s4Pre = [2, 0, 7, 1, 10, 2, 0, 12];
const s4 = buildStep(s4Pre, [1, 3]);
if (s4.outcome) throw new Error('quarto s4 should not end game');

// Step 5: そろえて勝ち
// 斜め 0, 5, 10 に「濃い木(bit0=1)」の駒 3 つが並び、CPU が「濃い木」の駒 15 を渡してきた!
// 0: piece 1(0001), 5: piece 3(0011), 10: piece 13(1101) -> 共通点は濃い木(bit0)のみ!
// Prefix:
//   m0: P0 pick 1
//   m1: P1 place 0 (1), m2: P1 pick 3
//   m3: P0 place 5 (3), m4: P0 pick 13
//   m5: P1 place 10 (13), m6: P1 pick 15 (CPU blunders dark piece 15!)
// Live: P0 places piece 15 at cell 15 -> diagonal [0,5,10,15] all dark -> WIN!
const s5 = buildStep([1, 0, 3, 5, 13, 10, 15], [15]);
if (!s5.outcome || s5.outcome.winner !== 0) throw new Error('quarto s5 must win: ' + JSON.stringify(s5.outcome));

const out = { id: 'quarto', seed: '1', steps: { 1: s1, 2: s2, 3: s3, 4: s4, 5: s5 } };
fs.writeFileSync(path.join(__dirname, 'quarto-steps.json'), JSON.stringify(out, null, 2));
console.log('quarto-steps.json OK:', Object.fromEntries(Object.entries(out.steps).map(([k, v]) => [k, { start: v.startMoves, live: v.live, winLine: v.winLine, winner: v.outcome?.winner ?? null }])));
