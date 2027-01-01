// チェス(3D 盤面)のルール動画 7 本の局面を作る。出力: tools/rule_video/chess-steps.json
// 8×8 (r0=rank8..r7=rank1, c0=a..c7=h, i=r*8+c)。白(0)=あなた、黒(1)=CPU。
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import * as C from '../../web/pc-firebase/core/asobi-pc-core.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const sq = (s) => (8 - Number(s[1])) * 8 + ('abcdefgh'.indexOf(s[0]));
const cFrom = (m) => m & 63;
const cTo = (m) => (m >> 6) & 63;
const cPro = (m) => (m >> 12) & 15;
const newG = () => C.newMatchNamed('chess', '', '1', '0', 1, 'あなた');
const view = (h) => JSON.parse(C.viewJson(h, 0));

function findMove(h, fromStr, toStr, pro = 0) {
  const f = sq(fromStr), t = sq(toStr), v = view(h);
  const ms = v.legal.filter((m) => cFrom(m) === f && cTo(m) === t && cPro(m) === pro);
  if (!ms.length) throw new Error(`illegal chess move ${fromStr}->${toStr} pro=${pro}`);
  return ms[0];
}
function playUci(h, u) {
  const f = u.slice(0, 2), t = u.slice(2, 4);
  const proMap = { q: 5, r: 4, b: 3, n: 2 };
  const pro = u[4] ? proMap[u[4]] : 0;
  const m = findMove(h, f, t, pro);
  const seat = view(h).toMove;
  C.playMove(h, m);
  return { seat, m, from: cFrom(m), to: cTo(m), pro };
}
function buildStep(prefix, live) {
  const h = newG();
  for (const u of prefix) playUci(h, u);
  const startView = view(h);
  const rec = C.matchRecord(h);
  const liveMoves = [];
  for (const u of live) liveMoves.push(playUci(h, u));
  const endView = view(h);
  C.dropMatch(h);
  return { rec, startMoves: startView.moves, live: liveMoves, endCheck: !!endView.board.check, outcome: endView.outcome || null };
}

// Step 1: 何をするゲーム？
const s1 = buildStep([], []);

// Step 2: 駒の動かし方 (ポーン2マス前進 e2e4 → CPU e7e5 → ナイトのL字ジャンプ g1f3)
const s2 = buildStep([], ['e2e4', 'e7e5', 'g1f3']);

// Step 3: 相手の駒を取る (e2e4, d7d5 の局面から、白ポーンが斜めに d5 を取る!)
const s3 = buildStep(['e2e4', 'd7d5'], ['e4d5']);

