// ヘックス(3D 9×9盤面)のルール動画 5 本の局面を作る。出力: tools/rule_video/hex-steps.json
// 9×9 (r0..r8, c0..c8, i=r*9+c)。赤(0)=あなた(上r0↔下r8)、青(1)=CPU(左c0↔右c8)。
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import * as C from '../../web/pc-firebase/core/asobi-pc-core.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const sq = (r, c) => r * 9 + c;
const newG = () => C.newMatchNamed('hex', 'size=9', '1', '0', 1, 'あなた');
const view = (h) => JSON.parse(C.viewJson(h, 0));

function buildStep(prefix, live) {
  const h = newG();
  for (const m of prefix) {
    const v = view(h);
    if (!v.legal.includes(m)) throw new Error(`illegal hex prefix ${m}`);
    C.playMove(h, m);
  }
  const startView = view(h);
  const rec = C.matchRecord(h);
  const liveMoves = [];
  for (const m of live) {
    const v = view(h);
    if (!v.legal.includes(m)) throw new Error(`illegal hex live ${m}`);
    liveMoves.push({ seat: v.toMove, m });
    C.playMove(h, m);
  }
  const endView = view(h);
  C.dropMatch(h);
  return { rec, startMoves: startView.moves, live: liveMoves, win: endView.board.win || [], outcome: endView.outcome || null };
}

// Step 1: 何をするゲーム？
const s1 = buildStep([], []);

// Step 2: 石を置く (中央 4,4=40 → CPU 3,4=31 → 5,4=49)
const s2 = buildStep([], [sq(4, 4), sq(3, 4), sq(5, 4)]);

// Step 3: つながり方 (4,4=40 を置いたあと、となり6マスの1つ 5,4=49 や 3,5=32 へつなげる)
const s3 = buildStep([sq(4, 4), sq(4, 2)], [sq(5, 4), sq(4, 1), sq(3, 5)]);

// Step 4: 相手の道をふさぐ (青が左から横へ (4,0)(4,1)(4,2)(4,3) と伸ばしてくるのを、赤が (4,4) で止める!)
const s4 = buildStep(
  [
    sq(1, 4), sq(4, 0),
    sq(2, 4), sq(4, 1),
    sq(6, 4), sq(4, 2),
    sq(7, 4),
  ],
  [sq(4, 3), sq(4, 4)] // CPU places (4,3) extending its chain -> You block at (4,4)!
);

// Step 5: つなぎ切ると勝ち (赤が r0..r8 を曲がりながらつなぎ切る! 最後の1手 (5,4)=49 で完成)
// Path: (0,5),(1,5),(2,4),(3,4),(4,4),(5,4),(6,3),(7,3),(8,3)
// Check adjacency in hex (dr,dc in (0,±1),(±1,0),(1,-1),(-1,1)):
// (0,5)-(1,5)[+1,0], (1,5)-(2,4)[+1,-1], (2,4)-(3,4)[+1,0], (3,4)-(4,4)[+1,0], (4,4)-(5,4)[+1,0], (5,4)-(6,3)[+1,-1], (6,3)-(7,3)[+1,0], (7,3)-(8,3)[+1,0]
const s5 = buildStep(
  [
    sq(0, 5), sq(3, 1),
    sq(1, 5), sq(3, 2),
    sq(2, 4), sq(3, 3),
    sq(3, 4), sq(5, 5),
    sq(4, 4), sq(5, 6),
    sq(6, 3), sq(5, 7),
    sq(7, 3), sq(2, 6),
    sq(8, 3), sq(2, 7),
  ],
  [sq(5, 4)]
);
if (!s5.outcome || s5.outcome.winner !== 0 || s5.win.length < 9) {
  throw new Error('hex s5 must win: ' + JSON.stringify({ out: s5.outcome, win: s5.win }));
}

const out = { id: 'hex', rule: 'size=9', seed: '1', steps: { 1: s1, 2: s2, 3: s3, 4: s4, 5: s5 } };
fs.writeFileSync(path.join(__dirname, 'hex-steps.json'), JSON.stringify(out, null, 2));
console.log('hex-steps.json OK:', Object.fromEntries(Object.entries(out.steps).map(([k, v]) => [k, { start: v.startMoves, live: v.live, winLen: v.win.length, winner: v.outcome?.winner ?? null }])));
