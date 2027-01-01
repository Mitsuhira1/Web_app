// ヒット＆ブロー(3D 盤面)のルール動画 5 本の局面を作る。出力: tools/rule_video/hitblow-steps.json
// 対戦・4桁 (digits=4, solo=false)。先手(0)=あなた、後手(1)=CPU。
// 秘密の数: あなた=1357, CPU=2468。
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import * as C from '../../web/pc-firebase/core/asobi-pc-core.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const newG = () => C.newMatchNamed('hitblow', '', '1', '0', 1, 'あなた');
const view = (h) => JSON.parse(C.viewJson(h, 0));

function buildStep(prefix, live) {
  const h = newG();
  for (const m of prefix) {
    const v = view(h);
    if (!v.legal.includes(m)) throw new Error(`illegal hitblow prefix ${m} (toMove=${v.toMove}, setting=${v.board.setting})`);
    C.playMove(h, m);
  }
  const startView = view(h);
  const rec = C.matchRecord(h);
  const liveMoves = [];
  for (const m of live) {
    const v = view(h);
    if (!v.legal.includes(m)) throw new Error(`illegal hitblow live ${m} (toMove=${v.toMove}, setting=${v.board.setting})`);
    liveMoves.push({ seat: v.toMove, m, digits: String(m).padStart(4, '0').split('').map(Number) });
    C.playMove(h, m);
  }
  const endView = view(h);
  C.dropMatch(h);
  return { rec, startMoves: startView.moves, live: liveMoves, guesses: endView.board.guesses, outcome: endView.outcome || null };
}

// Step 1: 何をするゲーム？ (両者が秘密の数を決めた直後の盤面を見せて全体構造を紹介!)
const s1 = buildStep([1357, 2468], []);

// Step 2: 自分の秘密の数を決める (初期状態から 1,3,5,7 を入れて決定 → CPU も秘密の数を決定)
const s2 = buildStep([], [1357, 2468]);

// Step 3: 予想とヒット／ブロー (2,4,8,0 を予想 → 2と4が位置一致(2ヒット赤ピン)、8が数字のみ一致(1ブロー白ピン)!)
const s3 = buildStep([1357, 2468], [2480]);

// Step 4: 相手の番と記録 (あなたの 1 回目の予想 2480 のあと、CPU が 1390 を予想 → あなたが絞って 2460 を予想!)
const s4 = buildStep([1357, 2468, 2480], [1390, 2460]);

// Step 5: 4ヒットで正解 (2480→2H1B, 2460→3H0B の記録から 2468 を当てて4ヒット! 後手 CPU にも最後の1回があり外れてあなたの勝ち!)
const s5 = buildStep([1357, 2468, 2480, 1390, 2460, 1350], [2468, 1359]);
if (!s5.outcome || s5.outcome.winner !== 0) throw new Error('hitblow s5 must win: ' + JSON.stringify(s5.outcome));

const out = { id: 'hitblow', seed: '1', steps: { 1: s1, 2: s2, 3: s3, 4: s4, 5: s5 } };
fs.writeFileSync(path.join(__dirname, 'hitblow-steps.json'), JSON.stringify(out, null, 2));
console.log('hitblow-steps.json OK:', Object.fromEntries(Object.entries(out.steps).map(([k, v]) => [k, { start: v.startMoves, live: v.live.map((x) => `${x.seat}:${x.digits.join('')}`), guesses: v.guesses, winner: v.outcome?.winner ?? null }])));
