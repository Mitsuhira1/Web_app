/* サイコロの物理(2026-12-29)。角の丸い立方体を、床・壁・ほかのサイコロにぶつけて 1/240 秒ずつ計算し、動きを全部先に作る。
 * ヨット・ルドー・ライアーズダイス・バックギャモンで共通。長さの単位はサイコロの 1 辺 = 1。
 *  - 出る目は規則(core)が決めている。止まった時に上になった面に、その目が来るように、目の付き方(向き)を最初から回しておく。途中で動きを曲げない
 *  - 同じ種(seed)なら同じ動き。斜めに止まった(壁・ほかのサイコロに寄りかかった)時は、種を変えて計算し直す */
const H = .5, R = .15, C = H - R, G = 190, DT = 1 / 240, I = 1 / 6, IV = 1 / I; // 半分の大きさ・角の丸み・重力・刻み・回りにくさ
export const STEP = 1 / 60;
const KD = .4, KW = .5; // コップの中で、サイコロ同士・壁との重なりを戻す割合
export const rng = (s) => { let a = (s * 2654435761) >>> 0 || 1; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const qm = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const qn = (q) => { const l = Math.hypot(...q) || 1; q[0] /= l; q[1] /= l; q[2] /= l; q[3] /= l; return q; };
const rot = (q, x, y, z) => { const tx = 2 * (q[1] * z - q[2] * y), ty = 2 * (q[2] * x - q[0] * z), tz = 2 * (q[0] * y - q[1] * x); return [x + q[3] * tx + q[1] * tz - q[2] * ty, y + q[3] * ty + q[2] * tx - q[0] * tz, z + q[3] * tz + q[0] * ty - q[1] * tx]; };
const inv = (q) => [-q[0], -q[1], -q[2], q[3]];
export const axis = (x, y, z, a) => { const l = Math.hypot(x, y, z) || 1, s = Math.sin(a / 2) / l; return [x * s, y * s, z * s, Math.cos(a / 2)]; };
export const mul = qm;
const PTS = []; for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) PTS.push([x * C, y * C, z * C]);
const EDGE = []; for (const a of [-1, 1]) for (const b of [-1, 1]) EDGE.push([0, a * C, b * C], [a * C, 0, b * C], [a * C, b * C, 0]);
const ALL = [...PTS, ...EDGE];
// 目の向き: 1 = +y(上)、6 = -y、2 = +z、5 = -z、3 = +x、4 = -x(向かい合う目の和は 7)
export const FACE = [null, [0, 1, 0], [0, 0, 1], [1, 0, 0], [-1, 0, 0], [0, 0, -1], [0, -1, 0]];
/** 目 v を真上に向ける回し方 */
export const up = (v) => [[0, 0, 0, 1], axis(1, 0, 0, -Math.PI / 2), axis(0, 0, 1, Math.PI / 2), axis(0, 0, 1, -Math.PI / 2), axis(1, 0, 0, Math.PI / 2), axis(1, 0, 0, Math.PI)][v - 1].slice();
/** どの面が上か: { v: 1〜6, y: 真上へのそろい方(1 = ぴったり) } */
export function top(q) { let v = 1, y = -2; for (let k = 1; k < 7; k++) { const n = rot(q, ...FACE[k]); if (n[1] > y) { y = n[1]; v = k; } } return { v, y }; }

/** 動くコップ。o.cup = { at(t) → { p, q }(底の真ん中と向き), r0・r1 = 内側の半径(底・口), y0 = 内側の底の高さ, h = 口の高さ, lid = ふた(手のひら)を外す秒 }。
 *  サイコロは、口から出るまでコップの内側だけに当たる。返り値の out[i] = 口から出た秒 */
