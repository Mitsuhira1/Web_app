// ヨットのルール動画の局面(node tools/rule_video/yacht-plan.mjs → yacht-steps.json)。2 人・標準。手: 0〜30 = 残す印で振る(最初は 0)、100+n = n 番の欄に書く
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const dir = path.dirname(fileURLToPath(import.meta.url)), C = await import(path.join(dir, '../../web/pc-firebase/core/asobi-pc-core.mjs')), out = {};
const mk = (s) => C.newMatchNamed('yacht', '', String(s), '0', 2, 'あなた'), V = (h) => JSON.parse(C.viewJson(h, 0));
const pts = (d, c) => { const h = [0, 0, 0, 0, 0, 0, 0]; d.forEach((v) => h[v]++); const S = d.reduce((a, b) => a + b), run = (n) => { let r = 0, b = 0; for (let i = 1; i < 7; i++) { r = h[i] ? r + 1 : 0; b = Math.max(b, r); } return b >= n; }; const q = Math.max(...h);
  return c < 6 ? h[c + 1] * (c + 1) : c === 6 ? S : c === 7 ? (q >= 4 ? S : 0) : c === 8 ? (q === 3 && h.includes(2) ? S : 0) : c === 9 ? (run(4) ? 15 : 0) : c === 10 ? (run(5) ? 30 : 0) : q === 5 ? 50 : 0; };
// 1〜4: 最初の番。5 が 2 個 → 3 個 → 4 個と増えて、フォーダイスに書く
const hold = (d) => d.reduce((m, v, i) => m | (v === 5 ? 1 << i : 0), 0), cnt = (d) => d.filter((v) => v === 5).length;
for (let s = 1; !out[1]; s++) {
  const h = mk(s), mv = [0], ds = []; C.playMove(h, 0); let d = V(h).board.dice; ds.push(d);
  for (const n of [2, 3]) { if (cnt(d) !== n) break; const m = hold(d); C.playMove(h, m); mv.push(m); d = V(h).board.dice; ds.push(d); }
  C.dropMatch(h); if (ds.length !== 3 || cnt(d) !== 4 || new Set(ds[0]).size !== 4 || new Set(ds[1]).size !== 3 || [0, 1].some((i) => pts(ds[i], 9))) continue; // 途中でフルハウス・ストレートができる物は使わない
  const P = (a, b) => ({ seed: String(s), prefix: mv.slice(0, a).map((m) => [0, m]), show: [...mv, 107].slice(a, b).map((m) => [0, m]), note: { ds } });
  out[1] = P(0, 0); out[2] = P(0, 1); out[3] = P(1, 3); out[4] = P(3, 4);
}
// 5〜7: 簡単な打ち方(多い目・続く目を残す。点が平均より良い欄に書く)で最後まで打った対局から探す
const up = (s) => s.slice(0, 6).reduce((a, c) => a + Math.max(c, 0), 0), tot = (s) => s.reduce((a, c) => a + Math.max(c, 0), 0) + (up(s) >= 63 ? 35 : 0);
const AVG = [2, 5, 8, 12, 15, 18, 22, 12, 16, 10, 14, 6];
const think = (b, p) => {
  const free = b.sheets[p].map((x, i) => (x < 0 ? i : -1)).filter((i) => i >= 0), d = b.dice;
  if (b.rollsLeft === 3) return 0;
  const best = free.map((c) => [pts(d, c) - AVG[c] + (c < 6 && pts(d, c) >= 3 * (c + 1) ? 6 : 0), c]).sort((x, y) => y[0] - x[0])[0];
  if (b.rollsLeft === 0 || best[0] >= 12 || [8, 9, 10, 11].includes(best[1]) && pts(d, best[1]) > 0) return 100 + best[1];
  if (free.includes(10) || free.includes(9)) for (const r of [[2, 3, 4, 5], [1, 2, 3, 4], [3, 4, 5, 6]]) if (r.every((x) => d.includes(x))) return r.reduce((m, x) => m | (1 << d.indexOf(x)), 0);
  const n = [0, 0, 0, 0, 0, 0, 0]; d.forEach((v) => n[v]++);
  const w = (v) => n[v] * 10 + (free.includes(v - 1) ? 6 : 0) + v, k = [1, 2, 3, 4, 5, 6].filter((v) => n[v]).sort((x, y) => w(y) - w(x))[0];
  const m = d.reduce((a, v, i) => a | (v === k ? 1 << i : 0), 0); return m === 31 ? 100 + best[1] : m;
};
for (let s = 1; s < 20000 && !(out[5] && out[6] && out[7]); s++) {
  const h = mk(s), mv = [], st = []; let v = V(h);
  while (v.toMove >= 0) { const b = v.board, m = think(b, v.toMove);
    if (v.toMove === 0 && b.rollsLeft === 0) { const free = b.sheets[0].map((x, i) => (x < 0 ? i : -1)).filter((i) => i >= 0);
      if (!out[6] && free.length >= 2 && free.length <= 4 && free.includes(0) && free.includes(11) && free.every((c) => !pts(b.dice, c))) out[6] = { seed: String(s), prefix: mv.slice(), show: [[0, 100]], note: { d: b.dice, free } };
      if (!out[5] && m === 105 && up(b.sheets[0]) < 63 && up(b.sheets[0]) + pts(b.dice, 5) >= 63 && pts(b.dice, 5) >= 18) out[5] = { seed: String(s), prefix: mv.slice(), show: [[0, 105]], note: { d: b.dice, up: up(b.sheets[0]), add: pts(b.dice, 5), tot: b.sheets.map(tot) } }; }
    st.push(v); mv.push([v.toMove, m]); C.playMove(h, m); v = V(h); }
  const f = v.board.sheets.map(tot);
  if (!out[7] && f[0] > f[1] && f[0] - f[1] < 25) { let i = mv.length - 1; while (mv[i][0] === 1) i--; const cpu = mv.length - 1 - i, b = st[i].board, p = pts(b.dice, mv[i][1] - 100); // i = あなたの最後の書き込み
    if (cpu <= 3 && p >= 12 && b.rollsLeft === 0) out[7] = { seed: String(s), prefix: mv.slice(0, i), show: mv.slice(i), note: { d: b.dice, cat: mv[i][1] - 100, p, before: b.sheets.map(tot), f } }; }
  C.dropMatch(h);
}
for (const k in out) console.log(k, out[k].seed, out[k].prefix.length, JSON.stringify(out[k].show), JSON.stringify(out[k].note));
fs.writeFileSync(path.join(dir, 'yacht-steps.json'), JSON.stringify(out));
