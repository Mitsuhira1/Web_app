// ルドーのルール動画の局面(node tools/rule_video/ludo-plan.mjs → ludo-steps.json)。4 人・標準。手: 0 = 振る、1〜4 = 駒を動かす、99 = 動かせず次の人へ
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const dir = path.dirname(fileURLToPath(import.meta.url)), C = await import(path.join(dir, '../../web/pc-firebase/core/asobi-pc-core.mjs')), out = {};
const V = (h) => JSON.parse(C.viewJson(h, 0)), STAR = [8, 21, 34, 47], ring = (s, p) => (p >= 0 && p <= 50 ? (s * 13 + p) % 52 : -1);
const want = (n, o) => { if (!out[n] || o.score > out[n].score) out[n] = o; };
const T0 = Date.now();
for (let s = 1; Date.now() - T0 < 40000; s++) {
  let r = s * 7919 % 2147483647; const rnd = (n) => (r = r * 48271 % 2147483647) % n;
  const h = C.newMatchNamed('ludo', '', String(s), '0', 2, 'あなた'), mv = [], st = []; let v = V(h), six = 0, who = -1;
  while (v.toMove >= 0 && mv.length < 900) {
    const t = v.toMove, L = v.board.die ? v.legal : [0], b = v.board;
    if (t !== who) { who = t; six = 0; } if (b.die === 6) six++; // 3 回続けて 6 が出ると、3 回目は動かせない
    let m = L.length ? L[rnd(L.length)] : 0;
    if (t !== 0) { const free = b.die ? [1, 2, 3, 4].filter((k) => { const p = b.pos[t][k - 1]; return p < 0 ? b.die === 6 : p + b.die <= 56; }).filter(() => six < 3) : [0]; m = free.length ? free[rnd(free.length)] : 99; }
    st.push(b); mv.push([t, m]); C.playMove(h, m); const w = V(h); if (w.moves !== mv.length) throw new Error(`手が通らない ${s} ${t} ${m} ${b.die}`); v = w;
  }
  st.push(v.board);
  const at = (i, n) => ({ seed: String(s), prefix: mv.slice(0, i), show: mv.slice(i, i + n) });
  for (let i = 0; i + 1 < mv.length; i++) {
    const [t, m] = mv[i], b = st[i]; if (t !== 0 || m !== 0 || b.die) continue;
    if (i && mv[i - 1][0] === 0) continue; // 自分の番の初め
    const d = st[i + 1].die, k = mv[i + 1][1], me = b.pos[0], from = me[k - 1], to = from + d, out0 = me.filter((p) => p >= 0 && p < 56).length, goal = me.filter((p) => p === 56).length;
    if (k > 4) continue;
    if (d === 6 && me.every((p) => p < 0) && mv[i + 2]?.[0] === 0 && st[i + 3]?.die < 6 && st[i + 3].die > 1 && mv[i + 3][1] === k) want(2, { ...at(i, 4), score: 50 - i, note: { d2: st[i + 3].die } });
    if (d < 6 && from >= 0 && out0 >= 2 && out0 <= 3 && !goal) {
      const hit = []; for (let q = 1; q < 4; q++) b.pos[q].forEach((p, j) => { if (st[i + 2].pos[q][j] < 0 && p >= 0) hit.push([q, j, p]); });
      const others = me.filter((p, j) => j !== k - 1 && p >= 0 && p + d <= 56).length;
      if (hit.length === 1 && hit[0][2] >= 12 && others) want(3, { ...at(i, 2), score: hit[0][2] - Math.abs(to - 25), note: { d, from, hit } });
    }
    if (d < 6 && from >= 0 && STAR.includes(ring(0, to)) && !me.some((p, j) => j !== k - 1 && p === to)) {
      for (let j = i + 2; j < mv.length && mv[j][0] !== 0; j++) { const [q, x] = mv[j]; if (x < 1 || x > 4) continue;
        if (st[j].pos[q][x - 1] >= 0 && ring(q, st[j + 1].pos[q][x - 1]) === ring(0, to) && j - i <= 5) want(4, { ...at(i, j - i + 1), score: 100 - 10 * (j - i) + (st[j].pos.slice(1).flat().some((p, y) => ring(1 + (y >> 2), p) === ring(0, to)) ? -200 : 0), note: { d, from, to, q, qd: st[j].die, seats: mv.slice(i, j + 1) } }); }
    }
    if (d === 6 && from >= 45 && from <= 49 && mv[i + 2]?.[0] === 0 && mv[i + 3]?.[1] === k && st[i + 4].pos[0][k - 1] === 56 && st[i + 3].die < 6) want(5, { ...at(i, 4), score: 20 - 5 * Math.abs(goal - 1) + from - 45, note: { from, d2: st[i + 3].die, goal } });
    if (goal === 3 && to === 56 && i + 2 === mv.length && from > 50) want(6, { ...at(i, 2), score: b.pos.slice(1).flat().filter((p) => p === 56).length * 2 - i / 100, note: { d, from, pos: b.pos } });
  }
  C.dropMatch(h);
}
out[1] = { seed: '3', prefix: [], show: [] };
// 途中からの局面は、対局の記録(「続きから」と同じ物)で開く。動かせない番のパスは時間がかかり、自動で進むので、1 手ずつ打ち直さない
for (const k in out) if (out[k].prefix.length) { const h = C.newMatchNamed('ludo', '', out[k].seed, '0', 2, 'あなた'); for (const [, m] of out[k].prefix) C.playMove(h, m); out[k].rec = C.matchRecord(h); out[k].moves = out[k].prefix.length; out[k].prefix = []; }
for (const k in out) console.log(k, out[k].seed, out[k].prefix.length, JSON.stringify(out[k].show), JSON.stringify(out[k].note));
fs.writeFileSync(path.join(dir, 'ludo-steps.json'), JSON.stringify(out));
