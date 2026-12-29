/* サイコロの物理(2026-12-29)。角の丸い立方体を、床・壁・ほかのサイコロにぶつけて 1/240 秒ずつ計算し、動きを全部先に作る。
 * ヨット・ルドー・ライアーズダイス・バックギャモンで共通。長さの単位はサイコロの 1 辺 = 1。
 *  - 出る目は規則(core)が決めている。止まった時に上になった面に、その目が来るように、目の付き方(向き)を最初から回しておく。途中で動きを曲げない
 *  - 同じ種(seed)なら同じ動き。斜めに止まった(壁・ほかのサイコロに寄りかかった)時は、種を変えて計算し直す */
const H = .5, R = .15, C = H - R, G = 190, DT = 1 / 240, I = 1 / 6, IV = 1 / I; // 半分の大きさ・角の丸み・重力・刻み・回りにくさ
export const STEP = 1 / 60;
export const rng = (s) => { let a = (s * 2654435761) >>> 0 || 1; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const qm = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const qn = (q) => { const l = Math.hypot(...q) || 1; q[0] /= l; q[1] /= l; q[2] /= l; q[3] /= l; return q; };
const rot = (q, x, y, z) => { const tx = 2 * (q[1] * z - q[2] * y), ty = 2 * (q[2] * x - q[0] * z), tz = 2 * (q[0] * y - q[1] * x); return [x + q[3] * tx + q[1] * tz - q[2] * ty, y + q[3] * ty + q[2] * tx - q[0] * tz, z + q[3] * tz + q[0] * ty - q[1] * tx]; };
const inv = (q) => [-q[0], -q[1], -q[2], q[3]];
export const axis = (x, y, z, a) => { const l = Math.hypot(x, y, z) || 1, s = Math.sin(a / 2) / l; return [x * s, y * s, z * s, Math.cos(a / 2)]; };
export const mul = qm;
const PTS = []; for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) PTS.push([x * C, y * C, z * C]);
const EDGE = []; for (const a of [-1, 1]) for (const b of [-1, 1]) EDGE.push([0, a * C, b * C], [a * C, 0, b * C], [a * C, b * C, 0]);
// 目の向き: 1 = +y(上)、6 = -y、2 = +z、5 = -z、3 = +x、4 = -x(向かい合う目の和は 7)
export const FACE = [null, [0, 1, 0], [0, 0, 1], [1, 0, 0], [-1, 0, 0], [0, 0, -1], [0, -1, 0]];
/** 目 v を真上に向ける回し方 */
export const up = (v) => [[0, 0, 0, 1], axis(1, 0, 0, -Math.PI / 2), axis(0, 0, 1, Math.PI / 2), axis(0, 0, 1, -Math.PI / 2), axis(1, 0, 0, Math.PI / 2), axis(1, 0, 0, Math.PI)][v - 1].slice();
/** どの面が上か: { v: 1〜6, y: 真上へのそろい方(1 = ぴったり) } */
export function top(q) { let v = 1, y = -2; for (let k = 1; k < 7; k++) { const n = rot(q, ...FACE[k]); if (n[1] > y) { y = n[1]; v = k; } } return { v, y }; }