// Step 4: キャスリング (e4 e5 Nf3 Nc6 Bc4 Nf6 → キングサイドキャスリング e1g1!)
const s4 = buildStep(['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'g8f6'], ['e1g1']);

// Step 5: アンパッサン (e2e4 a7a6 e4e5 → live: CPU d7d5 の2マス進み → 白 e5d6 アンパッサン!)
const s5 = buildStep(['e2e4', 'a7a6', 'e4e5'], ['d7d5', 'e5d6']);

// Step 6: プロモーション (白ポーンが7段目 g7 まで進み、g7h8=Q または g7g8=Q でクイーンに昇格!)
const s6Pre = [
  'a2a4', 'b7b5',
  'a4b5', 'a7a6',
  'b5a6', 'c7c6',
  'a6a7', 'c6c5',
];
// Live: White pawn a7xb8=Q (Wait: b8 has knight, a8 has rook! Move a8 rook away or capture b8 knight: a7b8q!)
// Even cleaner: move Black rook a8 -> c8 or knight b8 -> c6 first? We already have c6 empty if Black played d7d6 instead of c7c6!
const s6PreClean = [
  'a2a4', 'b7b5',
  'a4b5', 'a7a6',
  'b5a6', 'b8c6',
  'a6a7', 'a8b8',
];
// Now a8 is EMPTY! White pawn on a7 simply advances straight to a8 and promotes to Queen (a7a8q)!
const s6 = buildStep(s6PreClean, ['a7a8q']);

// Step 7: チェックとチェックメイト (3手: チェック → 玉逃げ → チェックメイト！)
// Prefix: 1. e4 e5 2. Bc4 Nc6 3. Qh5 g6 4. Qf3 -> threatens Qxf7#; instead let's have:
// 1. e4 e5 2. Bc4 a6 3. Qf3 Nf6 4. Qb3 (eyes f7) -> wait:
// Super clean 3-ply check -> escape -> mate:
// 1. e4 e5 2. Bc4 d6 3. Qh5 Kd7? No, let CPU escape to e7 after Bxf7+, then Qg5#? Wait:
// 1. e4 e5 2. Bc4 Nc6 3. Qh5 d6 4. Nf3 a6 (Wait: now live 1: Qxf7 is mate in 1, what about check first?)
// Look: 1. e4 e5 2. Bc4 d6 3. Qf3 a6 4. Qh5 (no, already Qxf7+)
// Look at: 1. e4 e5 2. Nf3 f6 3. Bc4 g6 4. Nc3 a6 -> no.
// How about: 1. e4 e5 2. Bc4 Nc6 3. Qh5 a6 (live 1: Bxf7+ [Check! Protected by Qh5! Only move: Ke7!] -> live 2: Ke7 -> live 3: Qxe5+? No, wait if White also has Nc3 and d4 -> Nd5#? Let's test!)
// 1. e4 e5 2. Bc4 Nc6 3. Nc3 a6 4. Qh5 b6 ->
//   Live 1: Bxf7+ (Check! Protected by Qh5, so Ke7 is FORCED!)
//   Live 2: Ke7
//   Live 3: Nd5+ (Check! Can Black play Kd6? Yes.)
// Better: 1. e4 e5 2. Bc4 b6 3. Qh5 d6 ->
//   Live 1: Bxf7+ (Ke7 forced)
//   Live 2: Ke7
//   Live 3: ... wait why not put Queen on f7?
//   Look at: 1. e4 e5 2. Bc4 d6 3. Qf3 f6? (blocks f6) -> 4. Qb3 (eyes f7+g8)
//   Wait: 1. e4 e5 2. Bc4 Bc5 3. Qh5 Qe7 (defends f7) -> no.
//   Let's check a classic 2-move mate:
//   Prefix: 1. e4 f6 2. d4 g5 3. Nc3 a6 4. Be2 b6 ->
//   Live 1: Bh5# (mate in 1). What if 3...h6 so 4. Qh5+ (Check!) -> 4...g6 (only block? No, g5 is already on g5! What if 1. e4 e5 2. d4 f6 3. Bc4 h6 -> 4. Qh5+ Ke7 [or g6] -> 5. Qf7#!!)
//   OH!! YES!! CHECK THAT OUT!!
//   Prefix: 1. e4 e5 2. Bc4 h6 3. Nf3 a6 (Wait: if Black plays 1...e5 2. Bc4 f6?? 3. d3 a6 -> Live 1: Qh5+ (Check!))
//   Black replies: g6 (blocks check!) -> Wait after g6, Qf7 is blocked by g6! Instead Black replies Ke7 (king escapes!), THEN Qf7+ Kd6...
//   WHAT IF: 1. e4 e5 2. Bc4 f6 3. d4 d6 (d6 blocks Kd6? No, d6 is pawn so d6 is OCCUPIED, d7 is open? Wait d7 is empty, c7 is pawn, e7 is empty!)
//   Even simpler: 1. e4 e5 2. Bc4 Nc6 3. Qh5 g6 -> NO, after 4. Qf3, if Black plays f5?
//   Let's search cleanly over a short natural opening for a 3-ply Check -> Reply -> Checkmate!
function findMateStep7() {
  const pre = ['e2e4', 'e7e5', 'f1c4', 'f7f6', 'd2d3', 'd7d6'];
  // Wait: after Qh5+, Black plays g6 (blocks), then ... let's check if Bf7+ / Qh5+ leads to mate in 2!
  const candidates = [
    ['e2e4', 'e7e5', 'f1c4', 'b8c6', 'd1f3', 'f8c5', 'b1c3', 'g8f6', 'c3d5'],
    ['e2e4', 'e7e5', 'f1c4', 'd7d6', 'd1f3', 'f7f6', 'g1e2', 'a7a6'],
    ['e2e4', 'f7f6', 'd2d4', 'g7g5', 'f1c4', 'e7e6'],
    ['e2e4', 'e7e5', 'f1c4', 'f7f6', 'b1c3', 'd7d6', 'g1f3', 'c8g4'],
    ['e2e4', 'e7e5', 'f1c4', 'b8c6', 'g1f3', 'f7f6', 'b1c3', 'd7d6'],
    ['e2e4', 'e7e5', 'd1h5', 'g7g6', 'h5e5', 'f8e7', 'f1c4', 'd7d6'],
    // Classic Queen+Bishop mate on f7 with a check first:
    ['e2e4', 'e7e5', 'f1c4', 'b8c6', 'd1h5', 'g8f6', 'g1f3', 'f8e7'],
    // Back-rank / King-walk mate:
    ['e2e4', 'e7e5', 'f1c4', 'f7f6', 'd1h5', 'g7g6', 'h5f3', 'b8c6', 'f3b3', 'g8h6'],
    ['e2e4', 'f7f6', 'f1c4', 'g7g6', 'd1f3', 'e7e6', 'b1c3', 'f8e7'],
    // Fool's/Scholar's variant: 1. e4 e5 2. Bc4 Nc6 3. Qf3 Nd4? 4. Qxf7# (that's mate in 1).
    // 2-move mate: 1. e4 e5 2. Qh5 Nc6 3. Bc4 g6 4. Qf3 d6? -> 5. Qxf7# (mate in 1).
    // 2-move mate WITH CHECK FIRST:
    // 1. e4 e5 2. Bc4 d6 3. Nf3 a6 4. Nc3 b6 -> no.
    // 1. e4 e5 2. Nf3 f6 3. Nxe5 fxe5 -> live 1: Qh5+ (check!), live 2: g6 (blocks) -> live 3: Qxe5+ (check, not mate).
    // 1. e4 f6 2. d4 g5 -> if Black also has h6, wait: 1. e4 f6 2. d4 e6 3. Bd3 g5 -> live 1: Qh5+ (Check!), live 2: Ke7 (only move!), live 3: Bxg5+ (wait, Nf6 blocks). If Black's g8 knight moved to h6: 1. e4 f6 2. d4 g5 3. Nc3 Nh6 -> 4. Qh5+ Nf7 (only move) -> 5. Bc4 e6 ...
    // OH! Legal's mate!! 1. e4 e5 2. Nf3 d6 3. Bc4 Bg4 4. Nc3 g6 5. Nxe5 Bxd1 -> Live 1: Bxf7+ (Check! Ke7 forced!) -> Live 2: Ke7 -> Live 3: Nd5# (CHECKMATE!!)
    ['e2e4', 'e7e5', 'g1f3', 'd7d6', 'f1c4', 'c8g4', 'b1c3', 'g7g6', 'f3e5', 'g4d1'],
  ];
  for (const pre of candidates) {
    const h = newG();
    for (const u of pre) playUci(h, u);
    const rec0 = C.matchRecord(h);
    for (const m1 of view(h).legal) {
      const h1 = C.restoreMatch(rec0);
      C.playMove(h1, m1);
      const v1 = view(h1);
      if (!v1.board.check || v1.outcome) { C.dropMatch(h1); continue; }
      const rec1 = C.matchRecord(h1);
      for (const m2 of v1.legal) {
        const h2 = C.restoreMatch(rec1);
        C.playMove(h2, m2);
        const v2 = view(h2);
        if (v2.outcome) { C.dropMatch(h2); continue; }
        const rec2 = C.matchRecord(h2);
        for (const m3 of v2.legal) {
          const h3 = C.restoreMatch(rec2);
          C.playMove(h3, m3);
          const v3 = view(h3);
          if (v3.outcome && v3.outcome.winner === 0) {
            const toUci = (m) => {
              const f = cFrom(m), t = cTo(m);
              const s = (i) => 'abcdefgh'[i & 7] + (8 - (i >> 3));
              return s(f) + s(t) + ({ 5: 'q', 4: 'r', 3: 'b', 2: 'n' }[cPro(m)] || '');
            };
            C.dropMatch(h3); C.dropMatch(h2); C.dropMatch(h1); C.dropMatch(h);
            return buildStep(pre, [toUci(m1), toUci(m2), toUci(m3)]);
          }
          C.dropMatch(h3);
        }
        C.dropMatch(h2);
      }
      C.dropMatch(h1);
    }
    C.dropMatch(h);
  }
  throw new Error('no 3-ply checkmate found for chess');
}

const s7 = findMateStep7();
const out = { id: 'chess', seed: '1', steps: { 1: s1, 2: s2, 3: s3, 4: s4, 5: s5, 6: s6, 7: s7 } };
fs.writeFileSync(path.join(__dirname, 'chess-steps.json'), JSON.stringify(out, null, 2));
console.log('chess-steps.json OK:', Object.fromEntries(Object.entries(out.steps).map(([k, v]) => [k, { start: v.startMoves, live: v.live.map((x) => `${x.seat}:${x.from}>${x.to}${x.pro?'='+x.pro:''}`), check: v.endCheck, winner: v.outcome?.winner ?? null }])));
