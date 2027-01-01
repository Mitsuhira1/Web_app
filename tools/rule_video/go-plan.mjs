// 碁(9路盤・3D)のルール動画(5 本)の局面を作る(node tools/rule_video/go-plan.mjs → go-steps.json)。
// 9×9 (0..80)、パス = 81。黒(先手=0)=あなた、白(後手=1)=CPU。
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const dir = path.dirname(fileURLToPath(import.meta.url));
const C = await import(path.join(dir, '../../web/pc-firebase/core/asobi-pc-core.mjs'));
const mk = (s) => C.newMatchNamed('go', '', String(s), '0', 1, 'あなた');
const V = (h) => JSON.parse(C.viewJson(h, 0));
const pt = (r, c) => r * 9 + c;

const playSeq = (moves, seed = 1) => {
  const h = mk(seed);
  for (const m of moves) {
    const v = V(h);
    if (!v.legal.includes(m)) throw new Error(`不正な手 m=${m} (moves=${v.moves})`);
    C.playMove(h, m);
  }
  return h;
};

const out = {};

// Step 1: 初期盤面(9路盤)
{
  const h = mk(1);
  out[1] = { seed: '1', rec: C.matchRecord(h), show: [], note: { desc: 'init' } };
  C.dropMatch(h);
}

// Step 2: 石を置く(黒が右上星 (2,6)=24 に打ち、白が左下星 (6,2)=56 に応じる)
{
  const h = mk(1);
  const bMove = pt(2, 6), wMove = pt(6, 2);
  out[2] = {
    seed: '1',
    rec: C.matchRecord(h),
    show: [[0, bMove], [1, wMove]],
    note: { bMove, wMove },
  };
  C.dropMatch(h);
}

// Step 3: 呼吸点と石を取る(中央 (4,4) の白1子を黒が上下左から囲み、最後の下/右の呼吸点 (4,5) に打って取る)
{
  // 黒・白交互に自然な手順で (4,4) の白1子をアタリにし、ほかの白石は離れた隅に置く
  const seq = [
    pt(3, 4), // B: 上
    pt(4, 4), // W: 中央(取られる白石)
    pt(4, 3), // B: 左
    pt(2, 2), // W: 左上星(関係ない所)
    pt(5, 4), // B: 下
    pt(6, 6), // W: 右下星(関係ない所)
  ];
  const h = playSeq(seq);
  const v = V(h);
  const capMove = pt(4, 5); // B: 右の呼吸点をふさいで取る!
  if (!v.legal.includes(capMove)) throw new Error('Step3 capMove illegal');
  const rec = C.matchRecord(h);
  C.playMove(h, capMove);
  const v2 = V(h);
  if (v2.board.captures[0] !== 1) throw new Error('Step3 did not capture 1 stone');
  out[3] = {
    seed: '1',
    rec,
    show: [[0, capMove]],
    note: { target: pt(4, 4), capMove, libs: [pt(4, 5)] },
  };
  C.dropMatch(h);
}

// Step 4: かたまりで取る(白2子 (4,4)-(4,5) の残り1呼吸点 (4,6) をふさいで2子まとめて取る)
//         ＋ 打てない所(左上 (1,1) を白4子 (0,1),(1,0),(2,1),(1,2) で囲み、黒にとって呼吸点0の着手禁止点を用意)
{
  const seq = [
    // 白2子 (4,4),(4,5) を黒で囲みつつ、白は左上に1目の囲い (1,1) を作る
    pt(3, 4), // B
    pt(4, 4), // W (target 1)
    pt(3, 5), // B
    pt(4, 5), // W (target 2)
    pt(4, 3), // B
    pt(0, 1), // W (eye top)
    pt(5, 4), // B
    pt(1, 0), // W (eye left)
    pt(5, 5), // B
    pt(2, 1), // W (eye bottom)
    pt(7, 2), // B (別の場所)
    pt(1, 2), // W (eye right → これで (1,1) は黒から着手禁止点!)
  ];
  const h = playSeq(seq);
  const v = V(h);
  const forbidden = pt(1, 1);
  const capMove = pt(4, 6);
  if (v.legal.includes(forbidden)) throw new Error('Step4 forbidden was legal!');
  if (!v.legal.includes(capMove)) throw new Error('Step4 capMove illegal');
  const rec = C.matchRecord(h);
  C.playMove(h, capMove);
  const v2 = V(h);
  if (v2.board.captures[0] !== 2) throw new Error('Step4 did not capture 2 stones: ' + v2.board.captures[0]);
  out[4] = {
    seed: '1',
    rec,
    show: [[0, capMove]],
    note: { group: [pt(4, 4), pt(4, 5)], capMove, forbidden, eyeWall: [pt(0, 1), pt(1, 0), pt(2, 1), pt(1, 2)] },
  };
  C.dropMatch(h);
}

