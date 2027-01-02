/* バックギャモンの動きの試験: node tools/tests/test_backgammon_motion.mjs
 * サイコロ: 出た目が上で止まる・帯の中に 2 個並んで止まる・駒の山と仕切りをすり抜けない・1 コマで飛ばない
 * 駒: 途中で飛ばない・面の下へ沈まない・すべらせる道に駒が無い・当てる時は相手に触れてから・平らな盤でも 1 枚ずつ元の場所から動き出して着く */
globalThis.SPEED = () => 1; globalThis.window = globalThis; globalThis.performance = globalThis.performance;
const J = '../../web/pc-firebase/js/boards/', B = await import(J + 'bg-move.mjs'), F = await import(J + 'flat-bg.mjs'), D = await import(J + 'dice-sim.mjs');
let bad = 0; const ng = (...a) => { bad++; console.log(...a); }, r = D.rng(41), pick = (n) => Math.floor(r() * n);
// ---- サイコロ
const col = (i) => (i >= 12 ? i - 12 : 11 - i), board = () => { const p = Array(24).fill(0), put = (s) => { let n = 15; while (n > 0) { const i = pick(24), k = Math.min(n, 1 + pick(4)); if (p[i] * s < 0 || Math.abs(p[i]) + k > 7) continue; p[i] += s * k; n -= k; } }; put(1); put(-1); return p; };
let maxStep = 0, maxMs = 0, sum = 0, loose = 0; const N = 120, from = () => [{ p: [-.7, .5, 0], q: D.up(1 + pick(6)) }, { p: [.8, .5, .1], q: D.up(1 + pick(6)) }];
for (let k = 0; k < N; k++) {
  const p = board(), seat = k & 1, blocks = []; for (let i = 0; i < 24; i++) { const c = col(i); if ((c >= 6) !== (seat === 0)) continue; const n = Math.abs(p[i]); for (let q = 0; q < Math.min(5, n); q++) blocks.push({ x: (c % 6 - 2.5) / B.DS, z: (i >= 12 ? -1 : 1) * (5.2 - B.R - .03 - q * B.ROW) / B.DS, top: B.H * (n > 5 && q < 4 ? 2 : 1) / B.DS }); }
  const v = [1 + pick(6), 1 + pick(6)], f = from(), t = performance.now(), S = B.roll(v, { from: f, seat, seed: k * 13 + 5, blocks }), ms = performance.now() - t; maxMs = Math.max(maxMs, ms); sum += ms; if (!S.good) { loose++; continue; }
  S.rest.forEach((d, i) => { const u = D.top(d.q).v; if (u !== v[i]) ng('出た目と違う', k, u, v[i]); if (Math.abs(d.p[2]) > 1.1 || Math.abs(d.p[0]) > 4) ng('帯の外で止まる', k, d.p); for (const b of blocks) if (Math.hypot(d.p[0] - b.x, d.p[2] - b.z) < 1.02) ng('駒に重なって止まる', k); });
  for (let i = 0; i < 2; i++) { const a = S.f[0][i], g = f[i]; if (Math.hypot(a.p[0] - g.p[0], a.p[1] - g.p[1], a.p[2] - g.p[2]) > .02) ng('拾い始めがずれる', k); for (let j = 2; j < S.f.length; j += 2) { const a = S.f[j - 2][i].p, b = S.f[j][i].p; maxStep = Math.max(maxStep, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])); if (b[1] < .4) ng('フェルトへ沈む', k, j); } }
  if (v[0] === v[1]) { const e = B.twins(S.rest, k); for (const d of e) { if (Math.abs(d.p[0]) > 3.7) ng('そえるサイコロが仕切りに当たる', k, d.p[0]); for (const o of S.rest) if (Math.hypot(o.p[0] - d.p[0], o.p[2] - d.p[2]) < 1.05) ng('そえるサイコロが重なる', k); } }
}
if (maxStep > .75) ng('サイコロが 1 コマで飛ぶ', maxStep); if (loose > 3) ng('良い投げ方が見つからない', loose);
console.log(`サイコロ ${N} 投 1 コマ(1/60 秒)の最大 ${maxStep.toFixed(2)}・見つからない ${loose}・計算 平均 ${(sum / N).toFixed(1)}ms 最大 ${maxMs.toFixed(0)}ms`);
// ---- 立体の駒の道
let mx = 0; for (let k = 0; k < 400; k++) { const a = [r() * 12 - 6, r() < .3 ? .44 : 0, r() * 9 - 4.5], b = [r() * 12 - 6, 0, r() * 9 - 4.5], gap = r() < .5 ? [0, .3] : [0, 0], L = Math.hypot(a[0] - b[0], a[2] - b[2]), n = Math.round((390 + L * 25) / 16.7); let o = B.carry(0, a, b, { gap }); if (Math.hypot(o[0] - a[0], o[1] - a[1], o[2] - a[2]) > 1e-6) ng('運び始めがずれる'); for (let j = 1; j <= n; j++) { const q = B.carry(j / n, a, b, { gap }); mx = Math.max(mx, Math.hypot(q[0] - o[0], q[1] - o[1], q[2] - o[2])); if (q[1] < Math.min(a[1], b[1]) - 1e-6) ng('盤へ沈む'); o = q; } if (Math.hypot(o[0] - b[0], o[1] - b[1], o[2] - b[2]) > 1e-6) ng('着く所がずれる'); } if (mx > 1.3) ng('駒が 1 コマで飛ぶ', mx);
for (const n of [2, 3, 5]) { for (let j = 0; j < n; j++) { let o = B.lay(0, j, 0, 4.7, -1); for (let t = 8; t <= B.setLen(n) + 8; t += 8) { const q = B.lay(t, j, 0, 4.7, -1); if (Math.hypot(q[1] - o[1], q[2] - o[2]) > .32) ng('並べる時に飛ぶ', n, j, t); if (q[1] < -1e-6) ng('並べる時に沈む', n, j, t); o = q; } if (Math.abs(o[2] - (4.7 - j * B.ROW)) > 1e-6 || Math.abs(o[1]) > 1e-6) ng('並べ終わりがずれる', n, j, o); } }
// ---- 平らな盤の 1 手(でたらめに 400 手。待ったも)
const X = (i) => { const c = col(i); return (c < 6 ? 6 + c * 13 : 96 + (c - 6) * 13) + 6.5; }, SY = (i, k, n) => { const s = n > 5 ? Math.min(11.2, 52.4 / (n - 1)) : 11.2; return i >= 12 ? 11.6 + k * s : 128.4 - k * s; }, places = (g) => { const m = new Map(); for (let i = 0; i < 24; i++) { const n = Math.abs(g.p[i]); for (let k = 0; k < n; k++) m.set(`p${i}-${k}`, [X(i), SY(i, k, n), g.p[i] > 0 ? 0 : 1]); } for (const s of [0, 1]) { for (let k = 0; k < g.bar[s]; k++) m.set(`b${s}-${k}`, [90, s ? 56 - k * 9 : 84 + k * 9, s]); for (let k = 0; k < g.off[s]; k++) m.set(`o${s}-${k}`, [186, s ? 9 + k * 3.6 : 131 - k * 3.6, s]); } return m; };
let g = { p: board(), bar: [0, 0], off: [0, 0] }, n = 0, hits = 0, offs = 0, fx = 0;
while (n < 400) {
  const s = pick(2), sg = s ? -1 : 1, from = g.bar[s] ? 24 : pick(24), to = pick(25); if (from < 24 && g.p[from] * sg <= 0) { if (!g.p.some((v) => v * sg > 0) && !g.bar[s]) g = { p: board(), bar: [0, 0], off: [0, 0] }; continue; } if (from === to || (to < 24 && g.p[to] * sg < -1) || (to === 24 && (from === 24 || r() < .6))) continue;
  const h = { p: g.p.slice(), bar: g.bar.slice(), off: g.off.slice() }; if (from === 24) h.bar[s]--; else h.p[from] -= sg; let hit = false; if (to === 24) { h.off[s]++; offs++; } else { if (h.p[to] === -sg) { h.p[to] = 0; h.bar[1 - s]++; hit = true; hits++; } h.p[to] += sg; }
  const a = places(g), b = places(h), undo = r() < .1, wood = [], R = F.move(undo ? { old: b, now: a, mid: 70, bar: 90, undo, wood: (v, q, t) => wood.push(t) } : { old: a, now: b, mid: 70, bar: 90, last: h.off[s] === 15, wood: (v, q, t) => wood.push(t) }), old = undo ? b : a, now = undo ? a : b; n++; if (h.off[s] === 15) { g = { p: board(), bar: [0, 0], off: [0, 0] }; continue; }
  if (R.end > 1600) ng('長すぎる', R.end); if (!wood.length) ng('置く音が無い');
  for (const m of R.list) { if (m.hide) continue; const z = now.get(m.id), e = m.at(m.t1), st = m.at(m.t0), ghost = m.id === 'gh'; if (!ghost && Math.hypot(e[0] - z[0], e[1] - z[1]) > .01) ng('着く所がずれる', m.id, e, z); if (![...old.values()].some((v) => Math.hypot(v[0] - st[0], v[1] - st[1]) < .01)) ng('動き始めの所に駒が無い', m.id, st); let o = st; for (let t = m.t0; t <= m.t1; t += 16.7) { const q = m.at(t), d = Math.hypot(q[0] - o[0], q[1] - o[1]); fx = Math.max(fx, d); o = q; } }
  if (!undo) g = h;
}
if (fx > 20) ng('平らな盤で 1 コマで飛ぶ', fx); if (!hits || !offs) ng('当てる・上がりを試せていない', hits, offs);
console.log(`駒 400+${n} 手(当てる ${hits}・上がり ${offs}) 1 コマの最大 立体 ${mx.toFixed(2)}・平ら ${(fx / 11.2).toFixed(2)} 枚ぶん`);
// ---- もう一度: 前の対局の駒を、二人が 1 枚ずつ始めの場所へ戻す
const START = [0, 0, 0, 0, 0, 5, 0, 3, 0, 0, 0, -5, 5, 0, 0, 0, -3, 0, -5, 0, 0, 0, 0, 2]; START[0] = -2;
const piles = (g) => { const l = []; g.p.forEach((v, i) => { const s = v > 0 ? 0 : 1, c = Math.abs(v); for (let k = 0; k < c; k++) l.push({ s, pile: i, k, p: [X(i), SY(i, k, c)] }); }); for (const s of [0, 1]) { for (let k = 0; k < g.bar[s]; k++) l.push({ s, pile: 'b' + s, k, p: [90, s ? 50 - k * 9 : 90 + k * 9] }); for (let k = 0; k < g.off[s]; k++) l.push({ s, pile: 'o' + s, k, p: [185, s ? 12 + k * 3 : 128 - k * 3] }); } return l.map((x) => ({ ...x, p: x.p.map((v) => v / 13) })); };
let longest = 0; for (let k = 0; k < 300; k++) {
  const p = board(), bar = [0, 0], off = [0, 0]; for (let i = 0; i < 24; i++) { const s = p[i] > 0 ? 0 : 1, c = Math.abs(p[i]), q = r() < .5 ? pick(c + 1) : 0; p[i] -= (s ? -1 : 1) * q; if (r() < .12) bar[s] += q; else off[s] += q; }
  if (k % 3 === 0) { const s = k & 1; for (let i = 0; i < 24; i++) if (p[i] * (s ? -1 : 1) > 0) { off[s] += Math.abs(p[i]); p[i] = 0; } off[s] += bar[s]; bar[s] = 0; } // 片方が全部上がった、本当の終わりの形
  const A0 = piles({ p, bar, off }), A1 = piles({ p: START, bar: [0, 0], off: [0, 0] }), R = B.regather(A0, A1), L = R.list; longest = Math.max(longest, R.end);
  if (L.length !== 30 || new Set(L.map((m) => m.f)).size !== 30 || new Set(L.map((m) => m.t)).size !== 30 || L.some((m) => m.f.s !== m.t.s)) ng('もう一度: 駒の数・持ち主が合わない', k, L.length);
  for (const m of L) for (const o of L) { if (o === m) continue; const e = m.at + m.dur, oe = o.at + o.dur;
    if (o.f.pile === m.f.pile && o.f.k > m.f.k && o.at > m.at + .5) ng('もう一度: 上の駒より先に、下の駒を取る', k); if (o.t.pile === m.t.pile && o.t.k < m.t.k && oe > e + .5) ng('もう一度: 下の駒より先に、上へ置く', k); if (o.f.s !== m.f.s && o.f.pile === m.t.pile && o.at > e - 60) ng('もう一度: 相手の駒が残っている所へ置く', k, o.at, e); }
}
if (longest > 2600) ng('もう一度: 長すぎる', longest); console.log(`もう一度 300 回 いちばん長い ${longest.toFixed(0)}ms`);
console.log(bad ? `NG ${bad}` : 'OK バックギャモンの動き'); process.exit(bad ? 1 : 0);
