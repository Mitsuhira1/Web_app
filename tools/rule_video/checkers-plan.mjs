// チェッカー(3D 盤面)のルール動画 6 本の局面を作る。出力: tools/rule_video/checkers-steps.json
// 8×8 (r0..r7, c0..c7, i=r*8+c)。黒(0)=あなた(下→上)、白(1)=CPU(上→下)。
// 手の符号: view.board.paths の添字 (0, 1, 2...)
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import * as C from '../../web/pc-firebase/core/asobi-pc-core.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const newG = () => C.newMatchNamed('checkers', '', '1', '0', 1, 'あなた');
const view = (h) => JSON.parse(C.viewJson(h, 0));

function findPathIdx(h, pathArr) {
  const v = view(h);
  const idx = v.board.paths.findIndex((p) => p.length === pathArr.length && p.every((x, i) => x === pathArr[i]));
  if (idx < 0) throw new Error(`illegal checkers path ${JSON.stringify(pathArr)}; available=${JSON.stringify(v.board.paths)}`);
  return idx;
}
function playPath(h, pathArr) {
  const seat = view(h).toMove;
  const idx = findPathIdx(h, pathArr);
  C.playMove(h, idx);
  return { seat, m: idx, path: pathArr };
}
function buildStep(prefixPaths, livePaths) {
  const h = newG();
  for (const p of prefixPaths) playPath(h, p);
  const startView = view(h);
  const rec = C.matchRecord(h);
  const liveMoves = [];
  for (const p of livePaths) liveMoves.push(playPath(h, p));
  const endView = view(h);
  C.dropMatch(h);
  return { rec, startMoves: startView.moves, live: liveMoves, outcome: endView.outcome || null };
}

// 初期盤面(暗いマス = (r+c)%2 === 1):
// 白(CPU): r0=[1,3,5,7], r1=[8,10,12,14], r2=[17,19,21,23]
// 黒(あなた): r5=[40,42,44,46], r6=[49,51,53,55], r7=[56,58,60,62]

// Step 1: 何をするゲーム？
const s1 = buildStep([], []);

// Step 2: 斜めに進む (黒 42->35 → 白 21->28)
const s2 = buildStep([], [[42, 35], [21, 28]]);

// Step 3: ジャンプで取る (42->35, 21->28 のあと、黒 35->21 で白 28 をジャンプして取る!)
const s3 = buildStep([[42, 35], [21, 28]], [[35, 21]]);

// Step 4: 連続ジャンプ (1手で2つ連続ジャンプする局面を作る!)
// 1. B 42->35, 2. W 19->26, 3. B 44->37, 4. W 10->19 (now 10 is empty!)
// 5. B 40->33 -> W 26x40? No, let's build a clean 2-jump [35, 21, 3] or [33, 19, 5] or [42, 28, 10]!
// Look: White at 12 (r1c4) and 28 (r3c4)? Wait: diagonal from 35(r4c3) -> jump over 28(r3c4) -> land 21(r2c5) -> jump over 12(r1c4) -> land 3(r0c3)!
// Check coords: 35=(4,3), 28=(3,4), 21=(2,5), 12=(1,4), 3=(0,3)!
// We need 21 EMPTY, 3 EMPTY, 28=White, 12=White, 35=Black!
// Moves to get there cleanly:
// 1. B 42->35 (35=B)
// 2. W 21->28 (21=empty, 28=W) -> WAIT: now B MUST jump 35x21! So move 3 first BEFORE 21->28!
// 1. B 46->39
// 2. W 19->26
// 3. B 40->33 -> no, W 26x40? Wait 40 is empty so 26->33 is blocked by 33!
// Let's keep it super clean:
// 1. B 46->39
// 2. W 17->24
// 3. B 55->46
// 4. W 10->17
// 5. B 44->37
// 6. W 3->10 (now 3 is EMPTY!)
// 7. B 42->35 (35=B)
// 8. W 21->28 (21=empty, 28=W, 12=W, 3=empty!) -> NOW Black has double jump [35, 21, 3]!! Wait: 35->21->3 ALSO crowns King at 3!
// Even better for Step 4 (pure 2-jump without crowning yet, so Step 5 shows crowning separately!):
// Double jump ending on r1 (e.g. 42->28->14 or 44->26->12):
// Check 44=(5,4) -> over 35=(4,3) -> 26=(3,2) -> over 19=(2,3) -> 12=(1,4)!
// Wait: 44=(5,4), 35=(4,3), 26=(3,2), 19=(2,3), 12=(1,4). We need 12 EMPTY, 26 EMPTY, 35=W, 19=W, 44=B!
// 1. B 46->39
// 2. W 21->28
// 3. B 55->46
// 4. W 12->21 (12=EMPTY!)
// 5. B 40->33
// 6. W 28->35 (35=W, 26=EMPTY, 19=W, 12=EMPTY, 44=B!)
// Check if any other mandatory jump exists for B: 42->28? 28 is empty! 44->26->12! (Wait 42 can ALSO jump 42x28? No, 35 is W and 28 is empty, so 42->28 is a 1-jump and 44->26->12 is a 2-jump! Both are legal!)
const s4Pre = [[46, 39], [21, 28], [55, 46], [12, 21], [40, 33], [28, 35]];
const s4 = buildStep(s4Pre, [[44, 26, 12]]);