// Step 5: 両方パスで終局・数え方(黒の陣地・白の陣地がひと目で分かり、アゲハマ1もあり、黒が勝つ自然な9路盤の終局局面)
{
  // 交互に置く(黒: (r,4)と右下寄り(r>=5は列5)で自然なカーブ、白: 隣に壁 + 左上に1子打ち込んで取られる)
  const B = [
    pt(2, 4), pt(3, 4), pt(4, 4), pt(5, 4), pt(5, 5), pt(6, 5), pt(7, 5), pt(8, 5), pt(1, 4), pt(0, 4),
    // 白の打ち込み (3,2) を囲んで取る4手
    pt(2, 2), pt(3, 1), pt(4, 2), pt(3, 3),
    // 境界のダメ詰め
    pt(4, 5),
  ];
  const W = [
    pt(2, 5), pt(3, 5), pt(4, 6), pt(5, 6), pt(6, 6), pt(7, 6), pt(8, 6), pt(1, 5), pt(0, 5),
    // 白の打ち込み(黒に取られる1子)
    pt(3, 2),
    // 右側の補強・白陣内の整え(白が損しすぎないよう境界外側に置く)
    pt(3, 6), pt(2, 6), pt(1, 6), pt(5, 7),
    // 境界のダメ詰め(最後の手番を黒にする)
    pt(0, 6),
  ];
  // 長さをそろえて交互に打つ(BとWが同数なら次は黒番!)
  const h = mk(1);
  for (let i = 0; i < B.length; i++) {
    for (const m of [B[i], W[i]]) {
      const v = V(h);
      if (!v.legal.includes(m)) throw new Error(`Step5 不正な手 m=${m} (r=${Math.floor(m/9)},c=${m%9}) at i=${i}`);
      C.playMove(h, m);
    }
  }
  const vBefore = V(h);
  if (vBefore.toMove !== 0) throw new Error('Step5 not Black turn');
  const recBefore = C.matchRecord(h);
  C.playMove(h, 81); // B pass
  C.playMove(h, 81); // W pass
  const vEnd = V(h);
  const owner = vEnd.board.owner || [];
  const bTerr = owner.filter((o) => o === 1).length;
  const wTerr = owner.filter((o) => o === 2).length;
  const neutral = owner.filter((o, i) => o === 0 && vEnd.board.board[i] === 0).length;
  const deadCount = (vEnd.board.dead || []).filter(Boolean).length;
  if (!vEnd.outcome || vEnd.outcome.winner !== 0) {
    throw new Error(`Step5 Black did not win: ${JSON.stringify(vEnd.outcome)} bT=${bTerr} wT=${wTerr} neu=${neutral} caps=${vEnd.board.captures}`);
  }
  out[5] = {
    seed: '1',
    rec: recBefore,
    show: [[0, 81], [1, 81]],
    note: {
      moves: vBefore.moves,
      outcome: vEnd.outcome,
      bTerr,
      wTerr,
      neutral,
      captures: vEnd.board.captures,
      deadCount,
    },
  };
  C.dropMatch(h);
}

for (let i = 1; i <= 5; i++) {
  if (!out[i]) throw new Error('step ' + i + ' が見つかりません');
}
fs.writeFileSync(path.join(dir, 'go-steps.json'), JSON.stringify(out, null, 2));
for (let i = 1; i <= 5; i++) console.log(`step${i}: seed=${out[i].seed}`, JSON.stringify(out[i].note));
