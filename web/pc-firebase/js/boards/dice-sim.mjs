/* サイコロの物理(2026-12-29、2027-01-02 に作り直し)。角の丸い立方体を、床・壁・器・動くコップ・ほかのサイコロにぶつけて 1/240 秒ずつ計算し、動きを全部先に作る。
 * ヨット・ルドー・ライアーズダイス・チンチロリン・バックギャモンで共通。長さの単位はサイコロの 1 辺 = 1。
 *  - 出る目は規則(core)が決めている。止まった時に上になった面に、その目が来るように、目の付き方(向き)を最初から回しておく。途中で動きを曲げない・差し替えない
 *  - 同じ種(seed)なら同じ動き。斜めに止まった(壁・ほかのサイコロに寄りかかった)時は、種を変えて計算し直す
 *  - 数は全部、決まった大きさの配列に入れる(サイコロごとに小さい配列を作り捨てると、スマホで押した時に引っかかる) */
const H = .5, R = .15, C = H - R, DT = 1 / 240, IV = 6, NP = 20, HZ = 2; // 半分の大きさ・角の丸み・刻み・回りやすさ・当たりを見る点の数・何刻みごとに姿を残すか
export const STEP = HZ * DT;
const KD = .4, KW = .5; // コップの中で、サイコロ同士・壁との重なりを戻す割合
export const rng = (s) => { let a = (s * 2654435761) >>> 0 || 1; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const qm = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const qn = (q) => { const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1; q[0] /= l; q[1] /= l; q[2] /= l; q[3] /= l; return q; };
const rot = (q, x, y, z) => { const tx = 2 * (q[1] * z - q[2] * y), ty = 2 * (q[2] * x - q[0] * z), tz = 2 * (q[0] * y - q[1] * x); return [x + q[3] * tx + q[1] * tz - q[2] * ty, y + q[3] * ty + q[2] * tx - q[0] * tz, z + q[3] * tz + q[0] * ty - q[1] * tx]; };
const inv = (q) => [-q[0], -q[1], -q[2], q[3]];
export const axis = (x, y, z, a) => { const l = Math.hypot(x, y, z) || 1, s = Math.sin(a / 2) / l; return [x * s, y * s, z * s, Math.cos(a / 2)]; };
export const mul = qm, turn = rot, back = inv;
export const slerp = (a, b, u) => { let k = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]; const g = k < 0 ? -1 : 1; k = Math.min(1, k * g); const th = Math.acos(k); if (th < 1e-4) return b.slice(); const z = Math.sin(th), m = Math.sin((1 - u) * th) / z, n = Math.sin(u * th) / z * g; return a.map((v, i) => v * m + b[i] * n); };
// 角の玉 8 つと、辺の真ん中の玉 12
const LP = new Float64Array(NP * 3); { let k = 0; const put = (x, y, z) => { LP[k++] = x * C; LP[k++] = y * C; LP[k++] = z * C; }; for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) put(x, y, z); for (const a of [-1, 1]) for (const b of [-1, 1]) { put(0, a, b); put(a, 0, b); put(a, b, 0); } }
// 目の向き: 1 = +y(上)、6 = -y、2 = +z、5 = -z、3 = +x、4 = -x(向かい合う目の和は 7)
export const FACE = [null, [0, 1, 0], [0, 0, 1], [1, 0, 0], [-1, 0, 0], [0, 0, -1], [0, -1, 0]];
/** 目 v を真上に向ける回し方 */
export const up = (v) => [[0, 0, 0, 1], axis(1, 0, 0, -Math.PI / 2), axis(0, 0, 1, Math.PI / 2), axis(0, 0, 1, -Math.PI / 2), axis(1, 0, 0, Math.PI / 2), axis(1, 0, 0, Math.PI)][v - 1].slice();
/** どの面が上か: { v: 1〜6, y: 真上へのそろい方(1 = ぴったり) } */
export function top(q) { let v = 1, y = -2; for (let k = 1; k < 7; k++) { const n = rot(q, ...FACE[k]); if (n[1] > y) { y = n[1]; v = k; } } return { v, y }; }
const mat = (q0, q1, q2, q3, M, a) => { const xx = q0 * q0, yy = q1 * q1, zz = q2 * q2, xy = q0 * q1, xz = q0 * q2, yz = q1 * q2, wx = q3 * q0, wy = q3 * q1, wz = q3 * q2; M[a] = 1 - 2 * (yy + zz); M[a + 1] = 2 * (xy - wz); M[a + 2] = 2 * (xz + wy); M[a + 3] = 2 * (xy + wz); M[a + 4] = 1 - 2 * (xx + zz); M[a + 5] = 2 * (yz - wx); M[a + 6] = 2 * (xz - wy); M[a + 7] = 2 * (yz + wx); M[a + 8] = 1 - 2 * (xx + yy); };

/** 1 回計算する。
 *  o.dice = [{ p, q, v, w, t0(動き始める秒), sleep(当たるまで置いてある) }]、o.g = 重力、o.walls = [[法線 x, z, 距離]…] か o.box = { x: 半幅, z: 半奥行き }、o.round = 丸い盆の半径、o.wallH = 壁の高さ、o.posts = [{ x, z, r, h }](置いてある丸い物。駒の山など)
 *  o.cup = 動くコップ { at(t) → { p, q }(底の真ん中と向き), r0・r1 = 内側の半径(底・口), y0 = 内側の底の高さ, h = 口の高さ, lid = ふたを開ける秒 | shut = ふたを閉める秒(外から入れる時) }。中のサイコロは、口から出るまでコップの内側だけに当たる。out[i] = 口から出た秒、入った秒
 *  o.cup.over = 伏せたコップ(口が下)。中のサイコロは床とコップの内側に当たり、o.cup.free 秒(ふちがサイコロの上へ出た時)からはコップに当たらない
 *  o.cup.free は、伏せていないコップでも使える: その秒に、コップが一度に無くなる(握った手を開く。形だけの入れ物で、絵には出さない)
 *  o.drive(i, t, x, y, z) → [vx, vy, vz, 浮かせるか] か null: 手で押している間の、進ませたい速さ(床をすべらせる・つまんで運ぶ)
 *  o.flat = 床の上をすべるだけ(押されても転がらない。上の目は変わらない)、o.least = この秒までは、全部止まっていても計算を続ける */