/** 1 回計算する。o.dice = [{ p, q, v, w, t0(動き始める秒) }]、o.walls = [[法線 x, z, 距離]…] か { x: 半幅, z: 半奥行き }、o.round = 丸い盆の半径、o.wallH = 壁の高さ */
function run(o) {
  const walls = o.walls || (o.box ? [[1, 0, -o.box.x], [-1, 0, -o.box.x], [0, 1, -o.box.z], [0, -1, -o.box.z]] : []), B = o.dice.map((d) => ({ p: d.p.slice(), q: qn(d.q.slice()), v: d.v.slice(), w: d.w.slice(), t0: d.t0 || 0, still: 0, off: false })), e = o.bounce ?? .34, mu = o.grip ?? .42, F = [], hits = []; let last = B.map(() => -1);
  const push = (b, r, n, vn, pen, be, m, soft) => { // 点 r での当たり: 跳ね返り+こすれ
    const rn = [r[1] * n[2] - r[2] * n[1], r[2] * n[0] - r[0] * n[2], r[0] * n[1] - r[1] * n[0]], k = 1 + IV * (rn[0] ** 2 + rn[1] ** 2 + rn[2] ** 2), j = vn < 0 ? -(1 + (vn < -2.2 ? be : 0)) * vn / k : 0;
    if (j > 0) { add(b, r, n, j); const v = vel(b, r), d = v[0] * n[0] + v[1] * n[1] + v[2] * n[2], t = [v[0] - n[0] * d, v[1] - n[1] * d, v[2] - n[2] * d], l = Math.hypot(...t); if (l > 1e-5) { t[0] /= l; t[1] /= l; t[2] /= l; const rt = [r[1] * t[2] - r[2] * t[1], r[2] * t[0] - r[0] * t[2], r[0] * t[1] - r[1] * t[0]], kt = 1 + IV * (rt[0] ** 2 + rt[1] ** 2 + rt[2] ** 2); add(b, r, t, -Math.min(l / kt, m * j)); } }
    const c = Math.max(0, pen - .002) * soft; b.p[0] += n[0] * c; b.p[1] += n[1] * c; b.p[2] += n[2] * c; return j;
  };
  const vel = (b, r) => [b.v[0] + b.w[1] * r[2] - b.w[2] * r[1], b.v[1] + b.w[2] * r[0] - b.w[0] * r[2], b.v[2] + b.w[0] * r[1] - b.w[1] * r[0]];
  const add = (b, r, n, j) => { b.v[0] += n[0] * j; b.v[1] += n[1] * j; b.v[2] += n[2] * j; b.w[0] += IV * j * (r[1] * n[2] - r[2] * n[1]); b.w[1] += IV * j * (r[2] * n[0] - r[0] * n[2]); b.w[2] += IV * j * (r[0] * n[1] - r[1] * n[0]); };
  const hear = (i, t, k, kind) => { if (k > 1.1 && t - last[i] > .045) { last[i] = t; hits.push({ t, k: Math.min(1, k / 11), kind, i }); } };
  const snap = () => F.push(B.map((b) => [...b.p, ...b.q])); snap(); const max = o.max || 3.4, n = Math.round(max / DT); let end = 0;
  for (let s = 1; s <= n; s++) {
    const t = s * DT; let live = false;
    for (const b of B) { if (t < b.t0 || b.off) { live = live || !b.off; continue; } b.v[1] -= G * DT; const d = 1 - .35 * DT; b.v[0] *= d; b.v[2] *= d; b.w[0] *= d; b.w[1] *= d; b.w[2] *= d; b.p[0] += b.v[0] * DT; b.p[1] += b.v[1] * DT; b.p[2] += b.v[2] * DT; const w = b.w, q = b.q, g = [w[0] * DT / 2, w[1] * DT / 2, w[2] * DT / 2, 0], dq = qm(g, q); q[0] += dq[0]; q[1] += dq[1]; q[2] += dq[2]; q[3] += dq[3]; qn(q); }
    for (let it = 0; it < 2; it++) {
      B.forEach((b, i) => {
        if (t < b.t0 || b.off) return; const R0 = PTS.map((p) => rot(b.q, ...p));
        for (const r of R0) { const y = b.p[1] + r[1] - R; if (y < .004) { const c = [r[0], r[1] - R, r[2]], v = vel(b, c), j = push(b, c, [0, 1, 0], v[1], -y, e, mu, .5); hear(i, t, j, 'floor'); } }
        if (b.p[1] < (o.wallH || 9)) for (const [nx, nz, d] of walls) for (const r of R0) { const x = (b.p[0] + r[0]) * nx + (b.p[2] + r[2]) * nz - d - R; if (x < 0) { const c = [r[0] - nx * R, r[1], r[2] - nz * R], v = vel(b, c), j = push(b, c, [nx, 0, nz], v[0] * nx + v[2] * nz, -x, .42, .22, .5); hear(i, t, j, 'wall'); } }
        if (o.round) for (const r of R0) { const X = b.p[0] + r[0], Z = b.p[2] + r[2], l = Math.hypot(X, Z), x = o.round - l - R; if (x < 0) { const nx = -X / l, nz = -Z / l, c = [r[0] - nx * R, r[1], r[2] - nz * R], v = vel(b, c), j = push(b, c, [nx, 0, nz], v[0] * nx + v[2] * nz, -x, .4, .22, .5); hear(i, t, j, 'wall'); } }
      });
      for (let i = 0; i < B.length; i++) for (let k = 0; k < B.length; k++) {
        if (i === k) continue; const a = B[i], b = B[k]; if (t < a.t0 || t < b.t0 || (a.off && b.off)) continue; const dx = a.p[0] - b.p[0], dy = a.p[1] - b.p[1], dz = a.p[2] - b.p[2]; if (dx * dx + dy * dy + dz * dz > 2.6) continue; const iq = inv(b.q);
        for (const P of (k < i ? [...PTS, ...EDGE] : PTS)) { // a の角の玉と、b の丸い箱
          const r = rot(a.q, ...P), l = rot(iq, dx + r[0], dy + r[1], dz + r[2]), c = l.map((v) => Math.max(-C, Math.min(C, v))), d = [l[0] - c[0], l[1] - c[1], l[2] - c[2]]; let D = Math.hypot(...d), nl;
          if (D > R * 2) continue; if (D > 1e-6) nl = d.map((v) => v / D); else { let m = 0, best = 9; for (let q = 0; q < 3; q++) { const g = C - Math.abs(l[q]); if (g < best) { best = g; m = q; } } nl = [0, 0, 0]; nl[m] = Math.sign(l[m]) || 1; D = -best; }
          const N = rot(b.q, ...nl), pen = R * 2 - D, ra = [r[0] - N[0] * R, r[1] - N[1] * R, r[2] - N[2] * R], rb = [ra[0] + dx, ra[1] + dy, ra[2] + dz], va = vel(a, ra), vb = vel(b, rb), vn = (va[0] - vb[0]) * N[0] + (va[1] - vb[1]) * N[1] + (va[2] - vb[2]) * N[2];
          if (vn < 0) { const f = (q, w) => { const x = [q[1] * w[2] - q[2] * w[1], q[2] * w[0] - q[0] * w[2], q[0] * w[1] - q[1] * w[0]]; return 1 + IV * (x[0] ** 2 + x[1] ** 2 + x[2] ** 2); }, j = -(1 + (vn < -2.2 ? .4 : 0)) * vn / (f(ra, N) + f(rb, N)); add(a, ra, N, j); add(b, rb, N, -j); a.off = b.off = false; a.still = b.still = 0; hear(i, t, j * 1.4, 'dice'); }
          const cc = Math.max(0, pen - .002) * .25; for (let q = 0; q < 3; q++) { a.p[q] += N[q] * cc; b.p[q] -= N[q] * cc; }
        }
      }
    }
    for (const b of B) { if (t < b.t0 || b.off) continue; const m = Math.hypot(...b.v) + Math.hypot(...b.w) * .5, u = top(b.q), low = b.p[1] < H + .03; if (low && u.y > .985 && m < 3) { b.v[0] *= .93; b.v[2] *= .93; b.w[0] *= .86; b.w[1] *= .9; b.w[2] *= .86; } b.still = m < .9 && low && u.y > .995 ? b.still + 1 : 0; if (b.still > 8) { b.off = true; b.v = [0, 0, 0]; b.w = [0, 0, 0]; end = Math.max(end, t); } live = true; }
    if (s % 4 === 0) snap(); if (!live || B.every((b) => b.off)) break;
  }
  const ok = B.every((b) => b.off); return { F, hits, end, ok, B };
}
/** 目 vals で止まる動き。o.start(rnd, i) → { p, q, v, w, t0 }。返り値 { f: コマの列, dur: 秒, hits: 音の時刻, rest: 止まった姿 } */
export function throwDice(vals, o) {
  let r = null; for (let k = 0; k < 14; k++) { const rnd = rng((o.seed || 1) * 31 + k * 977), c = run(Object.assign({}, o, { dice: vals.map((_, i) => o.start(rnd, i)) })); if (c.ok && (!o.fit || o.fit(c.B))) { r = c; break; } if (!r || c.B.filter((b) => b.off).length > r.B.filter((b) => b.off).length) r = c; }
  // 止まった時に上の面へ、出る目が来るように付ける。最後の数コマで、まっすぐ(面が床に付く)に合わせる
  const fix = r.B.map((b, i) => { const t = top(b.q).v; return qm(inv(up(t)), up(vals[i])); }), n = r.F.length; const rest = r.B.map((b, i) => { const t = top(b.q), q = qm(b.q, inv(up(t.v))), y = 2 * Math.atan2(q[1], q[3]), Q = qm(axis(0, 1, 0, y), up(vals[i])); return { p: [b.p[0], H, b.p[2]], q: Q, yaw: y }; });
  const f = r.F.map((s, k) => s.map((d, i) => { let q = qm(d.slice(3), fix[i]); const g = Math.max(0, 1 - (n - 1 - k) / 5); let p = d.slice(0, 3); if (g > 0) { const Q = rest[i].q, s0 = q.reduce((a, v, j) => a + v * Q[j], 0) < 0 ? -1 : 1; q = qn(q.map((v, j) => v * s0 * (1 - g) + Q[j] * g)); p = p.map((v, j) => v * (1 - g) + rest[i].p[j] * g); } return { p, q }; }));
  return { f, dur: (n - 1) * STEP, hits: r.hits, rest, ok: r.ok };
}
/** 時刻 t(秒)の姿 */
export function pose(r, i, t) { const x = Math.max(0, Math.min(r.f.length - 1, t / STEP)), k = Math.min(r.f.length - 2, Math.floor(x)), u = x - k; if (r.f.length < 2) return r.f[0][i]; const a = r.f[k][i], b = r.f[k + 1][i], s = a.q.reduce((c, v, j) => c + v * b.q[j], 0) < 0 ? -1 : 1; return { p: a.p.map((v, j) => v + (b.p[j] - v) * u), q: qn(a.q.map((v, j) => v * (1 - u) + b.q[j] * s * u)) }; }
