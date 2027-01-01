// チャイニーズチェッカーのルール動画(5 本)の局面を探す(node tools/rule_video/chinese-plan.mjs → chinese-steps.json)。
// 2 人・標準。手: from * 128 + to
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const dir = path.dirname(fileURLToPath(import.meta.url));
const C = await import(path.join(dir, '../../web/pc-firebase/core/asobi-pc-core.mjs'));
const mk = (s) => C.newMatchNamed('chinese', '', String(s), '0', 1, 'あなた');
const V = (h) => JSON.parse(C.viewJson(h, 0));

// 2 つの穴のグリッド距離 (隣接なら 1、ジャンプなら >= 2)
const dist = (pts, a, b) => {
  const [q1, r1] = pts[a], [q2, r2] = pts[b];
  const dq = q2 - q1, dr = r2 - r1;
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
};

// ジャンプ経路の長さを BFS で測る(1 回の跳躍 = 2 マス。何段跳びか)
function jumpPath(b, from, to) {
  const pts = b.pts, idx = new Map(pts.map((p, i) => [p[0] + ',' + p[1], i]));
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, -1], [-1, 1]];
  const q = [[from, [from]]], seen = new Set([from]);
  while (q.length) {
    const [cur, path] = q.shift();
    if (cur === to) return path;
    const [cq, cr] = pts[cur];
    for (const [dq, dr] of dirs) {
      const mid = idx.get(`${cq + dq},${cr + dr}`);
      const nxt = idx.get(`${cq + dq * 2},${cr + dr * 2}`);
      if (mid == null || nxt == null) continue;
      if (b.board[mid] && !b.board[nxt] && !seen.has(nxt)) {
        seen.add(nxt);
        q.push([nxt, [...path, nxt]]);
      }
    }
  }
  return null;
}

const out = {};
// Step 1 (何をするゲーム?): 初期盤面
{
  const h = mk(1);
  out[1] = { seed: '1', rec: C.matchRecord(h), show: [], note: { desc: 'init' } };
  // Step 2 (となりへ1つ進む): 初期盤面から手前の前衛を1つ前へ → 相手も1手
  const v0 = V(h);
  const pts = v0.board.pts;
  const stepMoves = v0.legal.filter((m) => dist(pts, Math.floor(m / 128), m % 128) === 1);
  // 中央寄り(q + r/2 が 0 付近)で前へ進む手を選ぶ
  stepMoves.sort((a, b2) => {
    const [qA, rA] = pts[a % 128], [qB, rB] = pts[b2 % 128];
    return Math.abs(qA + rA / 2) - Math.abs(qB + rB / 2);
  });
  const m2 = stepMoves[0];
  C.playMove(h, m2);
  const m2cpu = C.cpuChoose(h, 1, 1);
  out[2] = { seed: '1', rec: out[1].rec, show: [[0, m2], [1, m2cpu]], note: { from: Math.floor(m2 / 128), to: m2 % 128, cpu: [Math.floor(m2cpu / 128), m2cpu % 128] } };
  // Step 3 (跳び越えて進む): 初期盤面から 2 列目の玉が 1 列目の玉を跳び越えて出る！
  const h3 = mk(1);
  const v3 = V(h3);
  const jump1 = v3.legal.filter((m) => dist(pts, Math.floor(m / 128), m % 128) === 2);
  jump1.sort((a, b2) => {
    const [qA, rA] = pts[a % 128], [qB, rB] = pts[b2 % 128];
    return Math.abs(qA + rA / 2) - Math.abs(qB + rB / 2);
  });
  const m3 = jump1[0];
  out[3] = { seed: '1', rec: C.matchRecord(h3), show: [[0, m3]], note: { from: Math.floor(m3 / 128), to: m3 % 128, path: jumpPath(v3.board, Math.floor(m3 / 128), m3 % 128) } };
  C.dropMatch(h);
  C.dropMatch(h3);
}

// Step 4 (続けて何段も跳ぶ: 3〜4段跳び、できれば相手の玉も跳ぶ) & Step 5 (向かいの陣地へ入れて勝ち)
for (let s = 1; s <= 40 && !(out[4] && out[5]); s++) {
  const h = mk(s);
  let v = V(h);
  let guard = 0;
  while (v.toMove >= 0 && guard++ < 220) {
    const b = v.board, pts = b.pts;
    if (v.toMove === 0) {
      const rec = C.matchRecord(h);
      // Step 4: 3〜4段跳びで大きく前進し、途中で相手の玉(値2)も跳び越す手を探す
      if (!out[4] && v.moves >= 12 && v.moves <= 50) {
        let best = null;
        for (const m of v.legal) {
          const f = Math.floor(m / 128), t = m % 128;
          if (dist(pts, f, t) < 4) continue;
          const p = jumpPath(b, f, t);
          if (!p || p.length < 4 || p.length > 5) continue; // 3〜4段跳び
          if (pts[t][1] >= pts[f][1] - 3) continue; // しっかり相手陣地方向(rが小さく)へ進む
          // 途中で相手の玉(2)を跳び越しているかチェック
          const idx = new Map(pts.map((pt, i) => [pt[0] + ',' + pt[1], i]));
          let jumpedOpp = false;
          for (let k = 0; k < p.length - 1; k++) {
            const [q1, r1] = pts[p[k]], [q2, r2] = pts[p[k + 1]];
            const mid = idx.get(`${(q1 + q2) / 2},${(r1 + r2) / 2}`);
            if (mid != null && b.board[mid] === 2) jumpedOpp = true;
          }
          if (jumpedOpp) { best = { m, f, t, p }; break; }
        }
        if (best) {
          out[4] = { seed: String(s), rec, show: [[0, best.m]], note: { moves: v.moves, from: best.f, to: best.t, hops: best.p.length - 1, path: best.p } };
        }
      }
      // Step 5: あと1手で、向かいの陣地(r < -4)の10個すべてに自分の玉が入って勝つ局面
      if (!out[5]) {
        const oppCamp = pts.map((pt, i) => (pt[1] < -4 ? i : -1)).filter((i) => i >= 0);
        for (const m of v.legal) {
          const h2 = C.restoreMatch(rec);
          C.playMove(h2, m);
          const v2 = V(h2);
          C.dropMatch(h2);
          if (v2.outcome && v2.outcome.winner === 0 && oppCamp.every((i) => v2.board.board[i] === 1)) {
            out[5] = { seed: String(s), rec, show: [[0, m]], note: { moves: v.moves, from: Math.floor(m / 128), to: m % 128 } };
            break;
          }
        }
      }
    }
    const lv = v.toMove === 0 ? 2 : 0; // 先手を強くして勝ち局面を作りやすくする
    const m = C.cpuChoose(h, v.toMove, lv);
    C.playMove(h, m);
    v = V(h);
  }
  C.dropMatch(h);
}

for (let k = 1; k <= 5; k++) {
  if (!out[k]) console.log('MISSING step', k);
  else console.log('step', k, 'seed=' + out[k].seed, JSON.stringify(out[k].show), JSON.stringify(out[k].note));
}
if (Object.keys(out).length === 5) {
  fs.writeFileSync(path.join(dir, 'chinese-steps.json'), JSON.stringify(out));
  console.log('Saved chinese-steps.json');
}