function run(o) {
  const n = o.dice.length, g0 = o.g ?? 190, P = new Float64Array(n * 3), V = new Float64Array(n * 3), W = new Float64Array(n * 3), Q = new Float64Array(n * 4), M = new Float64Array(n * 9), X = new Float64Array(n * NP * 3), T0 = new Float64Array(n), still = new Int32Array(n), off = new Uint8Array(n), inn = new Uint8Array(n), last = new Float64Array(n).fill(-1), fresh = new Uint8Array(n).fill(1);
  const c = o.cup, over = !!(c && c.over), scoop = !!(c && c.shut != null), walls = o.walls || (o.box ? [[1, 0, -o.box.x], [-1, 0, -o.box.x], [0, 1, -o.box.z], [0, -1, -o.box.z]] : []), posts = o.posts || [], e = o.bounce ?? .34, mu = o.grip ?? .42, F = [], hits = [], out = Array.from({ length: n }, () => (c ? 1e9 : 0)), w = o.bowl, wallH = o.wallH || 9;
  o.dice.forEach((d, i) => { const q = qn(d.q.slice()); for (let k = 0; k < 3; k++) { P[i * 3 + k] = d.p[k]; V[i * 3 + k] = d.v ? d.v[k] : 0; W[i * 3 + k] = d.w ? d.w[k] : 0; } for (let k = 0; k < 4; k++) Q[i * 4 + k] = q[k]; T0[i] = d.t0 || 0; off[i] = d.sleep ? 1 : 0; inn[i] = c && !scoop ? 1 : 0; });
  const hear = (i, t, k, kind) => { if (k > 1.1 && t - last[i] > .045) { last[i] = t; hits.push({ t, k: Math.min(1, k / 11), kind, i, x: P[i * 3] }); } };
  // 点 r での当たり: 跳ね返り+こすれ。n = 面の向き、pen = めり込み、u = 面の速さ。返り値 = 当たりの強さ
  const push = (i, rx, ry, rz, nx, ny, nz, pen, be, m, soft, ux, uy, uz) => {
    const a = i * 3; let vx = V[a] + W[a + 1] * rz - W[a + 2] * ry - ux, vy = V[a + 1] + W[a + 2] * rx - W[a] * rz - uy, vz = V[a + 2] + W[a] * ry - W[a + 1] * rx - uz, vn = vx * nx + vy * ny + vz * nz, j = 0;
    if (vn < 0) {
      const cx = ry * nz - rz * ny, cy = rz * nx - rx * nz, cz = rx * ny - ry * nx; j = -(1 + (vn < -2.2 ? be : 0)) * vn / (1 + IV * (cx * cx + cy * cy + cz * cz)); const jw = IV * j;
      V[a] += nx * j; V[a + 1] += ny * j; V[a + 2] += nz * j; W[a] += jw * cx; W[a + 1] += jw * cy; W[a + 2] += jw * cz;
      vx = V[a] + W[a + 1] * rz - W[a + 2] * ry - ux; vy = V[a + 1] + W[a + 2] * rx - W[a] * rz - uy; vz = V[a + 2] + W[a] * ry - W[a + 1] * rx - uz; vn = vx * nx + vy * ny + vz * nz; let tx = vx - nx * vn, ty = vy - ny * vn, tz = vz - nz * vn; const l = Math.sqrt(tx * tx + ty * ty + tz * tz);
      if (l > 1e-5) { tx /= l; ty /= l; tz /= l; const ex = ry * tz - rz * ty, ey = rz * tx - rx * tz, ez = rx * ty - ry * tx, jt = -Math.min(l / (1 + IV * (ex * ex + ey * ey + ez * ez)), m * j), jx = IV * jt; V[a] += tx * jt; V[a + 1] += ty * jt; V[a + 2] += tz * jt; W[a] += jx * ex; W[a + 1] += jx * ey; W[a + 2] += jx * ez; }
    }
    if (pen > .002) { const s = (pen - .002) * soft; P[a] += nx * s; P[a + 1] += ny * s; P[a + 2] += nz * s; } return j;
  };
  const K0 = { p: [0, 0, 0], m: new Float64Array(9) }, K1 = { p: [0, 0, 0], m: new Float64Array(9) }, cupAt = (t) => { K0.p = K1.p; K0.m.set(K1.m); const k = c.at(t), q = k.q; K1.p = k.p; mat(q[0], q[1], q[2], q[3], K1.m, 0); };
  if (c) { cupAt(0); cupAt(0); }
  const sl = c ? (c.r1 - c.r0) / (c.h - c.y0) : 0, nl = Math.hypot(1, sl);
  /** コップの内側の面(コップから見た点 L、向き N)に当てる。面の速さは、1 刻み前の姿との差 */
  const cupHit = (i, t, rx, ry, rz, lx, ly, lz, ax, ay, az, pen, be, m) => { const A = K1.m, B = K0.m, nx = A[0] * ax + A[1] * ay + A[2] * az, ny = A[3] * ax + A[4] * ay + A[5] * az, nz = A[6] * ax + A[7] * ay + A[8] * az; hear(i, t, push(i, rx - nx * R, ry - ny * R, rz - nz * R, nx, ny, nz, pen, be, m, KW, (K1.p[0] - K0.p[0] + (A[0] - B[0]) * lx + (A[1] - B[1]) * ly + (A[2] - B[2]) * lz) / DT, (K1.p[1] - K0.p[1] + (A[3] - B[3]) * lx + (A[4] - B[4]) * ly + (A[5] - B[5]) * lz) / DT, (K1.p[2] - K0.p[2] + (A[6] - B[6]) * lx + (A[7] - B[7]) * ly + (A[8] - B[8]) * lz) / DT), 'cup'); };
  const floorHit = (i, t, rx, ry, rz) => { const y = P[i * 3 + 1] + ry - R; if (y < .004) hear(i, t, push(i, rx, ry - R, rz, 0, 1, 0, -y, e, mu, .5, 0, 0, 0), 'floor'); };
  const inCup = (i, t, shut) => { // コップの底・側面(口へ向けて広い)・ふた
    const a = i * 3, k = i * NP * 3, A = K1.m;
    for (let m = 0; m < 24; m += 3) {
      const rx = X[k + m], ry = X[k + m + 1], rz = X[k + m + 2], dx = P[a] + rx - K1.p[0], dy = P[a + 1] + ry - K1.p[1], dz = P[a + 2] + rz - K1.p[2], lx = A[0] * dx + A[3] * dy + A[6] * dz, ly = A[1] * dx + A[4] * dy + A[7] * dz, lz = A[2] * dx + A[5] * dy + A[8] * dz, y = ly - R - c.y0, d = Math.sqrt(lx * lx + lz * lz) || 1e-6;
      if (y < 0) cupHit(i, t, rx, ry, rz, lx, ly, lz, 0, 1, 0, -y, .22, .35); else if (ly < c.h + .1) { const gp = (c.r0 + (ly - c.y0) * sl - d) / nl - R; if (gp < 0) cupHit(i, t, rx, ry, rz, lx, ly, lz, -lx / d / nl, sl / nl, -lz / d / nl, -gp, .3, .18); } else if (scoop) floorHit(i, t, rx, ry, rz);
      if (shut && ly > c.h - R) cupHit(i, t, rx, ry, rz, lx, ly, lz, 0, -1, 0, ly - c.h + R, .1, .1);
    }
  };
  /** コップから見た、サイコロの真ん中の高さと、軸からの離れ */
  const local = (i) => { const a = i * 3, A = K1.m, dx = P[a] - K1.p[0], dy = P[a + 1] - K1.p[1], dz = P[a + 2] - K1.p[2], lx = A[0] * dx + A[3] * dy + A[6] * dz, lz = A[2] * dx + A[5] * dy + A[8] * dz; return [A[1] * dx + A[4] * dy + A[7] * dz, Math.sqrt(lx * lx + lz * lz)]; };
  // 置いてある茶碗(o.bowl): 内側の底と斜面・口の丸いふち・外側。f(r) = 内側の高さと傾き、top = 口の高さ、R = 口の輪の半径、th = ふちの太さの半分、ro(y) = 外側の半径
  const bowlHit = (i, t, rx, ry, rz, nx, ny, nz, pen, be, m) => hear(i, t, push(i, rx - nx * R, ry - ny * R, rz - nz * R, nx, ny, nz, pen, be, m, .5, 0, 0, 0), 'bowl');
  const inBowl = (i, t) => { const a = i * 3, k = i * NP * 3, pd = Math.sqrt(P[a] * P[a] + P[a + 2] * P[a + 2]), ins = pd < w.R && P[a + 1] > w.f(pd)[0] - .5; /* 内側にいるか、外側(ふちの張り出しの下も)にいるかは、真ん中で決める。角ごとに決めると、壁をまたいで食い込む */ for (let m = 0; m < 24; m += 3) { const rx = X[k + m], ry = X[k + m + 1], rz = X[k + m + 2], x = P[a] + rx, y = P[a + 1] + ry, z = P[a + 2] + rz, d = Math.sqrt(x * x + z * z) || 1e-6, ax = x / d, az = z / d; if (d > w.R + 1.2 || y > w.top + .8) continue;
    const q = d - w.R, h = y - w.top + w.th, l = Math.sqrt(q * q + h * h) || 1e-6; if (h > 0) { if (l < w.th + R) bowlHit(i, t, rx, ry, rz, ax * q / l, h / l, az * q / l, w.th + R - l, .42, .22); continue; }
    if (ins) { const [fy, s] = w.f(d), u = Math.sqrt(1 + s * s), gp = (y - fy) / u - R; if (gp < 0) bowlHit(i, t, rx, ry, rz, -ax * s / u, 1 / u, -az * s / u, -gp, .4, w.mu); } else { const gp = d - w.ro(y) - R; if (gp < 0) bowlHit(i, t, rx, ry, rz, ax, 0, az, -gp, .35, .25); } } };
  const open = (i, t) => { // 床・壁・丸い盆・置いてある丸い物
    const a = i * 3, k = i * NP * 3; for (let m = 0; m < 24; m += 3) floorHit(i, t, X[k + m], X[k + m + 1], X[k + m + 2]);
    if (P[a + 1] < wallH) for (const q of walls) { if (P[a] * q[0] + P[a + 2] * q[1] - q[2] > 1) continue; for (let m = 0; m < 24; m += 3) { const rx = X[k + m], rz = X[k + m + 2], x = (P[a] + rx) * q[0] + (P[a + 2] + rz) * q[1] - q[2] - R; if (x < 0) hear(i, t, push(i, rx - q[0] * R, X[k + m + 1], rz - q[1] * R, q[0], 0, q[1], -x, .42, .22, .5, 0, 0, 0), 'wall'); } }
    if (o.round && Math.hypot(P[a], P[a + 2]) > o.round - 1) for (let m = 0; m < 24; m += 3) { const rx = X[k + m], rz = X[k + m + 2], x = P[a] + rx, z = P[a + 2] + rz, l = Math.sqrt(x * x + z * z), q = o.round - l - R; if (q < 0) { const nx = -x / l, nz = -z / l; hear(i, t, push(i, rx - nx * R, X[k + m + 1], rz - nz * R, nx, 0, nz, -q, .4, .22, .5, 0, 0, 0), 'wall'); } }
    for (const q of posts) { const ox = P[a] - q.x, oz = P[a + 2] - q.z; if (ox * ox + oz * oz > (q.r + .9) * (q.r + .9) || P[a + 1] > q.h + .9) continue; for (let m = 0; m < 24; m += 3) { const rx = X[k + m], ry = X[k + m + 1], rz = X[k + m + 2], x = ox + rx, z = oz + rz, d = Math.sqrt(x * x + z * z) || 1e-6, s = q.r + R - d, h = q.h + R - P[a + 1] - ry; if (s <= 0 || h <= 0) continue; if (h < s) hear(i, t, push(i, rx, ry - R, rz, 0, 1, 0, h, .4, .3, .5, 0, 0, 0), 'post'); else { const nx = x / d, nz = z / d; hear(i, t, push(i, rx - nx * R, ry, rz - nz * R, nx, 0, nz, s, .38, .25, .5, 0, 0, 0), 'post'); } } }
  };
  const pair = (i, k, t, M0) => { // i の角の玉と、k の丸い箱
    const a = i * 3, b = k * 3, B = k * 9, xa = i * NP * 3, dx = P[a] - P[b], dy = P[a + 1] - P[b + 1], dz = P[a + 2] - P[b + 2]; if (dx * dx + dy * dy + dz * dz > 2.6) return;
    for (let m = 0; m < M0; m++) {
      const rx = X[xa + m * 3], ry = X[xa + m * 3 + 1], rz = X[xa + m * 3 + 2], gx = dx + rx, gy = dy + ry, gz = dz + rz; if (gx * gx + gy * gy + gz * gz > .83) continue;
      const lx = M[B] * gx + M[B + 3] * gy + M[B + 6] * gz, ly = M[B + 1] * gx + M[B + 4] * gy + M[B + 7] * gz, lz = M[B + 2] * gx + M[B + 5] * gy + M[B + 8] * gz, cx = lx > C ? C : lx < -C ? -C : lx, cy = ly > C ? C : ly < -C ? -C : ly, cz = lz > C ? C : lz < -C ? -C : lz; let ex = lx - cx, ey = ly - cy, ez = lz - cz, D = Math.sqrt(ex * ex + ey * ey + ez * ez); if (D > R * 2) continue;
      if (D > 1e-6) { ex /= D; ey /= D; ez /= D; } else { const p = C - Math.abs(lx), q = C - Math.abs(ly), s = C - Math.abs(lz); ex = ey = ez = 0; if (p <= q && p <= s) { ex = lx < 0 ? -1 : 1; D = -p; } else if (q <= s) { ey = ly < 0 ? -1 : 1; D = -q; } else { ez = lz < 0 ? -1 : 1; D = -s; } }
      const nx = M[B] * ex + M[B + 1] * ey + M[B + 2] * ez, ny = M[B + 3] * ex + M[B + 4] * ey + M[B + 5] * ez, nz = M[B + 6] * ex + M[B + 7] * ey + M[B + 8] * ez, pen = R * 2 - D, ax = rx - nx * R, ay = ry - ny * R, az = rz - nz * R, bx = ax + dx, by = ay + dy, bz = az + dz;
      const vn = (V[a] + W[a + 1] * az - W[a + 2] * ay - V[b] - W[b + 1] * bz + W[b + 2] * by) * nx + (V[a + 1] + W[a + 2] * ax - W[a] * az - V[b + 1] - W[b + 2] * bx + W[b] * bz) * ny + (V[a + 2] + W[a] * ay - W[a + 1] * ax - V[b + 2] - W[b] * by + W[b + 1] * bx) * nz;
      if (vn < 0) { const px = ay * nz - az * ny, py = az * nx - ax * nz, pz = ax * ny - ay * nx, qx = by * nz - bz * ny, qy = bz * nx - bx * nz, qz = bx * ny - by * nx, j = -(1 + (vn < -2.2 ? .4 : 0)) * vn / (2 + IV * (px * px + py * py + pz * pz + qx * qx + qy * qy + qz * qz)), jw = IV * j; V[a] += nx * j; V[a + 1] += ny * j; V[a + 2] += nz * j; W[a] += jw * px; W[a + 1] += jw * py; W[a + 2] += jw * pz; V[b] -= nx * j; V[b + 1] -= ny * j; V[b + 2] -= nz * j; W[b] -= jw * qx; W[b + 1] -= jw * qy; W[b + 2] -= jw * qz; off[i] = off[k] = 0; still[i] = still[k] = 0; hear(i, t, j * 1.4, 'dice'); }
      if (pen > .002) { const s = (pen - .002) * (inn[i] && inn[k] ? KD : .25); P[a] += nx * s; P[a + 1] += ny * s; P[a + 2] += nz * s; P[b] -= nx * s; P[b + 1] -= ny * s; P[b + 2] -= nz * s; }
    }
  };
  const snap = () => { const f = new Float64Array(n * 7); for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) f[i * 7 + k] = P[i * 3 + k]; for (let k = 0; k < 4; k++) f[i * 7 + 3 + k] = Q[i * 4 + k]; } F.push(f); }; snap();
  const max = o.max || 3.4, N = Math.round(max / DT); let end = 0;
  for (let s = 1; s <= N; s++) {
    const t = s * DT; let live = false, held = false; if (c) cupAt(t); const shut = c && !over ? (scoop ? t >= c.shut : t < c.lid) : false;
    for (let i = 0; i < n; i++) { const a = i * 3, b = i * 4; if (t < T0[i]) { live = true; continue; }
      if (o.drive && !inn[i]) { const d = o.drive(i, t, P[a], P[a + 1], P[a + 2]); if (d) { off[i] = 0; still[i] = 0; const A = (o.force ?? 420) * DT; for (let k = 0; k < 3; k++) { W[a + k] *= .94; if (k === 1 && !d[3]) continue; const q = d[k] - V[a + k]; V[a + k] += Math.max(-A, Math.min(A, q)); } if (d[3]) V[a + 1] += g0 * DT; } }
      if (off[i]) { live = live || scoop; continue; } V[a + 1] -= g0 * DT; const d = 1 - .35 * DT; V[a] *= d; V[a + 2] *= d; W[a] *= d; W[a + 1] *= d; W[a + 2] *= d; P[a] += V[a] * DT; P[a + 1] += V[a + 1] * DT; P[a + 2] += V[a + 2] * DT;
      const hx = W[a] * DT / 2, hy = W[a + 1] * DT / 2, hz = W[a + 2] * DT / 2, q0 = Q[b], q1 = Q[b + 1], q2 = Q[b + 2], q3 = Q[b + 3]; let x = q0 + hx * q3 + hy * q2 - hz * q1, y = q1 - hx * q2 + hy * q3 + hz * q0, z = q2 + hx * q1 - hy * q0 + hz * q3, u = q3 - hx * q0 - hy * q1 - hz * q2; const l = 1 / Math.sqrt(x * x + y * y + z * z + u * u); Q[b] = x * l; Q[b + 1] = y * l; Q[b + 2] = z * l; Q[b + 3] = u * l; fresh[i] = 1; }
    for (let i = 0; i < n; i++) if (fresh[i]) { fresh[i] = 0; const b = i * 4, a = i * 9, k = i * NP * 3; mat(Q[b], Q[b + 1], Q[b + 2], Q[b + 3], M, a); for (let m = 0; m < NP * 3; m += 3) { const x = LP[m], y = LP[m + 1], z = LP[m + 2]; X[k + m] = M[a] * x + M[a + 1] * y + M[a + 2] * z; X[k + m + 1] = M[a + 3] * x + M[a + 4] * y + M[a + 5] * z; X[k + m + 2] = M[a + 6] * x + M[a + 7] * y + M[a + 8] * z; } }
    for (let i = 0; i < n; i++) if (inn[i]) held = true;
    for (let it = 0, L = held ? 4 : 2; it < L; it++) {
      for (let i = 0; i < n; i++) { if (t < T0[i] || off[i]) continue; if (inn[i]) { inCup(i, t, shut); if (over) { const k = i * NP * 3; for (let m = 0; m < 24; m += 3) floorHit(i, t, X[k + m], X[k + m + 1], X[k + m + 2]); } if (c.free != null && t >= c.free) { inn[i] = 0; out[i] = t; } else if (!over && !scoop && !shut && it === 0) { const m = local(i); if (m[0] > c.h + .1) { inn[i] = 0; out[i] = t; } } continue; }
        if (scoop && it === 0) { const m = local(i); if (m[0] < c.h - .05 && m[0] > 0 && m[1] < c.r1) { inn[i] = 1; out[i] = t; inCup(i, t, shut); continue; } }
        if (w) inBowl(i, t); open(i, t); }
      for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) { if (i === k || t < T0[i] || t < T0[k] || (off[i] && off[k])) continue; pair(i, k, t, k < i ? NP : 8); }
    }
    if (o.flat) for (let i = 0; i < n; i++) { const a = i * 3; V[a + 1] = W[a] = W[a + 2] = 0; P[a + 1] = H; }
    for (let i = 0; i < n; i++) { if (t < T0[i] || off[i]) continue; const a = i * 3, b = i * 9, sp = Math.sqrt(V[a] * V[a] + V[a + 1] * V[a + 1] + V[a + 2] * V[a + 2]) + Math.sqrt(W[a] * W[a] + W[a + 1] * W[a + 1] + W[a + 2] * W[a + 2]) * .5, u = Math.max(Math.abs(M[b + 3]), Math.abs(M[b + 4]), Math.abs(M[b + 5])), gy = w && Math.hypot(P[a], P[a + 2]) < w.R ? w.y0 : 0, low = P[a + 1] < gy + H + (gy ? .16 : .03);
      if (low && u > (gy ? .955 : .985) && sp < 3) { V[a] *= .93; V[a + 2] *= .93; W[a] *= .86; W[a + 1] *= .9; W[a + 2] *= .86; } still[i] = sp < .9 && low && u > (gy ? .965 : .995) ? still[i] + 1 : 0; if (still[i] > 8 && !scoop && !inn[i]) { off[i] = 1; for (let k = 0; k < 3; k++) V[a + k] = W[a + k] = 0; end = Math.max(end, t); } live = true; }
    if (s % HZ === 0) snap(); if ((!live || (!scoop && off.every((x) => x))) && t >= (o.least || 0)) break; if (o.until && o.until(t, inn, out)) break;
  }
  const B = o.dice.map((_, i) => ({ p: [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], q: [Q[i * 4], Q[i * 4 + 1], Q[i * 4 + 2], Q[i * 4 + 3]], v: [V[i * 3], V[i * 3 + 1], V[i * 3 + 2]], w: [W[i * 3], W[i * 3 + 1], W[i * 3 + 2]], off: !!off[i], in: !!inn[i] }));
  return { F, hits, end, B, out, ok: B.every((b) => b.off && !b.in) };
}
/** 目 vals で止まる動き。o.start(rnd, i) → { p, q, v, w, t0 }。返り値 { f: コマの列, dur: 秒, hits: 音の時刻, rest: 止まった姿 }
 *  o.prefer[i] = 始まりに見せたい向き(いま盤にある姿): 上の目が同じになる 4 通りの付け方から、それに一番近い物を選ぶ(拾う時に回す量が少なくて済む)
 *  o.deal(止まった姿) → 目の並び: どのサイコロにどの目を付けるかを、止まった場所を見て決める時 */