// Step 5: キングになる・キングの動き
// Right after s4 (Black piece is on 12=r1c4!), let White move 3->10? Wait 3 is at (0,3), 5 is at (0,5) — 12 can move to 3 or 5 if one is empty!
// Let's open 3 first BEFORE s4, OR even simpler: from s4 end (B on 12, 5 is occupied by W, 3 is occupied by W), wait: 12->3? No, 5->12 would capture! So move 5->12? No, 12 has B!
// Just clear 3 during s4Pre: instead of 10 staying, move 17->24, 10->17, 3->10? Wait let's build a clean dedicated Step 5:
// 1. B 46->39, 2. W 17->24, 3. B 55->46, 4. W 10->17, 5. B 44->37, 6. W 3->10 (3 is EMPTY!),
// 7. B 42->35, 8. W 21->28 -> B jumps [35, 21] (Wait: 12 is still W so B MUST continue to 3! [35, 21, 3] crowns at 3?!)
// Even cleaner: single step onto row 0 to crown King, then CPU replies, then King moves BACKWARD (or captures backward)!
// Let's make B land on 10 (r1c2) with 3 (r0c3) empty, then live 1: B 10->3 (crowns King!), live 2: W moves, live 3: B King moves BACKWARD 3->10 (or captures backward)!
const s5Pre = [
  [46, 39], [21, 28],
  [55, 46], [12, 21],
  [40, 33], [28, 35],
  [44, 26, 12], // B double-jumps to 12! (W=19,35 gone)
  [5, 14], // Wait 14 is occupied by W! Move 23->30, 14->23, 5->14?
];
// Let's script a clean 1-step crown + backward move:
function buildStep5and6() {
  // For Step 5: let's have B reach 12 with 5 empty!
  // Clear 5: W 23->30, W 14->23, W 5->14, W 21->28, W 12->21, W 28->35 -> B [44, 26, 12]!
  // Let's verify every move!
  const p5 = [
    [40, 33], [23, 30],
    [49, 40], [14, 23],
    [56, 49], [5, 14],  // 5 is now EMPTY!
    [46, 37], [21, 28], // wait 37 & 28 are adjacent (r4c5 & r3c4)! So B MUST jump 37x21! Avoid 46->37!
  ];
  const p5b = [
    [40, 33], [23, 30],
    [49, 40], [14, 23],
    [56, 49], [5, 14],  // 5 is EMPTY!
    [46, 39], [21, 28],
    [55, 46], [12, 21], // 12 is EMPTY!
    [33, 24], [28, 35], // wait 24 is (3,0), 17 is (2,1) -> W doesn't have to jump 24 because 31/33? Wait 17=(2,1), 24=(3,0) is edge so can't jump!
    [44, 26, 12],       // B double jumps to 12! Now 12=B, 5=EMPTY!
    [17, 24],           // Wait 24 is B! Let W move 30->37! (37=(4,5), 46=(5,6), 44 is empty!)
  ];
  const s5Base = [
    [40, 33], [23, 30],
    [33, 24], [14, 23],
    [49, 40], [5, 14],
    [40, 33], [21, 28],
    [56, 49], [12, 21],
    [49, 40], [28, 35],
    [44, 26, 12],
  ];
  const h5 = newG();
  for (const p of s5Base) playPath(h5, p);
  const rec5 = C.matchRecord(h5);
  let wMove1 = null, wMove2 = null, kingBack = null;
  for (const wp1 of view(h5).board.paths) {
    if (wp1.length !== 2 || wp1[1] === 5) continue;
    const t1 = C.restoreMatch(rec5);
    playPath(t1, wp1);
    const bp1 = view(t1).board.paths;
    if (!bp1.some((p) => p.length === 2 && p[0] === 12 && p[1] === 5)) { C.dropMatch(t1); continue; }
    playPath(t1, [12, 5]);
    const recAfterCrown = C.matchRecord(t1);
    for (const wp2 of view(t1).board.paths) {
      if (wp2.length !== 2) continue;
      const t2 = C.restoreMatch(recAfterCrown);
      playPath(t2, wp2);
      const kb = view(t2).board.paths.find((p) => p[0] === 5 && p[1] > 5);
      C.dropMatch(t2);
      if (kb) { wMove1 = wp1; wMove2 = wp2; kingBack = kb; break; }
    }
    C.dropMatch(t1);
    if (kingBack) break;
  }
  C.dropMatch(h5);
  if (!kingBack) throw new Error('no clean crown + backward king sequence found');

  const s5 = buildStep(
    [...s5Base, wMove1],
    [[12, 5], wMove2, kingBack]
  );

  // For Step 6 (おしまいと勝ち負け): play a deterministic CPU-vs-CPU game (giving seat 0 stronger think / seat 1 weak) until seat 0 wins in 1 move!
  let s6 = null;
  for (let seed = 1; seed <= 40 && !s6; seed++) {
    const h = C.newMatchNamed('checkers', '', String(seed), '0', 1, 'あなた');
    const hist = [];
    for (let ply = 0; ply < 180; ply++) {
      const v = view(h);
      if (v.outcome) break;
      const m = v.toMove === 0 ? C.cpuChoose(h, 40) : v.legal[(seed * 7 + ply * 3) % v.legal.length];
      const p = v.board.paths[m];
      const recBefore = C.matchRecord(h);
      const startMoves = v.moves;
      C.playMove(h, m);
      const vAfter = view(h);
      if (vAfter.outcome && vAfter.outcome.winner === 0 && v.toMove === 0) {
        // Check that it's a capture win (jump) and looks great!
        const isJump = Math.abs(p[1] - p[0]) > 9;
        if (isJump) {
          s6 = { rec: recBefore, startMoves, live: [{ seat: 0, m, path: p }], outcome: vAfter.outcome };
          break;
        }
      }
      hist.push(p);
    }
    C.dropMatch(h);
  }
  if (!s6) throw new Error('no winning capture found for checkers step6');
  return { s5, s6 };
}

const { s5, s6 } = buildStep5and6();
const out = { id: 'checkers', seed: '1', steps: { 1: s1, 2: s2, 3: s3, 4: s4, 5: s5, 6: s6 } };
fs.writeFileSync(path.join(__dirname, 'checkers-steps.json'), JSON.stringify(out, null, 2));
console.log('checkers-steps.json OK:', Object.fromEntries(Object.entries(out.steps).map(([k, v]) => [k, { start: v.startMoves, live: v.live.map((x) => `${x.seat}:${x.path.join('>')}`), winner: v.outcome?.winner ?? null }])));