/** 1 回計算する。o.dice = [{ p, q, v, w, t0(動き始める秒) }]、o.walls = [[法線 x, z, 距離]…] か { x: 半幅, z: 半奥行き }、o.round = 丸い盆の半径、o.wallH = 壁の高さ */
function run(o) {
  const walls = o.walls || (o.box ? [[1, 0, -o.box.x], [-1, 0, -o.box.x], [0, 1, -o.box.z], [0, -1, -o.box.z]] : []), B = o.dice.map((d) => ({ p: d.p.slice(), q: qn(d.q.slice()), v: d.v.slice(), w: d.w.slice(), t0: d.t0 || 0, still: 0, off: false, in: !!o.cup })), e = o.bounce ?? .34, mu = o.grip ?? .42, F = [], hits = []; let last = B.map(() => -1); const out = B.map(() => (o.cup ? 1e9 : 0)); let K0 = null, K1 = o.cup ? o.cup.at(0) : null;
  const push = (b, r, n, vn, pen, be, m, soft, u) => { // 点 r での当たり: 跳ね返り+こすれ
    const rn = [r[1] * n[2] - r[2] * n[1], r[2] * n[0] - r[0] * n[2], r[0] * n[1] - r[1] * n[0]], k = 1 + IV * (rn[0] ** 2 + rn[1] ** 2 + rn[2] ** 2), j = vn < 0 ? -(1 + (vn < -2.2 ? be : 0)) * vn / k : 0;
    if (j > 0) { add(b, r, n, j); const v = vel(b, r); if (u) { v[0] -= u[0]; v[1] -= u[1]; v[2] -= u[2]; } const d = v[0] * n[0] + v[1] * n[1] + v[2] * n[2], t = [v[0] - n[0] * d, v[1] - n[1] * d, v[2] - n[2] * d], l = Math.hypot(...t); if (l > 1e-5) { t[0] /= l; t[1] /= l; t[2] /= l; const rt = [r[1] * t[2] - r[2] * t[1], r[2] * t[0] - r[0] * t[2], r[0] * t[1] - r[1] * t[0]], kt = 1 + IV * (rt[0] ** 2 + rt[1] ** 2 + rt[2] ** 2); add(b, r, t, -Math.min(l / kt, m * j)); } }
    const c = Math.max(0, pen - .002) * soft; b.p[0] += n[0] * c; b.p[1] += n[1] * c; b.p[2] += n[2] * c; return j;
  };
  const vel = (b, r) => [b.v[0] + b.w[1] * r[2] - b.w[2] * r[1], b.v[1] + b.w[2] * r[0] - b.w[0] * r[2], b.v[2] + b.w[0] * r[1] - b.w[1] * r[0]];
  const add = (b, r, n, j) => { b.v[0] += n[0] * j; b.v[1] += n[1] * j; b.v[2] += n[2] * j; b.w[0] += IV * j * (r[1] * n[2] - r[2] * n[1]); b.w[1] += IV * j * (r[2] * n[0] - r[0] * n[2]); b.w[2] += IV * j * (r[0] * n[1] - r[1] * n[0]); };
  const hear = (i, t, k, kind) => { if (k > 1.1 && t - last[i] > .045) { last[i] = t; hits.push({ t, k: Math.min(1, k / 11), kind, i }); } };
  const inCup = (b, i, t, R0, c, k0, k1) => { // コップの底・側面(口へ向けて広い)・ふた。面の速さは、1 刻み前の姿との差
    const iq = inv(k1.q), sl = (c.r1 - c.r0) / (c.h - c.y0), nl = Math.hypot(1, sl), hit = (r, L, N, pen, be, m, kind) => { const n = rot(k1.q, ...N), a = rot(k1.q, ...L), z = rot(k0.q, ...L), u = [(k1.p[0] + a[0] - k0.p[0] - z[0]) / DT, (k1.p[1] + a[1] - k0.p[1] - z[1]) / DT, (k1.p[2] + a[2] - k0.p[2] - z[2]) / DT], q = [r[0] - n[0] * R, r[1] - n[1] * R, r[2] - n[2] * R], v = vel(b, q), j = push(b, q, n, (v[0] - u[0]) * n[0] + (v[1] - u[1]) * n[1] + (v[2] - u[2]) * n[2], pen, be, m, KW, u); hear(i, t, j, kind); };
    for (const r of R0) { const l = rot(iq, b.p[0] + r[0] - k1.p[0], b.p[1] + r[1] - k1.p[1], b.p[2] + r[2] - k1.p[2]), y = l[1] - R - c.y0, d = Math.hypot(l[0], l[2]) || 1e-6;
      if (y < 0) hit(r, l, [0, 1, 0], -y, .22, .35, 'cup'); else if (l[1] < c.h + .1) { const g = (c.r0 + (l[1] - c.y0) * sl - d) / nl - R; if (g < 0) hit(r, l, [-l[0] / d / nl, sl / nl, -l[2] / d / nl], -g, .3, .18, 'cup'); }
      if (t < c.lid && l[1] > c.h - R) hit(r, l, [0, -1, 0], l[1] - c.h + R, .1, .1, 'cup'); }
    const m = rot(iq, b.p[0] - k1.p[0], b.p[1] - k1.p[1], b.p[2] - k1.p[2]); if (t >= c.lid && m[1] > c.h + .1) { b.in = false; out[i] = t; }
  };
  // 置いてある茶碗(o.bowl): 内側の底と斜面・口の丸いふち・外側。f(r) = 内側の高さと傾き、top = 口の高さ、R = 口の輪の半径、th = ふちの太さの半分、ro(y) = 外側の半径
  const inBowl = (b, i, t, R0, w) => { const hit = (r, n, pen, be, m) => { const c = [r[0] - n[0] * R, r[1] - n[1] * R, r[2] - n[2] * R], v = vel(b, c); hear(i, t, push(b, c, n, v[0] * n[0] + v[1] * n[1] + v[2] * n[2], pen, be, m, .5), 'bowl'); };
    for (const r of R0) { const x = b.p[0] + r[0], y = b.p[1] + r[1], z = b.p[2] + r[2], d = Math.hypot(x, z) || 1e-6, ax = x / d, az = z / d; if (d > w.R + 1.2 || y > w.top + .8) continue;
      const a = d - w.R, h = y - w.top + w.th, l = Math.hypot(a, h) || 1e-6; if (h > 0) { if (l < w.th + R) hit(r, [ax * a / l, h / l, az * a / l], w.th + R - l, .42, .22); continue; }
      if (d < w.R) { const [fy, k] = w.f(d), n = Math.hypot(1, k), g = (y - fy) / n - R; if (g < 0) hit(r, [-ax * k / n, 1 / n, -az * k / n], -g, .4, w.mu); } else { const g = d - w.ro(y) - R; if (g < 0) hit(r, [ax, 0, az], -g, .35, .25); } }
  };
  const ground = (b) => (o.bowl && Math.hypot(b.p[0], b.p[2]) < o.bowl.R ? o.bowl.y0 : 0);
  const snap = () => F.push(B.map((b) => [...b.p, ...b.q])); snap(); const max = o.max || 3.4, n = Math.round(max / DT); let end = 0;
  for (let s = 1; s <= n; s++) {
    const t = s * DT; let live = false; if (o.cup) { K0 = K1; K1 = o.cup.at(t); }
    for (const b of B) { if (t < b.t0 || b.off) { live = live || !b.off; continue; } b.v[1] -= G * DT; const d = 1 - .35 * DT; b.v[0] *= d; b.v[2] *= d; b.w[0] *= d; b.w[1] *= d; b.w[2] *= d; b.p[0] += b.v[0] * DT; b.p[1] += b.v[1] * DT; b.p[2] += b.v[2] * DT; const w = b.w, q = b.q, g = [w[0] * DT / 2, w[1] * DT / 2, w[2] * DT / 2, 0], dq = qm(g, q); q[0] += dq[0]; q[1] += dq[1]; q[2] += dq[2]; q[3] += dq[3]; qn(q); }
    for (const b of B) if (t >= b.t0 && !(b.off && b.Q)) b.Q = ALL.map((p) => rot(b.q, p[0], p[1], p[2])); // 角と辺の玉の場所は、1 刻みに 1 回だけ回す
    for (let it = 0; it < (o.cup && B.some((b) => b.in) ? 4 : 2); it++) {
      B.forEach((b, i) => {
        if (t < b.t0 || b.off) return; const R0 = b.Q.slice(0, 8); if (b.in) { inCup(b, i, t, R0, o.cup, K0, K1); return; }
        if (o.bowl) inBowl(b, i, t, R0, o.bowl);
        for (const r of R0) { const y = b.p[1] + r[1] - R; if (y < .004) { const c = [r[0], r[1] - R, r[2]], v = vel(b, c), j = push(b, c, [0, 1, 0], v[1], -y, e, mu, .5); hear(i, t, j, 'floor'); } }
        if (b.p[1] < (o.wallH || 9)) for (const [nx, nz, d] of walls) for (const r of R0) { const x = (b.p[0] + r[0]) * nx + (b.p[2] + r[2]) * nz - d - R; if (x < 0) { const c = [r[0] - nx * R, r[1], r[2] - nz * R], v = vel(b, c), j = push(b, c, [nx, 0, nz], v[0] * nx + v[2] * nz, -x, .42, .22, .5); hear(i, t, j, 'wall'); } }
        if (o.round) for (const r of R0) { const X = b.p[0] + r[0], Z = b.p[2] + r[2], l = Math.hypot(X, Z), x = o.round - l - R; if (x < 0) { const nx = -X / l, nz = -Z / l, c = [r[0] - nx * R, r[1], r[2] - nz * R], v = vel(b, c), j = push(b, c, [nx, 0, nz], v[0] * nx + v[2] * nz, -x, .4, .22, .5); hear(i, t, j, 'wall'); } }
      });
      for (let i = 0; i < B.length; i++) for (let k = 0; k < B.length; k++) {
        if (i === k) continue; const a = B[i], b = B[k]; if (t < a.t0 || t < b.t0 || (a.off && b.off)) continue; const dx = a.p[0] - b.p[0], dy = a.p[1] - b.p[1], dz = a.p[2] - b.p[2]; if (dx * dx + dy * dy + dz * dz > 2.6) continue; const iq = inv(b.q);
        for (let m = 0, M = k < i ? 20 : 8; m < M; m++) { // a の角の玉と、b の丸い箱
          const r = a.Q[m], gx = dx + r[0], gy = dy + r[1], gz = dz + r[2]; if (gx * gx + gy * gy + gz * gz > .83) continue; const l = rot(iq, gx, gy, gz), c = l.map((v) => Math.max(-C, Math.min(C, v))), d = [l[0] - c[0], l[1] - c[1], l[2] - c[2]]; let D = Math.hypot(...d), nl;
          if (D > R * 2) continue; if (D > 1e-6) nl = d.map((v) => v / D); else { let m = 0, best = 9; for (let q = 0; q < 3; q++) { const g = C - Math.abs(l[q]); if (g < best) { best = g; m = q; } } nl = [0, 0, 0]; nl[m] = Math.sign(l[m]) || 1; D = -best; }
          const N = rot(b.q, ...nl), pen = R * 2 - D, ra = [r[0] - N[0] * R, r[1] - N[1] * R, r[2] - N[2] * R], rb = [ra[0] + dx, ra[1] + dy, ra[2] + dz], va = vel(a, ra), vb = vel(b, rb), vn = (va[0] - vb[0]) * N[0] + (va[1] - vb[1]) * N[1] + (va[2] - vb[2]) * N[2];
          if (vn < 0) { const f = (q, w) => { const x = [q[1] * w[2] - q[2] * w[1], q[2] * w[0] - q[0] * w[2], q[0] * w[1] - q[1] * w[0]]; return 1 + IV * (x[0] ** 2 + x[1] ** 2 + x[2] ** 2); }, j = -(1 + (vn < -2.2 ? .4 : 0)) * vn / (f(ra, N) + f(rb, N)); add(a, ra, N, j); add(b, rb, N, -j); a.off = b.off = false; a.still = b.still = 0; hear(i, t, j * 1.4, 'dice'); }
          const cc = Math.max(0, pen - .002) * (a.in && b.in ? KD : .25); for (let q = 0; q < 3; q++) { a.p[q] += N[q] * cc; b.p[q] -= N[q] * cc; }
        }
      }
    }
    for (const b of B) { if (t < b.t0 || b.off) continue; const m = Math.hypot(...b.v) + Math.hypot(...b.w) * .5, u = top(b.q), g0 = ground(b), low = b.p[1] < g0 + H + (g0 ? .16 : .03); if (low && u.y > (g0 ? .955 : .985) && m < 3) { b.v[0] *= .93; b.v[2] *= .93; b.w[0] *= .86; b.w[1] *= .9; b.w[2] *= .86; } b.still = m < .9 && low && u.y > (g0 ? .965 : .995) ? b.still + 1 : 0; if (b.still > 8) { b.off = true; b.v = [0, 0, 0]; b.w = [0, 0, 0]; end = Math.max(end, t); } live = true; }
    if (s % 4 === 0) snap(); if (!live || B.every((b) => b.off)) break;
  }
  const ok = B.every((b) => b.off && !b.in); return { F, hits, end, ok, B, out };
}
/** 目 vals で止まる動き。o.start(rnd, i) → { p, q, v, w, t0 }。返り値 { f: コマの列, dur: 秒, hits: 音の時刻, rest: 止まった姿 } */
export function throwDice(vals, o) {
  let r = null; for (let k = 0; k < (o.tries || 14); k++) { const rnd = rng((o.seed || 1) * 31 + k * 977), x = Object.assign({}, o, o.make ? o.make(rnd, k) : null), c = run(Object.assign(x, { dice: vals.map((_, i) => o.start(rnd, i)) })); c.x = x; if (c.ok && (!o.fit || o.fit(c.B, c.end))) { r = c; break; } if (!r || c.B.filter((b) => b.off).length > r.B.filter((b) => b.off).length) r = c; }
  if (o.keep) o.keep(r.x); if (o.log) o.log(r);
  // 止まった時に上の面へ、出る目が来るように付ける。最後の数コマで、まっすぐ(面が床に付く)に合わせる
  const fix = r.B.map((b, i) => { const t = top(b.q).v; return qm(inv(up(t)), up(vals[i])); }), n = r.F.length; const rest = r.B.map((b, i) => { if (o.bowl) return { p: b.p.slice(), q: qn(qm(b.q, fix[i])), yaw: 0 }; const t = top(b.q), q = qm(b.q, inv(up(t.v))), y = 2 * Math.atan2(q[1], q[3]), Q = qm(axis(0, 1, 0, y), up(vals[i])); return { p: [b.p[0], H, b.p[2]], q: Q, yaw: y }; });
  const f = r.F.map((s, k) => s.map((d, i) => { let q = qm(d.slice(3), fix[i]); const g = Math.max(0, 1 - (n - 1 - k) / 5); let p = d.slice(0, 3); if (g > 0) { const Q = rest[i].q, s0 = q.reduce((a, v, j) => a + v * Q[j], 0) < 0 ? -1 : 1; q = qn(q.map((v, j) => v * s0 * (1 - g) + Q[j] * g)); p = p.map((v, j) => v * (1 - g) + rest[i].p[j] * g); } return { p, q }; }));
  return { f, fix, out: r.out, dur: (n - 1) * STEP, hits: r.hits, rest, ok: r.ok };
}
/** コップの中で落ち着くまで。start = 初めの姿、sec = 計算する秒。返り値 = 途中の姿 f(向きは付け替えない)と、終わりの姿 */
export function settle(n, o) { const rnd = rng((o.seed || 1) * 31), r = run(Object.assign({ max: 1.6 }, o, { dice: Array.from({ length: n }, (_, i) => o.start(rnd, i)) })), f = r.F.map((s) => s.map((d) => ({ p: d.slice(0, 3), q: d.slice(3) }))); return { f, dur: (f.length - 1) * STEP, hits: r.hits, end: f[f.length - 1] }; }
/** 時刻 t(秒)の姿 */
export function pose(r, i, t) { const x = Math.max(0, Math.min(r.f.length - 1, t / STEP)), k = Math.min(r.f.length - 2, Math.floor(x)), u = x - k; if (r.f.length < 2) return r.f[0][i]; const a = r.f[k][i], b = r.f[k + 1][i], s = a.q.reduce((c, v, j) => c + v * b.q[j], 0) < 0 ? -1 : 1; return { p: a.p.map((v, j) => v + (b.p[j] - v) * u), q: qn(a.q.map((v, j) => v * (1 - u) + b.q[j] * s * u)) }; }