export function throwDice(vals, o) {
  let r = null; for (let k = 0; k < (o.tries || 14); k++) { const rnd = rng((o.seed || 1) * 31 + k * 977), x = Object.assign({}, o, o.make ? o.make(rnd, k) : null), c = run(Object.assign(x, { dice: vals.map((_, i) => o.start(rnd, i)) })); c.x = x; if (c.ok && (!o.fit || o.fit(c.B, c.end, c))) { r = c; r.good = true; break; } const s = c.B.filter((b) => b.off).length; if (!r || s > r.s) { r = c; r.s = s; } }
  if (o.keep) o.keep(r.x); if (o.deal) vals = o.deal(r.B);
  // 止まった時に上の面へ、出る目が来るように付ける。最後の数コマで、まっすぐ(面が床に付く)に合わせる
  const fix = r.B.map((b, i) => { const t = inv(up(top(b.q).v)), v = up(vals[i]), w = o.prefer && o.prefer[i]; if (!w) return qm(t, v); let m = null, k = -1; const a = r.F[0].subarray(i * 7 + 3, i * 7 + 7); for (let j = 0; j < 4; j++) { const f = qm(qm(t, axis(0, 1, 0, j * Math.PI / 2)), v), q = qm(a, f), d = Math.abs(q[0] * w[0] + q[1] * w[1] + q[2] * w[2] + q[3] * w[3]); if (d > k + 1e-6) { k = d; m = f; } } return m; }), n = r.F.length; const rest = r.B.map((b, i) => { if (o.bowl) return { p: b.p.slice(), q: qn(qm(b.q, fix[i])), yaw: 0 }; const q = qm(qm(b.q, fix[i]), inv(up(vals[i]))), y = 2 * Math.atan2(q[1], q[3]), Q = qm(axis(0, 1, 0, y), up(vals[i])); return { p: [b.p[0], H, b.p[2]], q: Q, yaw: y }; });
  const f = r.F.map((s, k) => vals.map((_, i) => { const d = s.subarray(i * 7, i * 7 + 7); let q = qm([d[3], d[4], d[5], d[6]], fix[i]); const g = Math.max(0, 1 - (n - 1 - k) * STEP / .084); let p = [d[0], d[1], d[2]]; if (g > 0) { const Q = rest[i].q, s0 = q[0] * Q[0] + q[1] * Q[1] + q[2] * Q[2] + q[3] * Q[3] < 0 ? -1 : 1; q = qn(q.map((v, j) => v * s0 * (1 - g) + Q[j] * g)); p = p.map((v, j) => v * (1 - g) + rest[i].p[j] * g); } return { p, q }; }));
  return { f, fix, out: r.out, dur: (n - 1) * STEP, hits: r.hits, rest, vals, ok: r.ok, good: !!r.good };
}
const plain = (r, n) => r.F.map((s) => Array.from({ length: n }, (_, i) => ({ p: [s[i * 7], s[i * 7 + 1], s[i * 7 + 2]], q: [s[i * 7 + 3], s[i * 7 + 4], s[i * 7 + 5], s[i * 7 + 6]] })));
/** コップの中で落ち着くまで。start = 初めの姿、max = 計算する秒。返り値 = 途中の姿 f(向きは付け替えない)と、終わりの姿 */
export function settle(n, o) { const rnd = rng((o.seed || 1) * 31), r = run(Object.assign({ max: 1.6 }, o, { dice: Array.from({ length: n }, (_, i) => o.start(rnd, i)) })), f = plain(r, n); return { f, dur: (f.length - 1) * STEP, hits: r.hits, end: f[f.length - 1], B: r.B, out: r.out }; }
/** 時刻 t(秒)の姿 */
export function pose(r, i, t) { const x = Math.max(0, Math.min(r.f.length - 1, t / STEP)), k = Math.min(r.f.length - 2, Math.floor(x)), u = x - k; if (r.f.length < 2) return r.f[0][i]; const a = r.f[k][i], b = r.f[k + 1][i], s = a.q[0] * b.q[0] + a.q[1] * b.q[1] + a.q[2] * b.q[2] + a.q[3] * b.q[3] < 0 ? -1 : 1; return { p: a.p.map((v, j) => v + (b.p[j] - v) * u), q: qn(a.q.map((v, j) => v * (1 - u) + b.q[j] * s * u)) }; }

