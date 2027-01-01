// 5五将棋(3D 盤面)のルール動画 6 本の局面を作る。出力: tools/rule_video/gogo-steps.json
// 5×5 (r0..r4, c0..c4, i = r*5+c)。先手(0)=あなた(下)、後手(1)=CPU(上)。
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import * as C from '../../web/pc-firebase/core/asobi-pc-core.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const mFrom = (m) => (m >> 1) >> 7;
const mTo = (m) => (m >> 1) & 127;
const mPro = (m) => m & 1;

function newG() { return C.newMatchNamed('gogo', '', '1', '0', 1, 'あなた'); }
function view(h) { return JSON.parse(C.viewJson(h, 0)); }
function findMove(h, from, to, pro = null) {
  const v = view(h);
  const ms = v.legal.filter((m) => mFrom(m) === from && mTo(m) === to && (pro == null || mPro(m) === pro));
  if (!ms.length) throw new Error(`illegal gogo move ${from}->${to} pro=${pro}; legal=${v.legal.map((m) => `${mFrom(m)}>${mTo(m)}${mPro(m)?'+':''}`).join(',')}`);
  return ms[0];
}
function playSpec(h, spec) {
  const [from, to, pro] = spec;
  const m = findMove(h, from, to, pro ?? null);
  C.playMove(h, m);
  return { m, from: mFrom(m), to: mTo(m), pro: mPro(m) };
}
function buildStep(prefix, live) {
  const h = newG();
  for (const s of prefix) playSpec(h, s);
  const startView = view(h);
  const rec = C.matchRecord(h);
  const liveMoves = [];
  for (const s of live) {
    const seat = view(h).toMove;
    const mv = playSpec(h, s);
    liveMoves.push({ seat, ...mv });
  }
  const endView = view(h);
  C.dropMatch(h);
  return { rec, startMoves: startView.moves, live: liveMoves, endCheck: !!endView.board.check, endOutcome: endView.outcome || null };
}

// 初期盤面:
// r0: 0=-玉, 1=-金, 2=-銀, 3=-角, 4=-飛
// r1: 5=-歩
// r3: 19=歩
// r4: 20=飛, 21=角, 22=銀, 23=金, 24=玉

// Step 1: 初期局面
const s1 = buildStep([], []);

// Step 2: 歩(19->14) → CPU 歩(5->10) → 角(21->13)
const s2 = buildStep([], [[19, 14], [5, 10], [21, 13]]);

// Step 3: 駒を取る。prefix: 19->14, 3->9(相手角)。live: 角(21->9)で相手の角を取る(王手にならない)
const s3 = buildStep([[19, 14], [3, 9]], [[21, 9]]);

// Step 4: 持ち駒を打つ(二歩も見える: col4に自歩14がある)。
// prefix: 19->14, 5->10, 20->10(歩取り・王手!), CPU 金(1->5で合駒)
// live: 持ち駒の歩(from=25+1=26)を12へ打つ → CPU 銀(2->7)
const s4 = buildStep([[19, 14], [5, 10], [20, 10], [1, 5]], [[26, 12], [2, 7]]);

// Step 5: 成る(敵陣は奥の1段 r0 のみ)。
// prefix: 19->14, 1->6(金), 21->9(角), 3->7(相手角退避)
// live: 角(9->3, pro=1)で奥の1段に入って成る(馬。王手にならない)!
const s5 = buildStep(
  [[19, 14], [1, 6], [21, 9], [3, 7]],
  [[9, 3, 1]]
);

