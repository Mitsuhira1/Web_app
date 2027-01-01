// ライアーズダイス(3D 盤面)のルール動画 5 本の局面を作る。出力: tools/rule_video/liarsdice-steps.json
// 4人・サイコロ5個ずつ・1のワイルドあり(標準)。
// seed=2 の出目: P0=[1,2,3,3,5], P1=[1,1,2,3,6], P2=[1,2,4,5,6], P3=[2,4,5,5,6]
// 合計: 1=4個, 純4=2個(1込み6個), 純5=4個(1込み8個), 純3=3個(1込み7個)
// 手の符号: 0=ダウト!, 1=ジャスト!, 100+qty*10+face=「faceがqty個」と宣言
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import * as C from '../../web/pc-firebase/core/asobi-pc-core.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const bid = (qty, face) => 100 + qty * 10 + face;
const DOUBT = 0;
const newG = () => C.newMatchNamed('liarsdice', '', '2', '0', 1, 'あなた');
const view = (h) => JSON.parse(C.viewJson(h, 0));

function buildStep(prefix, live) {
  const h = newG();
  for (const m of prefix) {
    const v = view(h);
    if (!v.legal.includes(m)) throw new Error(`illegal liarsdice prefix ${m} (toMove=${v.toMove}, legal=${v.legal.slice(0, 12)})`);
    C.playMove(h, m);
  }
  const startView = view(h);
  const rec = C.matchRecord(h);
  const liveMoves = [];
  for (const m of live) {
    const v = view(h);
    if (!v.legal.includes(m)) throw new Error(`illegal liarsdice live ${m} (toMove=${v.toMove}, legal=${v.legal.slice(0, 12)})`);
    liveMoves.push({ seat: v.toMove, m, qty: m >= 100 ? Math.floor((m - 100) / 10) : 0, face: m >= 100 ? (m - 100) % 10 : 0 });
    C.playMove(h, m);
  }
  const endView = view(h);
  C.dropMatch(h);
  return {
    rec,
    startMoves: startView.moves,
    live: liveMoves,
    lastRound: endView.board.lastRound || null,
    diceCounts: endView.board.diceCounts,
  };
}

// Step 1: 何をするゲーム？ (ラウンド1開始・あなたの手元 [1,2,3,3,5] が見える)
const s1 = buildStep([], []);

// Step 2: 宣言する (あなた「3が4個」→ CPU1「3が5個」(個数増) → CPU2「5が5個」(同じ個数で大きい目))
const s2 = buildStep([], [bid(4, 3), bid(5, 3), bid(5, 5)]);

// Step 3: ダウトで判定する (ダウト成功! 4の目+1の目は計6個。CPU3が「4が8個」と多すぎる宣言 → あなたがダウト! → CPU3がダイス1個失う)
const s3 = buildStep([bid(5, 4), bid(6, 4), bid(7, 4), bid(8, 4)], [DOUBT]);
if (!s3.lastRound || !s3.lastRound.losers.includes(3)) throw new Error('ld s3 expected CPU3 to lose: ' + JSON.stringify(s3.lastRound));

// Step 4: ダウトが外れると (ダウト失敗! 5の目+1の目は計8個。CPU3が「5が7個」と宣言 → あなたがダウト! → 8個あって足りているのであなたが1個失う)
const s4 = buildStep([bid(4, 5), bid(5, 5), bid(6, 5), bid(7, 5)], [DOUBT]);
if (!s4.lastRound || !s4.lastRound.losers.includes(0)) throw new Error('ld s4 expected P0 to lose: ' + JSON.stringify(s4.lastRound));

// Step 5: 「1」はどの目の代わりにもなる (純粋な4は2個だけだが、1が4個あるので合計6個! CPU3「4が6個」→ あなたがダウト! → 4と1が両方光って6個に届き、1がワイルドとして数えられることを実演!)
const s5 = buildStep([bid(3, 4), bid(4, 4), bid(5, 4), bid(6, 4)], [DOUBT]);
if (!s5.lastRound || s5.lastRound.actualCount !== 6 || !s5.lastRound.losers.includes(0)) {
  throw new Error('ld s5 expected actualCount=6 and P0 lose: ' + JSON.stringify(s5.lastRound));
}

const out = { id: 'liarsdice', seed: '2', steps: { 1: s1, 2: s2, 3: s3, 4: s4, 5: s5 } };
fs.writeFileSync(path.join(__dirname, 'liarsdice-steps.json'), JSON.stringify(out, null, 2));
console.log('liarsdice-steps.json OK:', Object.fromEntries(Object.entries(out.steps).map(([k, v]) => [k, { start: v.startMoves, live: v.live.map((x) => `${x.seat}:${x.m}`), actual: v.lastRound?.actualCount ?? null, losers: v.lastRound?.losers ?? null }])));