// ------------------------------------------------------------ 手で持ったコップ
const sm = (a, b, x) => { const u = Math.max(0, Math.min(1, (x - a) / (b - a))); return u * u * (3 - 2 * u); }, mix = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u], unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
/** 口を d の向きへ向ける回し方(軸のまわりには回さない) */
export const aim = (d) => { const u = unit(d), l = Math.hypot(u[0], u[2]); return l < 1e-6 ? [0, 0, 0, 1] : axis(u[2] / l, 0, -u[0] / l, Math.acos(Math.max(-1, Math.min(1, u[1])))); };
const mid = (k, h) => { const c = rot(k.q, 0, h / 2, 0); return [k.p[0] + c[0], k.p[1] + c[1], k.p[2] + c[2]]; }, foot = (c, q, h) => { const r = rot(q, 0, h / 2, 0); return [c[0] - r[0], c[1] - r[1], c[2] - r[2]]; };
/** コップを、a の姿から b の姿へ手で動かす。持ち上げが先、横が後、置く時は真上から。top = 途中の高さ */
export function carryCup(a, b, h, sec, top = 1) { const A = mid(a, h), B = mid(b, h), Y = Math.max(A[1], B[1]) + top; return (t) => { const u = Math.max(0, Math.min(1, t / sec)), q = slerp(a.q, b.q, sm(.1, .86, u)), s = sm(.08, .9, u), y = u < .5 ? A[1] + (Y - A[1]) * sm(0, .5, u) : B[1] + (Y - B[1]) * (1 - Math.pow(sm(.42, 1, u), 1.15)); return { p: foot([A[0] + (B[0] - A[0]) * s, y, A[2] + (B[2] - A[2]) * s], q, h), q }; }; }
/** 寝かせたコップへ、盤の上のサイコロを手で掃き込む。
 *  o = { cup, from = いまのコップの姿, lie = { m: 口の真ん中の床の場所 [x, z], d: 口の向き [x, z] }, down = コップが寝る秒, way[i] = 先に通る所の列(台のくぼみから持ち上げる時) }。返り値 = 途中の姿・音・全部入った秒・その時の姿と速さ。入らなければ ok = false */