const smooth = (a, b, x) => { const u = Math.max(0, Math.min(1, (x - a) / (b - a))); return u * u * (3 - 2 * u); }, mix = (a, b, u) => a.map((v, i) => v + (b[i] - v) * u);
/** コップで振って投げる。コップの中の転がり・口からこぼれる所・盆の上まで、1 つの計算でつなぐ。
 *  o = { seed, cup: { r0, r1, y0, h }, home・wait = コップの底の場所(置き場・受ける所), shake・hold = 振る時のコップの真ん中と口の向き, mouth・dir = あける時の口の場所と向き, g = 振り始める秒, sh = 振る秒, tip = 傾ける秒, rest = 中にある姿(コップから見た { p, q })か null, enter = [入る秒], box, wallH, fit }
 *  返り値は throwDice と同じ物に、at(t) = コップの姿、turned(i, t) = 目の付け替えを混ぜた姿、empty = 全部出た秒 */
export function cupThrow(vals, o) {
  const l = Math.hypot(...o.dir), d = o.dir.map((v) => v / l), ax = [d[2], 0, -d[0]], ang = Math.acos(d[1]), c = o.cup, tP = o.g + o.sh, tR = tP + o.tip, q1 = axis(ax[0], 0, ax[2], ang), bot = o.mouth.map((v, i) => v - d[i] * c.h);
  const hl = Math.hypot(...o.hold), hd = o.hold.map((v) => v / hl), hx = [hd[2], 0, -hd[0]], qh = axis(hx[0], 0, hx[2], Math.acos(hd[1])), sx = axis(hx[0], 0, hx[2], 1), hb = o.shake.map((v, i) => v - hd[i] * c.h / 2), wn = Math.hypot(sx[0], sx[2]), wx = [sx[0] / wn, 0, sx[2] / wn], tS = o.g + .26;
  const slerp = (a, b, u) => { let k = a.reduce((x, v, i) => x + v * b[i], 0); const g = k < 0 ? -1 : 1; k = Math.min(1, k * g); const th = Math.acos(k); if (th < 1e-4) return b.slice(); const z = Math.sin(th), m = Math.sin((1 - u) * th) / z, n = Math.sin(u * th) / z * g; return a.map((v, i) => v * m + b[i] * n); };
  const path = (amp, hz, side) => (t) => { // 受ける所へ → ふたを閉め、口を上へ傾けて持ち、筒の向きに強く振る → 口を下へ向けて前へ出し、止める
    const T = t - tS, pb = smooth(tP - .16, tP, t) * .8, e = smooth(0, .1, T) * (1 - smooth(tP - tS - .1, tP - tS, T)) * amp, l = Math.sin(T * hz) * e, m = Math.cos(T * hz) * e * side, u = smooth(o.g * .75, tS, t);
    let p = mix(o.home, o.wait, smooth(0, o.g * .9, t)); p[1] += Math.sin(Math.PI * smooth(0, o.g * .9, t)) * .5; p = mix(p, hb, u); let q = slerp([0, 0, 0, 1], qh, u);
    p = p.map((v, i) => v + hd[i] * (l * .85 - pb) + wx[i] * m * .3); p[1] += l * .22; q = mul(axis(0, 1, 0, m * .13), mul(axis(wx[0], 0, wx[2], l * .16), q));
    if (t > tP) { const k = Math.min(1, (t - tP) / o.tip), h = k * k * (3 - 2 * k), z = t - tR, b = z > 0 ? Math.exp(-z * 9) * Math.sin(z * 26) * .16 : 0; p = mix(p, bot, k * (2 - k) * .5 + h * .5).map((v, i) => v + d[i] * b); q = slerp(qh, q1, h); }
    return { p, q };
  };
  let at = null; const S = throwDice(vals, Object.assign({ max: 4.2, tries: 9 }, o, {
    make: (rnd) => { const f = path(.95 + rnd() * .12, Math.PI * 2 * (4.1 + rnd() * .4), rnd() < .5 ? 1 : -1); return { cup: Object.assign({ at: f, lid: tP + o.tip * .3 }, c) }; }, start: (rnd, i) => {
      if (o.rest) { const k = path(1, 14, 1)(0), r = o.rest[i], p = rot(k.q, ...r.p); return { p: p.map((v, j) => v + k.p[j]), q: mul(k.q, r.q), v: [0, 0, 0], w: [0, 0, 0], t0: 0 }; }
      const k = path(1, 14, 1)(o.enter[i]), p = rot(k.q, (rnd() - .5) * .5, c.h - .2, (rnd() - .5) * .5); return { p: p.map((v, j) => v + k.p[j]), q: mul(axis(rnd() - .5, rnd() - .5, rnd() - .5, rnd() * 6), axis(1, 0, 0, rnd() * 6)), v: [0, -9, 0], w: [(rnd() - .5) * 14, (rnd() - .5) * 8, (rnd() - .5) * 14], t0: o.enter[i] }; },
    keep: (x) => { at = x.cup.at; },
  }));
  const fix = S.fix.map((q) => (q[3] < 0 ? q.map((v) => -v) : q.slice())), turned = (i, t) => { const r = pose(S, i, t), h = o.rest ? smooth(o.g + o.sh * .12, o.g + o.sh * .75, t) : 1; if (h < 1) { const an = 2 * Math.acos(Math.min(1, fix[i][3])), s = Math.hypot(fix[i][0], fix[i][1], fix[i][2]); r.q = mul(mul(r.q, inv(fix[i])), s > 1e-6 ? axis(fix[i][0], fix[i][1], fix[i][2], an * h) : [0, 0, 0, 1]); } return r; };
  return Object.assign(S, { at, turned, dir: d, empty: Math.max(...S.out), tS, tP, tR, q1 });
}