// Step 6: 王手と詰み(3手で 王手 → 玉逃げ → 頭金/龍で詰み)
// Let's search a super clean, natural 3-ply check -> escape -> mate sequence!
function findMateStep6() {
  // Prefix setup:
  // 19->14, 5->10, 20->10(飛で歩取り), 1->6(金), 14->9(歩進み), 2->7(銀), 21->17(角), 6->11(金) -> wait let's construct clean check + escape + mate!
  // Let's try:
  // Initial: r0=[0:-玉, 1:-金, 2:-銀, 3:-角, 4:-飛], r1=[5:-歩], r3=[19:歩], r4=[20:飛, 21:角, 22:銀, 23:金, 24:玉]
  // 1. 19->14 (歩)
  // 2. 5->10 (歩)
  // 3. 20->10 (飛x歩, 持:歩)
  // 4. 3->7 (角)
  // 5. 21->17 (角)
  // 6. 7->11 (角)
  // 7. 10->11 (飛x角, 持:歩,角)
  // 8. 2->6 (銀)
  // 9. 11->6 (飛x銀? 成らず/成る -> 持:歩,角,銀) -> wait 1(-金) protects 6!
  // Even simpler: use 飛+角/金 to mate at r0!
  // 1. 21->9 (角x? No, 21->17->13->9! Wait 21->9 is 1 move!)
  // Wait: 21 is r4c1, 17 is r3c2, 13 is r2c3, 9 is r1c4. All empty! So 21->9 is LEGAL on move 1!
  // 1. 21->9 (角, threatens 4(-飛)!)
  // 2. 4->3? 3 has -角. 2. 5->10 (-歩)
  // 3. 9->4 (角x飛, 成 -> 馬 at 4, 持:飛!)
  // 4. 3->7 (-角)
  // 5. 20->10 (飛x歩, 持:飛,歩)
  // 6. 2->6 (-銀) -> wait 1(-金) is on 1, 0(-玉) on 0.
  // Now at 6 (-銀): 馬 at 4 doesn't hit 0, 飛 at 10 hits 5!
  // Live 1: 飛(10->5) -> CHECK! (10->5 is protected by... wait 0(-玉) can take 5 unless protected! What protects 5? Drop 飛(from=32) at 5? No, 飛 at 10 protects 5 if we drop something at 5! Drop 歩 at 5? Wait 0(-玉) can't take 5 if 飛 at 10 protects it!)
  // OH!! Look at that:
  // If we have 飛 at 10 (r2c0) AND 飛 in hand (from=32):
  // Wait: 5(r1c0) is right in front of 0(-玉, r0c0), and 10(r2c0) protects 5!
  // Wait if 1(-金) is on 1(r0c1), 金 ALSO covers 5(r1c0)! So first let's capture 1(-金) or lure 1(-金) away!
  // Let's do:
  // 1. 21->9 (角)
  // 2. 1->6 (-金)
  // 3. 9->4,pro=1 (角x飛→馬 at 4, 持:飛)
  // 4. 6->11 (-金)  [now 1 is empty, 5 has -歩]
  // 5. 20->5 (飛x歩? No, 5 is on r1c0, 20->5 is legal on move 5! Protected? No, wait 5 is empty if 5->10, or 20->5 captures -歩 AND gives CHECK!)
  // Let's test in code:
  const pre = [
    [21, 9],      // 角 r4c1 -> r1c4
    [1, 6],       // -金 r0c1 -> r1c1
    [9, 4, 1],    // 角x飛 成 -> 馬 at r0c4 (持:飛)
    [6, 11],      // -金 r1c1 -> r2c1
    [4, 3, 0],    // 馬x角 at r0c3 (持:飛,角) -> check? No, 2(-銀) blocks r0!
    [2, 7],       // -銀 r0c2 -> r1c2 (opens r0!)
  ];
  // Now r0 is [0:-玉, 1:空, 2:空, 3:+馬, 4:空], r1 is [5:-歩, 6:空, 7:-銀, 8:空, 9:空], r2 is [10:空, 11:-金...]
  // Wait: after [2,7], 馬 at 3 ALREADY checks 0? No, 馬 moves diagonal + 1 orthogonal (not full rook)! So 3 does NOT check 0!
  // Live 1: 3 -> 2 (馬 r0c3 -> r0c2? Still doesn't check 0; drop 角 at 6? 6 is diagonal to 0 -> CHECK! Protected by 3(+馬)? No, 3 is r0c3, 6 is r1c1, not diagonal.)
  // What about live 1: Drop 飛(from=25+7=32) at 2(r0c2) -> CHECK along r0! Protected by 馬(3)!
  // Can Black take 2? 7(-銀) is at r1c2 -> -銀 moves DOWN (towards r4), NOT up to r0! 11(-金) is at r2c1, can't reach 2!
  // Wait: can Black block at 1(r0c1) or escape to 6(r1c1)?
  // Black escapes 0 -> 6 (r0c0 -> r1c1)! (Protected by 11(-金)!)
  // Wait: then Live 3: 馬(3 -> 2? No, 2 has 飛). Drop 角(31) at 1(r0c1) -> wait 6 escapes to 10?
  // Let's test `20->5` (飛x歩, CHECK!) -> Black 玉 `0->1` (escapes!) -> `Drop 飛 at 2` or `馬 3->2` (CHECKMATE!!)!
  // CHECK THIS OUT:
  // Prefix:
  // 1. 21->9 (角)
  // 2. 1->6 (-金)
  // 3. 9->4,1 (角x飛→馬 at 4, 持:飛)
  // 4. 6->11 (-金)
  // 5. 4->3 (馬x角 at 3, 持:飛,角)
  // 6. 2->7 (-銀)
  // Live 1: 20->5 (飛x歩 at r1c0 -> CHECK! 0(-玉) cannot take 5? Wait 0(-玉) CAN take 5 unless 5 is protected! What if 20->10 first? No, 5 is unprotected.)
  // What if instead of [4,3], 馬 moves to 3, AND we drop 飛(32) at 2 (r0c2, protected by 馬 at 3!) -> CHECK!
  // Black escapes 0->6 (r1c1). Wait: is 6 safe? 5(-歩), 7(-銀), 11(-金) are around 6, 1 is empty, 0 is empty, 10 is empty, 12 is empty.
  // Better! Prefix puts our 飛 at 15 (r3c0) or 10 (r2c0) so 10 is covered!
  // Let's just run a quick search over clean prefixes to find a guaranteed 3-ply Check -> Escape -> Checkmate!
  const h = newG();
  const base = [[21, 9], [1, 6], [9, 3, 1], [6, 11], [3, 4, 0], [2, 7], [20, 15], [11, 16]];
  for (const s of base) playSpec(h, s);
  // Now r0=[0:-玉, 1:0, 2:0, 3:+馬, 4:0], r1=[5:-歩, 6:0, 7:-銀, 8:0, 9:0], r2=[10:0, 11:0, 12:0, 13:0, 14:0], r3=[15:+飛, 16:-金, 17:0, 18:0, 19:+歩]
  // Hand: 飛(32), 角(31).
  // Try every checking move for White(0) -> every reply for Black(1) -> every mating move for White(0)!
  const recBase = C.matchRecord(h);
  const v0 = view(h);
  for (const m1 of v0.legal) {
    const h1 = C.restoreMatch(recBase);
    C.playMove(h1, m1);
    const v1 = view(h1);
    if (!v1.board.check || v1.outcome) { C.dropMatch(h1); continue; }
    // Prefer king escape (from 0)
    const rec1 = C.matchRecord(h1);
    for (const m2 of v1.legal) {
      if (mFrom(m2) !== 0) continue; // king escapes!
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
          C.dropMatch(h3); C.dropMatch(h2); C.dropMatch(h1); C.dropMatch(h);
          return buildStep(base, [
            [mFrom(m1), mTo(m1), mPro(m1)],
            [mFrom(m2), mTo(m2), mPro(m2)],
            [mFrom(m3), mTo(m3), mPro(m3)],
          ]);
        }
        C.dropMatch(h3);
      }
      C.dropMatch(h2);
    }
    C.dropMatch(h1);
  }
  C.dropMatch(h);
  throw new Error('no 3-ply mate found for gogo');
}

const s6 = findMateStep6();
const out = { id: 'gogo', seed: '1', steps: { 1: s1, 2: s2, 3: s3, 4: s4, 5: s5, 6: s6 } };
fs.writeFileSync(path.join(__dirname, 'gogo-steps.json'), JSON.stringify(out, null, 2));
console.log('gogo-steps.json OK:', Object.fromEntries(Object.entries(out.steps).map(([k, v]) => [k, { start: v.startMoves, live: v.live.map((x) => `${x.seat}:${x.from}>${x.to}${x.pro?'+':''}`), check: v.endCheck, win: v.endOutcome?.winner ?? null }])));