export function scoop(dice, o) {
  const c = o.cup, ro = c.r1 + .2, rb = (c.rb ?? c.r0 + .2), be = Math.atan2(ro - rb, c.h), dl = unit([o.lie.d[0], 0, o.lie.d[1]]), u = [dl[0] * Math.cos(be), Math.sin(be), dl[2] * Math.cos(be)], ql = aim(u), lie = { p: [o.lie.m[0] - u[0] * c.h, rb * Math.cos(be), o.lie.m[1] - u[2] * c.h], q: ql }, down = o.down ?? .27, go = carryCup(o.from, lie, c.h, down, o.top ?? .5), px = -dl[2], pz = dl[0], n = dice.length;
  let best = null; for (let k = 0; k < (o.tries || 8); k++) {
    const rnd = rng((o.seed || 1) * 53 + k * 331), d = dice.map((s, i) => { const ps = [s.p, ...((o.way && o.way[i]) || [])], l = ps.slice(1).reduce((a, q, j) => a + Math.hypot(q[0] - ps[j][0], q[1] - ps[j][1], q[2] - ps[j][2]), 0), e = ps[ps.length - 1], W = [o.lie.m[0] + dl[0] * 1.2, o.lie.m[1] + dl[2] * 1.2]; return { i, l: l + Math.hypot(e[0] - W[0], e[2] - W[1]), side: (e[0] - o.lie.m[0]) * px + (e[2] - o.lie.m[1]) * pz }; }).sort((a, b) => a.l - b.l), t1 = new Float64Array(n), eo = new Float64Array(n), st = new Int32Array(n), vm = (o.v ?? 19) * (1 - k * .05);
    d.forEach((s, j) => { const arr = down + .02 + j * ((o.gap ?? .05) + k * .012); t1[s.i] = Math.max(.03 + rnd() * .03, arr - s.l / vm - .05 - ((o.way && o.way[s.i]) || []).length * .05); eo[s.i] = n === 1 ? 0 : (s.side > 0 ? .6 : -.6) * (j % 3 === 2 ? .2 : 1) + (rnd() - .5) * .12; });
    const drive = (i, t, x, y, z) => { if (t < t1[i]) return null; const w = (o.way && o.way[i]) || []; if (st[i] < w.length) { const g = w[st[i]], dx = g[0] - x, dy = g[1] - y, dz = g[2] - z, D = Math.hypot(dx, dy, dz); if (D < .7) { st[i]++; } else { const v = Math.min(vm, D * 18 + 9) / D; return [dx * v, dy * v, dz * v, 1]; } }
      const rx = x - o.lie.m[0], rz = z - o.lie.m[1], s = rx * dl[0] + rz * dl[2], l = rx * px + rz * pz; if (st[i] === w.length) { const gx = o.lie.m[0] + dl[0] * 1.2 + px * eo[i] - x, gz = o.lie.m[1] + dl[2] * 1.2 + pz * eo[i] - z, D = Math.hypot(gx, gz) || 1e-6; if (t > down - .03 && (D < .4 || (s < 1.45 && s > .55 && Math.abs(l - eo[i]) < .5))) st[i]++; else { const v = Math.min(vm, Math.max(0, D - (t < down - .03 ? .35 : 0)) * 15 + (t < down - .03 ? 0 : 3)) / D; return [gx * v, 0, gz * v, 0]; } }
      const v = -13, q = (eo[i] * .8 - l) * 9, ty = H + .3 * Math.max(0, Math.min(1, (1.35 - s) / .6)); return [dl[0] * v + px * q, (ty - y) * 34, dl[2] * v + pz * q, 1]; };
    let all = 0; const r = run({ dice: dice.map((s) => ({ p: s.p, q: s.q, v: s.v || [0, 0, 0], w: s.w || [0, 0, 0], sleep: true })), g: o.g, cup: Object.assign({}, c, { at: go, shut: 1e9 }), box: o.box, wallH: o.wallH, drive, max: o.max || 1.5, until: (t, inn) => { if (!inn.every((x) => x)) { all = 0; return false; } if (!all) all = t; return t > all + .05 && t > down; } });
    const ok = r.B.every((b) => b.in); if (ok || !best) best = { f: plain(r, n), dur: (r.F.length - 1) * STEP, hits: r.hits, B: r.B, out: r.out, at: go, lie, down, ok, tries: k + 1, t1: [...t1] }; if (ok) break;
  }
  return best;
}
/** コップで振って投げる。中の転がり・口からこぼれる所・盆の上まで、1 つの計算でつなぐ。
 *  o = { seed, g, cup: { r0, r1, y0, h }, from = いまのコップの姿, rest = 中のサイコロの姿(コップから見た { p, q })か now = いまの姿と速さ, hold = { c: 振る時のコップの真ん中, d: 口の向き }, pour(rnd) → { mouth, dir }(あける時の口の場所と向き), grip = 振り始めるまでの秒, sh = 振る秒, tip = 前へ振り出す秒, box, wallH, fit }
 *  振る間の計算は 1 回だけ。止まり方が合わない時は、振り出す所からやり直す(振る間の計算がいちばん重い)
 *  返り値は throwDice と同じ物に、at(t) = コップの姿、turned(i, t) = 目の付け替えを混ぜた姿、empty = 全部出た秒、tS・tP・tE = 振り始め・振り出し・振り切り */
export function cupThrow(vals, o) {
  const c = o.cup, h = c.h, hd = unit(o.hold.d), Ch = o.hold.c, grip = o.grip ?? .24, sh = o.sh ?? .95, tip = o.tip ?? .15, tS = grip, tP = grip + sh, tE = tP + tip, t1 = tP - .24, qh = aim(hd), C0 = mid(o.from, h), sx = Math.hypot(hd[0], hd[2]) < .05 ? [1, 0, 0] : unit([hd[2], 0, -hd[0]]), R0 = rng((o.seed || 1) * 97 + 5), amp = .92 + R0() * .14, hz = 4.1 + R0() * .5, ph = R0() * 6, side = R0() < .5 ? 1 : -1;
  const shake = (t) => {
    const T = t - tS, y = sm(0, grip * .85, t), s = sm(grip * .12, grip, t); let C = [C0[0] + (Ch[0] - C0[0]) * s, C0[1] + (Ch[1] - C0[1]) * y, C0[2] + (Ch[2] - C0[2]) * s], q = slerp(o.from.q, qh, sm(grip * .05, grip * 1.05, t));
    // 振る: 手首とひじで、筒の向きへ。行きより戻りが少し速く、端で急に止まる。大きさも間も、機械のようにはそろえない
    const e = sm(-.05, .15, T) * (1 - sm(tP - .26, tP - .1, t)), f = Math.PI * 2 * hz * (T + .012 * Math.sin(T * 7 + ph)), a = amp * (1 + .1 * Math.sin(T * 5.3 + ph)), l = (Math.sin(f) + .17 * Math.sin(2 * f + .5)) * e * a, m = Math.sin(f * .5 + ph) * e, k = Math.sin(f - .75) * e;
    C = C.map((v, i) => v + hd[i] * l * .86 + sx[i] * m * .16 * side); C[1] += l * .12; return { C, q: mul(axis(sx[0], 0, sx[2], k * .2), mul(axis(0, 1, 0, m * .1), q)) };
  };
  const path = (mouth, d0) => { const dir = unit(d0), q1 = aim(dir), C1 = mouth.map((v, i) => v - dir[i] * h / 2), fl = unit([dir[0], 0, dir[2]]), wd = o.wind ?? 1.8, Cw = [Ch[0] - fl[0] * wd, Ch[1] + .35, Ch[2] - fl[2] * wd], qw = aim(unit([-fl[0] * .34, 1, -fl[2] * .34])); // 投げる向きの反対へ引き、口を少し後ろへ倒して構える → 前へ振り出して止める
    return { dir, at: (t) => { if (t < tP) { const k = shake(t), W = sm(t1, tP - .02, t); return { q: W ? slerp(k.q, qw, W) : k.q, p: foot(W ? mix(k.C, Cw, W) : k.C, W ? slerp(k.q, qw, W) : k.q, h) }; }
      const k = Math.min(1, (t - tP) / tip), a = k * k * (3 - 2 * k), b = Math.pow(k, 1.35), z = t - tE, r = z > 0 ? Math.exp(-z * 11) * Math.sin(z * 27) : 0, C = mix(Cw, C1, 1 - Math.pow(1 - k, 1.7) * (1 + .7 * k)); C[1] += Math.sin(Math.PI * a) * .5; const q = mul(axis(q1[0], 0, q1[2], r * .07), slerp(qw, q1, b * b * (3 - 2 * b))); return { p: foot(C.map((v, i) => v - dir[i] * r * .22), q, h), q }; } }; };
  const now = o.now || o.rest.map((r) => { const p = rot(o.from.q, ...r.p); return { p: p.map((v, j) => v + o.from.p[j]), q: mul(o.from.q, r.q) }; }), k1 = Math.round(t1 / STEP), tb = k1 * STEP;
  const A = run({ g: o.g, dice: now, max: tb, cup: Object.assign({}, c, { at: (t) => { const k = shake(t); return { p: foot(k.C, k.q, h), q: k.q }; }, lid: 1e9 }) }); let P = null;
  const S = throwDice(vals, Object.assign({ tries: 24 }, o, { max: 2.6, make: (rnd) => { const g = o.pour(rnd), p = path(g.mouth, g.dir); return { P: p, cup: Object.assign({}, c, { at: (t) => p.at(t + tb), lid: tP - .03 - tb }) }; }, start: (rnd, i) => A.B[i], keep: (x) => { P = x.P; } })), fix = S.fix;
  S.f = plain(A, vals.length).slice(0, k1).map((s) => s.map((r, i) => ({ p: r.p, q: mul(r.q, fix[i]) }))).concat(S.f); S.hits = A.hits.concat(S.hits.map((x) => Object.assign(x, { t: x.t + tb }))); S.out = S.out.map((x) => x + tb); S.dur = (S.f.length - 1) * STEP;
  // 初めに見えている目(中で見える間)から、出る目の付き方へは、ふたの閉まっている間に替える
  const t0 = tS + .1, turned = (i, t) => { const r = pose(S, i, t); if (t < t0) r.q = mul(r.q, inv(fix[i])); return r; };
  return Object.assign(S, { at: P.at, turned, dir: P.dir, empty: Math.max(...S.out), tS, tP, tE });
}
/** ふたの蝶番の動き。コップの動き at(t) に合わせて、ふたの重さで開き閉じする。yaw = 蝶番の向き、r = 蝶番から真ん中まで、y = 蝶番の高さ。hands = [[秒, 'hold'(指で押さえる) | 'open'(手で後ろへ返して、そのまま押さえておく) | 'shut'(指で閉める) | 'free'(重さだけ)]…]。返り値 { th(t) = 開いた角, hits } */
export function lidSwing(at, sec, { yaw, r, y, g = 190, open = 4.35, hands, th0 = 0 }) {
  const dt = 1 / 240, n = Math.ceil(sec / dt), A = new Float32Array(n + 1), hits = [], sy = Math.sin(yaw), cy = Math.cos(yaw), hp = (k) => { const a = rot(k.q, sy * r, y, cy * r); return [k.p[0] + a[0], k.p[1] + a[1], k.p[2] + a[2]]; }; let th = th0, w = 0, mode = 'hold', hi = 0, held = false, k0 = at(0), p0 = hp(k0), v0 = [0, 0, 0], O0 = 0; A[0] = th;
  for (let s = 1; s <= n; s++) {
    const t = s * dt, k = at(t), p = hp(k), v = [(p[0] - p0[0]) / dt, (p[1] - p0[1]) / dt, (p[2] - p0[2]) / dt], ax = s > 1 ? (v[0] - v0[0]) / dt : 0, ay = s > 1 ? (v[1] - v0[1]) / dt : 0, az = s > 1 ? (v[2] - v0[2]) / dt : 0, e = rot(k.q, cy, 0, -sy), dq = qm(k.q, inv(k0.q)), O = 2 * (dq[0] * e[0] + dq[1] * e[1] + dq[2] * e[2]) * (dq[3] < 0 ? -1 : 1) / dt;
    while (hi < hands.length && hands[hi][0] <= t) { mode = hands[hi++][1]; if (mode === 'open') w = Math.max(w, 12); }
    const st = Math.sin(th), ct = Math.cos(th), T = rot(k.q, sy * st, ct, cy * st); // ふたの真ん中が、開く向きへ進む向き
    let a = .8 * (-ax * T[0] - (g + ay) * T[1] - az * T[2]) / r - (s > 1 ? (O - O0) / dt : 0) - w * 2.2; if (mode === 'shut') a -= 340 + (th > 3 ? 160 : 0); if (mode === 'open') a = held ? 0 : (open + .2 - th) * 700 - w * 30; w += a * dt; th += w * dt; if (mode === 'open' && th > open - .03) { th = open; w = 0; if (!held) hits.push({ t, k: .22, kind: 'side' }); held = true; } else if (mode !== 'open') held = false; if (held) { A[s] = th; k0 = k; p0 = p; v0 = v; O0 = O; continue; }
    if (mode === 'hold') { th = Math.max(0, th - .2); w = 0; } if (th < 0) { th = 0; if (w < -6) hits.push({ t, k: Math.min(1, -w / 34), kind: 'lid' }); w = Math.abs(w) > 5 ? -w * .2 : 0; if (mode === 'shut') { mode = 'hold'; } } else if (th > open) { th = open; if (w > 6) hits.push({ t, k: Math.min(1, w / 40), kind: 'side' }); w = w > 5 ? -w * .24 : 0; }
    A[s] = th; k0 = k; p0 = p; v0 = v; O0 = O;
  }
  return { hits, th: (t) => { const x = Math.max(0, Math.min(n, t / dt)), i = Math.min(n - 1, Math.floor(x)); return A[i] + (A[i + 1] - A[i]) * (x - i); } };
}
