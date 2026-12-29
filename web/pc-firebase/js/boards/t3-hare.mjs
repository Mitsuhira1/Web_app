/* ウサギと猟犬の場面(2026-12-29 作り直し): 濃い机に、寄せ木の盤。線で囲まれた三角 12 枚は、2 色の木を木目の向きを変えて張り、線は黒檀を楓の細い線ではさんだ象嵌。
 * 四隅は木目を合わせたくるみの板に、走る猟犬(左)と跳ぶウサギ(右)のはめ込み。まわりはひし形の帯と、紫檀の玉ぶち。
 * 駒は一木彫り(tools/table3d/carve.py が、丸のみの跡まで計算で彫った形)。猟犬はくるみに革の首輪、ウサギは楓。木なので伸び縮みはしない: 小走り・跳躍・着いた後の揺れ・向き直り・倒れる、で見せる。
 * 長さの単位 = 横のとなりの点との間。盤の上の面が y = 0。盤は手前へ傾けて見るので、その分だけ奥行きを長くしてある(画面での大きさは平面の盤と同じ)。 */
import * as T from './table3d.mjs';
import * as P from './t3-parts.mjs';
const { THREE, V, ss } = T, RZ = 1.02, W = 5.33, D = 3.5, OX = 2.5, OZ = 1.585, TB = -.34, HOLE = .29, CUT = .3, SIZE = 1.2, DEEP = .05, YY = [1, 0, 1, 2, 0, 1, 2, 0, 1, 2, 1], XX = [0, 1, 1, 1, 2, 2, 2, 3, 3, 3, 4], PI = Math.PI;
const pos = (i, y = 0) => V(XX[i] - 2, y, (YY[i] - 1) * RZ);
const EDGE = [[0, 1], [0, 2], [0, 3], [1, 2], [2, 3], [1, 4], [2, 5], [3, 6], [1, 5], [3, 5], [4, 5], [5, 6], [4, 7], [5, 8], [6, 9], [5, 7], [5, 9], [7, 8], [8, 9], [7, 10], [8, 10], [9, 10]];
// 線で囲まれた三角。となりどうしで木の色が変わる並び
const FACES = [[1, 2, 5], [2, 3, 5], [3, 5, 6], [5, 6, 9], [5, 9, 8], [5, 8, 7], [4, 5, 7], [1, 4, 5], [0, 2, 3], [0, 1, 2], [7, 8, 10], [8, 9, 10]];

// ------------------------------------------------------------ 四隅の絵(はめ込み)。輪郭の点。x = 前、y = 下
const RUN = {
  hound: { near: [[1, .205], [.935, .165], [.885, .135], [.845, .108], [.79, .115], [.715, .175], [.62, .205], [.48, .205], [.34, .19], [.24, .21], [.185, .235], [.1, .205], [.02, .135], [-.045, .075], [-.055, .095], [0, .17], [.08, .245], [.15, .285], [.105, .345], [.015, .395], [-.1, .445], [-.135, .475], [-.09, .485], [.04, .45], [.15, .42], [.27, .385], [.33, .33], [.43, .315], [.56, .375], [.67, .4], [.78, .445], [.9, .485], [.98, .505], [1.025, .49], [1.01, .465], [.93, .445], [.84, .39], [.765, .33], [.785, .265], [.84, .235], [.93, .24], [.99, .23]],
    far: [[[.2, .34], [.13, .41], [.05, .475], [-.03, .535], [-.045, .56], [0, .56], [.09, .505], [.2, .455], [.3, .4]], [[.62, .36], [.7, .44], [.78, .51], [.86, .565], [.91, .57], [.905, .545], [.85, .515], [.79, .45], [.73, .37]]], ear: [[.835, .125], [.79, .12], [.745, .145], [.715, .195], [.735, .215], [.785, .195], [.825, .165]], eye: [.885, .168], c: [.45, .315] },
  hare: { near: [[.985, .305], [.945, .245], [.89, .205], [.8, .135], [.7, .085], [.615, .075], [.62, .1], [.7, .155], [.8, .225], [.76, .25], [.66, .225], [.5, .185], [.34, .2], [.215, .275], [.165, .295], [.125, .26], [.085, .275], [.095, .32], [.15, .355], [.135, .415], [.07, .47], [-.03, .53], [-.11, .575], [-.12, .6], [-.075, .61], [.04, .575], [.16, .525], [.28, .485], [.38, .435], [.5, .43], [.63, .445], [.72, .49], [.83, .535], [.92, .565], [.975, .555], [.965, .53], [.89, .505], [.8, .445], [.815, .395], [.87, .365], [.945, .35], [.98, .33]],
    far: [[[.27, .43], [.18, .5], [.1, .575], [.03, .64], [.02, .665], [.065, .665], [.15, .605], [.26, .545], [.37, .46]], [[.62, .41], [.68, .49], [.75, .565], [.82, .62], [.865, .62], [.855, .595], [.8, .555], [.76, .49], [.73, .42]], [[.885, .215], [.83, .15], [.75, .085], [.665, .04], [.655, .055], [.7, .1], [.77, .17], [.83, .225]]], ear: null, eye: [.9, .268], c: [.43, .345] },
};
/** 点を通るなめらかな閉じた線 */
const smooth = (Q, n = 6) => { const o = []; for (let i = 0; i < Q.length; i++) { const [a, b, c, d] = [-1, 0, 1, 2].map((k) => Q[(i + k + Q.length) % Q.length]); for (let j = 0; j < n; j++) { const t = j / n; o.push([0, 1].map((k) => .5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3))); } } return o; };

// ------------------------------------------------------------ 盤の面
function board() {
  const lots = {}, put = (k, ...l) => (lots[k] = lots[k] || []).push(...l), p2 = (i) => [XX[i] - 2, (YY[i] - 1) * RZ], dir = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  // 穴のまわりは、板の角を丸く切り欠く
  const arc = (c, a0, a1, r = CUT) => { const d = wrap(a1 - a0), n = Math.max(3, Math.ceil(Math.abs(d) / .14)); return Array.from({ length: n + 1 }, (_, i) => [c[0] + Math.cos(a0 + d * i / n) * r, c[1] + Math.sin(a0 + d * i / n) * r]); };
  FACES.forEach((f, n) => { const q = f.map(p2), m = [0, 1].map((k) => (q[0][k] + q[1][k] + q[2][k]) / 3), poly = q.flatMap((c, i) => arc(c, dir(c, q[(i + 2) % 3]), dir(c, q[(i + 1) % 3]))), far = q.map((c, i) => [Math.hypot(q[(i + 1) % 3][0] - q[(i + 2) % 3][0], q[(i + 1) % 3][1] - q[(i + 2) % 3][1]), c]).sort((a, b) => b[0] - a[0])[0][1]; put(n & 1 ? 'triB' : 'triA', P.plate(poly, { uvs: .3, rot: -dir(far, m) + PI / 2, off: [n * .37, n * .23] })); });
  // 外側: 4 枚のくるみ。上下左右を鏡に写したように木目を合わせる
  const L = [[-OX, -OZ], [0, -OZ], ...arc([0, -RZ], -PI / 2, -PI + .001), ...arc([-1, -RZ], 0, -PI / 2), ...arc([-1, -RZ], -PI / 2, -PI), ...arc([-1, -RZ], PI, dir([-1, -RZ], [-2, 0])), ...arc([-2, 0], dir([-2, 0], [-1, -RZ]), -PI / 2), ...arc([-2, 0], -PI / 2, -PI), [-OX, 0]], q0 = P.plate(L, { uvs: .3, rot: .62, off: [.2, .1] });
  for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { const g = q0.clone(); g.scale(sx, 1, sz); const n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0); if (sx * sz < 0) { const x = g.index.array; for (let i = 0; i < x.length; i += 3) [x[i + 1], x[i + 2]] = [x[i + 2], x[i + 1]]; } put('field', g); }
  // 線: 黒檀を、楓の細い線ではさむ
  for (const [a, b] of EDGE) { const A = p2(a), B = p2(b), t = dir(A, B), c = Math.cos(t), s = Math.sin(t), l = Math.hypot(B[0] - A[0], B[1] - A[1]), bar = (w0, w1) => [[CUT + .015, w0], [l - CUT - .015, w0], [l - CUT - .015, w1], [CUT + .015, w1]].map(([u, v]) => [A[0] + u * c - v * s, A[1] + u * s + v * c]); put('line', P.plate(bar(-.041, .041), { y: .0012, uvs: .5, rot: PI / 2 - t })); put('dark', P.plate(bar(-.026, .026), { y: .0024, uvs: .5, rot: PI / 2 - t })); }
  // 四隅の絵
  for (const [kind, sx] of [['hound', -1], ['hare', 1]]) for (const sz of [-1, 1]) { const o = RUN[kind], S = .72, cx = sx * 1.93, cz = sz * 1.115, at = (Q) => Q.map(([x, y]) => [cx + (x - o.c[0]) * S, cz + (y - o.c[1]) * S]); o.far.forEach((f, i) => put('leafB', P.plate(at(smooth(f)), { y: .0012, uvs: .6, rot: 1.2, off: [i * .3, sz * .2] }))); put('leafA', P.plate(at(smooth(o.near)), { y: .0024, uvs: .5, rot: PI / 2 + .1, off: [sx * .2, sz * .3] })); if (o.ear) put('leafC', P.plate(at(smooth(o.ear)), { y: .0036, uvs: .6 })); put('dark', P.inlay([T.circlePts(.0135, 14).map((q) => { const e = at([o.eye])[0]; return [q[0] + e[0], q[1] + e[1]]; })], { y: .0036 })); }
  // 縁の帯: 黒檀に、楓のひし形を並べる
  const rc = (d) => [[-OX + d, -OZ + d], [OX - d, -OZ + d], [OX - d, OZ - d], [-OX + d, OZ - d]], d0 = .055, d1 = .15; put('line', P.strip(rc(d0 - .016), rc(d1 + .016), { y: .0012 })); put('dark', P.strip(rc(d0), rc(d1), { y: .0024 }));
  const mid = (d0 + d1) / 2, h = (d1 - d0) / 2 - .008, run = (x0, z0, x1, z1) => { const l = Math.hypot(x1 - x0, z1 - z0), n = Math.round(l / .152), c = (x1 - x0) / l, s = (z1 - z0) / l, w = l / n / 2 - .004; for (let i = 0; i <= n; i++) { const x = x0 + c * l * i / n, z = z0 + s * l * i / n; put(i % 2 ? 'leafA' : 'triB', P.inlay([[[x - c * w, z - s * w], [x + s * h, z - c * h], [x + c * w, z + s * w], [x - s * h, z + c * h]]], { y: .0036, uvs: .9 })); } };
  const a = OX - mid, b = OZ - mid, k = .1; run(-a + k, -b, a - k, -b); run(-a + k, b, a - k, b); run(-a, -b + k, -a, b - k); run(a, -b + k, a, b - k); for (const x of [-1, 1]) for (const z of [-1, 1]) put('leafA', P.inlay([[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [x * a + u * h * .8, z * b + v * h * .8])], { y: .0036, uvs: .9 }));
  return lots;
}
// ------------------------------------------------------------ 駒
/** 芯からの距離で木目を決める(年輪が、彫った面に山の等高線のように出る) */
const rings = (geo, k = 1.5, cx = .52, cz = .3) => { const p = geo.attributes.position, u = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { u[i * 2] = Math.hypot(p.getX(i) + cx, p.getZ(i) + cz) * k; u[i * 2 + 1] = p.getY(i) * .3 + p.getX(i) * .1; } geo.setAttribute('uv', new THREE.BufferAttribute(u, 2)); return geo; };
/** 横へ倒れる動きの表: 角度ごとに、底を盤に付けておくための高さと、転がった分の横のずれ。r = 止まる角度(重さの中心が一番低い所) */
function fallOf(geo) {
  const p = geo.attributes.position, N = 48, M = 2.1, x = [], y = [], h = []; let cx = 0, cy = 0, X = 0, was = -1; for (let i = 0; i < p.count; i++) { cx += p.getX(i) / p.count; cy += p.getY(i) / p.count; }
  for (let n = 0; n <= N; n++) { const a = M * n / N, c = Math.cos(a), s = Math.sin(a); let lo = 9, at = 0; for (let i = 0; i < p.count; i++) { const v = p.getX(i) * s + p.getY(i) * c; if (v < lo) { lo = v; at = i; } } if (n) { const a0 = M * (n - 1) / N, i = was, q = p.getX(i), w = p.getY(i); X += (q * Math.cos(a0) - w * Math.sin(a0)) - (q * c - w * s); } was = at; x.push(X); y.push(-lo); h.push(cx * s + cy * c - lo); }
  let r = N; for (let n = Math.round(N * .5); n <= N; n++) if (h[n] < h[r]) r = n; const f = (l, a) => { const t = Math.max(0, Math.min(N - 1e-6, a / M * N)), i = t | 0; return l[i] + (l[i + 1] - l[i]) * (t - i); }; return { r: M * r / N, x: (a) => f(x, a), y: (a) => f(y, a) };
}
let KIT = null;
function kit() {
  if (KIT) return KIT; const wood = (n, color, o) => T.phy(Object.assign({ map: T.tex(n), color, roughness: .5, clearcoat: .3 }, o)), bead = (r, s, at) => { const g = new THREE.SphereGeometry(r, 16, 12); g.scale(...s); g.translate(...at); return g; }, two = (r, s, [x, y, z]) => [1, -1].map((q) => bead(r, s, [x * q, y, z]));
  // 革の首輪と、真ちゅうの輪
  const tilt = (g) => { g.rotateX(.21); g.translate(0, .438, .052); return g; }, strap = tilt(T.lathe([[.083, -.018], [.0905, -.017], [.092, -.012], [.092, .012], [.0905, .017], [.083, .018]], 40)), tag = new THREE.TorusGeometry(.017, .0042, 8, 20); tag.rotateX(-.2); tag.translate(0, .408, .146); { const u = strap.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * 1.2, u.getY(i) * .1); }
  const dog = rings(T.model('hound').clone(), 1.05), hare = rings(T.model('hare').clone(), 1.25, .5, .36), m = { dog: wood('walnut', '#e8b48e'), hare: P.dyed('#f3d3a2', { map: T.tex('maple'), grain: 1.1 }), ink: T.phy({ color: '#100c0b', roughness: .3, clearcoat: .3 }), nose: T.phy({ color: '#1c1310', roughness: .6 }), lea: T.phy({ map: T.tex('leather'), color: '#c0452f', roughness: .6 }), brass: P.brass(), pink: T.phy({ color: '#b98572', roughness: .7 }) };
  const size = (k) => { for (const g of [k.body, ...k.more.map((x) => x[0])]) g.scale(SIZE, SIZE, SIZE); k.fall = fallOf(k.body); return k; };
  return KIT = { m, dog: size({ body: dog, more: [[T.merge(two(.0155, [1, 1, 1], [.054, .588, .1455])), m.ink], [bead(.022, [1.05, .72, .72], [0, .572, .2475]), m.nose], [strap, m.lea], [tag, m.brass]] }), hare: size({ body: hare, more: [[T.merge(two(.0165, [.8, 1, 1.1], [.0615, .366, .158])), m.ink], [bead(.0115, [1.15, .7, .8], [0, .342, .2435]), m.pink]] }) };
}
function figure(kind) { const K = kit(), k = K[kind], g = new THREE.Group(); T.mesh(k.body, K.m[kind], { parent: g }); for (const [q, m] of k.more) T.mesh(q, m, { parent: g, cast: false }); g.userData.fall = k.fall; return g; }
// 盤の面はつや消しの材質(重ねた所を何度も塗るので、軽い方を使う)
const mats = () => { const w = (n, c, o) => T.std(Object.assign({ map: T.tex(n), color: c, roughness: .5 }, o)), a = P.dyed('#dfae78').color, b = P.dyed('#b97a48').color; return { triA: P.lay(w('maple', a, { grain: 1.5 })), triB: P.lay(w('maple', b, { grain: 1.7 })), field: w('walnut', '#cc9c7c'), line: P.lay(w('maple', '#fff0d2'), 2), dark: P.lay(w('walnut', '#40291f'), 3), leafB: P.lay(w('maple', '#c79a6c'), 2), leafA: P.lay(w('maple', '#ffeccb'), 4), leafC: P.lay(w('maple', '#a9764c'), 5) }; };
const def = {
  name: 'hare', ink: ['#f6ead6', '#d8c3a4'], bg: '#5a3b2b', light: { at: [-4.2, 9, -3.4], key: 2.3, color: '#fff3df', fill: .58, sky: '#fdfaf0', ground: '#7a5a44', env: .42, span: 5.2, soft: 3 },
  need() { for (const k of ['maple', 'walnut', 'rosewood', 'endgrain', 'leather']) T.tex(k); T.model('hound'); T.model('hare'); },
  build(sc) {
    P.darkTable(sc, TB); const M = mats(), rose = T.phy({ map: T.tex('rosewood'), color: '#dcb098', roughness: .4, clearcoat: .4 }); for (const [k, l] of Object.entries(board())) sc.add(T.mesh(T.merge(l), M[k], { cast: false }));
    const e = W / 2 - OX; sc.add(T.mesh(P.moulding(OX * 2, OZ * 2, [[-.004, -.02], [-.002, .006], [.006, .016], [.018, .016], [.026, .006, 1], [.04, .008], [.07, .03], [.1, .034], [.13, .02], [.146, -.012], [e - .008, -.05], [e, -.1], [e, -.2, 1], [e - .012, -.212, 1], [e - .012, TB + .05], [e - .03, TB + .01, 1], [e - .05, TB]], { r0: .01, r1: .13, seg: 10, uvs: .26 }), rose));
    // くぼみ: 挽き物の輪・壁・木口の底
    const rim = T.lathe(T.curve([[HOLE - .008, -DEEP], [HOLE - .002, -.012], [HOLE + .006, .012], [HOLE + .022, .021], [HOLE + .04, .014], [HOLE + .05, 0]].reverse(), 4), 52), bot = T.lathe([[HOLE, -DEEP], [0, -DEEP]], 44), rr = [], bb = []; { const n = bot.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0); }
    XX.forEach((_, i) => { const p = pos(i), a = rings(rim.clone(), .5), b = bot.clone(), q = b.attributes.position, u = b.attributes.uv; for (let j = 0; j < q.count; j++) u.setXY(j, q.getX(j) * 1.05 + .5 + (T.rnd(i + 3) - .5) * .3, q.getZ(j) * 1.05 + .5 + (T.rnd(i + 30) - .5) * .3); a.translate(p.x, 0, p.z); b.translate(p.x, 0, p.z); rr.push(a); bb.push(b); });
    sc.add(T.mesh(T.merge(rr), T.phy({ map: T.tex('rosewood'), color: '#b98a72', roughness: .4, clearcoat: .4 }))); sc.add(T.mesh(T.merge(bb), T.std({ map: T.tex('endgrain'), color: '#cda274', roughness: .62 }), { cast: false })); KIT = null; kit();
  },
  view({ port }) { const x = W / 2, z = D / 2; return { pitch: 1.0, fov: 16, pts: [[-x, 0, -z], [x, 0, -z], [-x, 0, z], [x, 0, z], [-x, TB, z], [x, TB, z]], pad: port ? [.05, .004, .01, .004] : [.01, .012, .01, .012], key: String(port) }; },
  cell(ray, t, on, cx, cy) { const near = (y, r, ok) => { const p = on(cx, cy, y); let b = null, bd = r; if (p) for (let i = 0; i < 11; i++) { if (!ok(i)) continue; const q = pos(i), d = Math.hypot(p.x - q.x, p.z - q.z); if (d < bd) { bd = d; b = i; } } return b; }, B = t.state ? t.state.b : []; let i = near(.42, .25, (k) => B[k]); if (i == null) i = near(0, .48, () => true); return i == null ? null : 'i' + i; },
  hover(k) { return T.mark('hover', pos(+k.slice(1), .012), { shape: 'spot', r: .4 }); }, cancel(t) { t.A.sel = null; t.A.redraw(); },
};
const FACE = [`<ellipse cx="-14" cy="1" rx="6" ry="13" fill="#4b2e20" transform="rotate(12 -14 0)"/><ellipse cx="14" cy="1" rx="6" ry="13" fill="#4b2e20" transform="rotate(-12 14 0)"/><circle cx="0" cy="-3" r="14.500" fill="#7a4f38"/><ellipse cx="0" cy="6" rx="8.500" ry="7" fill="#936549"/><ellipse cx="0" cy="2.500" rx="3.600" ry="2.500" fill="#1a100c"/><circle cx="-6" cy="-5" r="2" fill="#1a100c"/><circle cx="6" cy="-5" r="2" fill="#1a100c"/>`,
  `<g stroke="#b79a6c" stroke-width="1"><ellipse cx="-6" cy="-16" rx="4.600" ry="12" fill="#f0dcb4" transform="rotate(-10 -6 -16)"/><ellipse cx="6" cy="-16" rx="4.600" ry="12" fill="#f0dcb4" transform="rotate(10 6 -16)"/><circle cx="0" cy="3" r="14" fill="#f0dcb4"/></g><ellipse cx="-6.400" cy="-15" rx="2" ry="8" fill="#cfae7c" transform="rotate(-10 -6 -16)"/><ellipse cx="6.400" cy="-15" rx="2" ry="8" fill="#cfae7c" transform="rotate(10 6 -16)"/><circle cx="-5.400" cy="1" r="1.900" fill="#1a100c"/><circle cx="5.400" cy="1" r="1.900" fill="#1a100c"/><ellipse cx="0" cy="5.500" rx="2.200" ry="1.500" fill="#a87058"/>`];
export function render(b, A) {
  const t = T.show(def, A); if (!t) return false; const out = A.view.outcome, esc = window.esc || ((s) => s);
  A.strip([0, 1].map((s) => `<div class="pl${A.view.toMove === s && !out ? ' turn' : ''}"><span class="dot pic"><svg viewBox="-24 -30 48 50">${FACE[s]}</svg></span><span class="who"><span class="nm">${esc(A.name(s))}</span><span class="nt">${s === 0 ? '猟犬(先手)' : 'ウサギ(後手)'}</span></span></div>`).join(''));
  const human = A.view.human, legal = human ? A.view.legal : [], sel = human && A.sel != null ? A.sel : null, mv = new Set(legal.map((m) => Math.floor(m / 11))), to = (f) => legal.filter((m) => Math.floor(m / 11) === f).map((m) => m % 11);
  const st = t.state, now = performance.now(), sp = A.speed, lf = b.last >= 0 ? Math.floor(b.last / 11) : -1, lt = b.last >= 0 ? b.last % 11 : -1, fresh = st && st.h === A.handle && t.pieces.size === 4, moved = fresh && lt >= 0 && st.last !== b.last && st.b[lf] && !st.b[lt] && b.board[lt] === st.b[lf]; let end = 0;
  const base = -DEEP, hareAt = b.board.indexOf(2), hounds = b.board.map((v, i) => (v === 1 ? i : -1)).filter((i) => i >= 0), find = (i) => [...t.pieces.values()].find((p) => p.slot === 'c' + i), wrap = (x) => Math.atan2(Math.sin(x), Math.cos(x)), X = V(1, 0, 0), Z = V(0, 0, 1), lying = !!out && out.winner >= 0, lose = lying ? (out.winner === 0 ? 2 : 1) : 0;
  /** 向き: 相手の方。ただし、いつも顔が見えるように、手前から左右 66 度まで */
  const aim = (i, v) => { const p = pos(i); let q; if (v === 1) q = pos(hareAt); else { q = V(0, 0, 0); let k = 0; for (const h of hounds) { const o = pos(h), g = 1 / (.4 + o.distanceToSquared(p)); q.addScaledVector(o, g); k += g; } q.divideScalar(k || 1); } return Math.max(-1.15, Math.min(1.15, Math.atan2(q.x - p.x, q.z - p.z))); };
  const stand = (i, yaw) => ({ p: pos(i, base + (sel === i ? .13 : 0)), q: T.yaw(yaw), floor: base });
  /** 倒れた姿: 横(s = 1 で左、-1 で右)へ a だけ傾ける */
  const lean = (p, i, yaw, s, a) => { const f = p.g.userData.fall, q = T.yaw(yaw).multiply(new THREE.Quaternion().setFromAxisAngle(Z, a * s)), o = V(s > 0 ? f.x(a) : -f.x(a), 0, 0).applyQuaternion(T.yaw(yaw)), up = ss(.5, 1.3, a) * (DEEP + .02); return { p: pos(i, base + f.y(a) + up).add(o), q, floor: base + up }; };
  const w = new Map(); b.board.forEach((v, i) => { if (!v) return; const p = fresh ? find(i) : null, down = p && p.down && lying; if (p && p.down && !lying) p.down = null; const yaw = p && p.yaw != null ? p.yaw : aim(i, v); w.set('c' + i, { key: 'm' + v, cell: 'i' + i, pose: down ? p.down : stand(i, yaw), make: () => { const q = t.piece(figure(v === 1 ? 'dog' : 'hare'), '', { foot: .66, floor: base }); q.yaw = yaw; return q; } }); });
  /** 着いた後の揺れ: 底の縁を支えに前後へ傾き、だんだん小さくなって立つ */
  const rock = (p, z, yaw, at, A0, dur) => { const q = new THREE.Quaternion(), F = V(Math.sin(yaw), 0, Math.cos(yaw)); return t.go(p, z, { at, dur, hop: 0, ease: (u, x) => { const a = u < 1 ? A0 * Math.sin(PI * 3 * u) * Math.pow(1 - u, 1.6) : 0, r = .17; q.setFromAxisAngle(X, a); x.g.quaternion.copy(T.yaw(yaw)).multiply(q); x.g.position.copy(z.p).addScaledVector(F, Math.sign(a) * r * (1 - Math.cos(a))); x.g.position.y += r * Math.abs(Math.sin(a)); } }); };
  /** 向き直る: 少し浮いて、体ごと回る */
  const turn = (p, i, to, at) => { const y0 = p.yaw, d = wrap(to - y0); if (Math.abs(d) < .1) return at; p.yaw = y0 + d; const z = stand(i, p.yaw), dur = (190 + Math.abs(d) * 110) * sp, q = new THREE.Quaternion(); return t.go(p, z, { at, dur, hop: 0, ease: (u, x) => { x.g.position.copy(z.p); x.g.position.y += 4 * u * (1 - u) * .055; q.setFromAxisAngle(X, Math.sin(u * PI * 2) * -.05); x.g.quaternion.copy(T.yaw(y0 + d * ss(0, 1, u))).multiply(q); }, land: () => { if (Math.abs(d) > .3) A.sfx('WOOD', 0, { volume: .16, rate: v2(p) }); } }); }, v2 = (p) => (p.key === 'm1' ? 1.35 : 1.6);
  /** 猟犬: 2 歩の小走り。ウサギ: 後ろへ重さをかけてから、大きく跳ぶ。どちらも進む方へ向いて、着いたら揺れて止まる */
  const run = (p, a, i, v, at) => {
    const z0 = pos(i, base), d = z0.clone().sub(a), y0 = p.yaw, dy = wrap(Math.atan2(d.x, d.z) - y0), y1 = y0 + dy, z = { p: z0, q: T.yaw(y1), floor: base }, q = new THREE.Quaternion(), F = V(Math.sin(y1), 0, Math.cos(y1)); p.yaw = y1; let e;
    if (v === 1) e = t.go(p, z, { at, dur: 520 * sp, hop: 0, ease: (u, x) => { x.g.visible = true; const k = (u + ss(0, 1, u)) / 2, s = u * 2 % 1, y = u < 1 ? 4 * s * (1 - s) * (u < .5 ? .19 : .16) : 0; x.g.position.set(a.x + d.x * k, a.y + (z0.y - a.y) * k + y, a.z + d.z * k); q.setFromAxisAngle(X, u < 1 ? -Math.sin(u * PI * 4) * .19 : 0); x.g.quaternion.copy(T.yaw(y0 + dy * ss(0, .24, u))).multiply(q); }, land: () => A.sfx('WOOD', 0, { volume: .6, rate: 1.05 }) });
    else e = t.go(p, z, { at, dur: 620 * sp, hop: 0, ease: (u, x) => { x.g.visible = true; const c = ss(0, .2, u) * (1 - ss(.2, .32, u)), j = Math.max(0, Math.min(1, (u - .24) / .76)), b0 = .2, th = c * .24, tilt = j > 0 && j < 1 ? -.38 * Math.cos(j * PI) * ss(0, .12, j) * ss(1, .9, j) : 0; x.g.position.set(a.x + d.x * j, a.y + (z0.y - a.y) * j + 4 * j * (1 - j) * .66 + b0 * Math.sin(th), a.z + d.z * j).addScaledVector(F, -b0 * (1 - Math.cos(th))); q.setFromAxisAngle(X, tilt - th); x.g.quaternion.copy(T.yaw(y0 + dy * ss(0, .2, u))).multiply(q); }, land: () => A.sfx('WOOD', 0, { volume: .7, rate: 1.25 }) });
    return rock(p, z, y1, e, v === 1 ? .1 : .13, 300 * sp);
  };
  /** 倒れる向き: ほかの駒と盤の縁から遠い方 */
  const side = (p, i) => { const o = pos(i), far = (s) => { const h = V(-s, 0, 0).applyQuaternion(T.yaw(p.yaw)).multiplyScalar(.52).add(o); let m = Math.min(2.3 - Math.abs(h.x), 1.3 - Math.abs(h.z)) + .3; b.board.forEach((v, k) => { if (v && k !== i) m = Math.min(m, h.distanceTo(pos(k))); }); return m; }; return far(1) >= far(-1) ? 1 : -1; };
  /** 倒れる: ゆっくり傾き始めて速くなり、一度小さく弾んで止まる */
  const topple = (p, i, s, at) => { const f = p.g.userData.fall, yaw = p.yaw, z = lean(p, i, yaw, s, f.r); p.down = z; let hit = 0; return t.go(p, z, { at, dur: 760 * sp, hop: 0, ease: (u, x) => { const a = u < .62 ? f.r * (.06 * Math.sin(u / .62 * PI / 2) + .94 * Math.pow(u / .62, 3.2)) : f.r - Math.sin((u - .62) / .38 * PI) * .1 * (1 - (u - .62) / .38 * .5), o = u < 1 ? lean(p, i, yaw, s, a) : z; if (u >= .62 && !hit) { hit = 1; A.sfx('WOOD', 0, { volume: .8, rate: .8 }); } x.g.position.copy(o.p); x.g.quaternion.copy(o.q); x.floor = o.floor; } }); };
  T.sync(t, w, { fresh, speed: sp * .6, reduce: A.reduce, plan: !moved || A.reduce ? null : (c) => {
    const n = c.need('c' + lt), p = c.take('c' + lf); if (!n || !p) { if (n) c.miss.push(['c' + lt, n]); return; } const v = b.board[lt], a = p.g.position.clone(); c.adopt(p, 'c' + lt, n);
    if (st.dragged) { end = t.go(p, stand(lt, p.yaw), { at: now, dur: 170 * sp, hop: 0 }); A.land(110); } else { end = run(p, a, lt, v, now); A.land(-1); }
  } });
  const all = [...hounds, hareAt].map((i) => [find(i), i, b.board[i]]).filter((x) => x[0]), settle = () => all.forEach(([p, i, v]) => { if (lying && v === lose) { p.yaw = aim(i, v); p.down = lean(p, i, p.yaw, side(p, i), p.g.userData.fall.r); t.put(p, p.down); } else { p.down = null; p.yaw = aim(i, v); t.put(p, stand(i, p.yaw)); } });
  // 新しい対局: 猟犬は左、ウサギは右から、盤の上へ跳び乗る
  if (!fresh || A.reduce) { settle(); if (!fresh && lt < 0 && !A.reduce) all.forEach(([p, i, v], k) => { const s = V(v === 1 ? -3.7 : 3.7, TB, pos(i).z), at = now + (v === 1 ? [1, 0, 2][k] * 190 : 620) * sp, to = p.yaw; p.yaw = v === 1 ? 1.2 : -1.2; p.g.position.copy(s); p.g.quaternion.copy(T.yaw(p.yaw)); p.floor = TB; p.g.visible = false; t.ground(p); end = Math.max(end, turn(p, i, to, run(p, s, i, v, at))); }); }
  // ---- 印
  const M = []; if (lt >= 0 && b.board[lt]) { M.push(T.mark('last', pos(lt, .012), { shape: 'spot', r: .4 })); M.push(T.mark('from', pos(lf, .012 - DEEP), { shape: 'spot', r: .24, op: .3 })); } if (sel != null) M.push(T.mark('sel', pos(sel, .013), { shape: 'spot', r: .4 }));
  const dots = (f) => to(f).flatMap((i) => [T.mark('can', pos(i, .006 - DEEP), { shape: 'spot', r: .065, color: '#2b1e12', op: .92 }), T.mark('can', pos(i, .006 - DEEP), { shape: 'spot', r: .17, ring: true, color: '#2b1e12', op: .5 })]); if (sel != null) M.push(...dots(sel)); // 黒い小さな点と、うすい輪(前からの印)
  // ---- 動いた後: みんなが相手の方へ向き直る。決着: 負けた方が倒れ、勝った方が跳ねる
  if (fresh && !A.reduce && (moved || st.last !== b.last)) {
    const T0 = Math.max(now, end - 120 * sp); let T1 = T0; for (const [p, i, v] of all) if (!p.down) T1 = Math.max(T1, turn(p, i, aim(i, v), p.slot === 'c' + lt ? Math.max(now, end) : T0 + (T.rnd(i) * 90) * sp)); end = T1;
    if (lying) {
      all.filter((x) => x[2] === lose).forEach(([p, i], k) => { end = Math.max(end, topple(p, i, side(p, i), T1 + (60 + k * 170) * sp)); });
      all.filter((x) => x[2] !== lose).forEach(([p, i, v], k) => { const z = stand(i, p.yaw), yaw = p.yaw, N = v === 1 ? 2 : 3; let at = T1 + (520 + k * 130) * sp; for (let n = 0; n < N; n++) { const H = (v === 1 ? .24 : .42) * (1 - n * .22), spin = v === 2 && n === 0, q = new THREE.Quaternion(); at = t.go(p, z, { at, dur: Math.sqrt(H) * 640 * sp, hop: 0, ease: (u, x) => { x.g.position.copy(z.p); x.g.position.y += 4 * u * (1 - u) * H; q.setFromAxisAngle(X, u < 1 ? -Math.sin(u * PI * 2) * .13 : 0); x.g.quaternion.copy(T.yaw(yaw + (spin ? ss(0, 1, u) * PI * 2 : 0))).multiply(q); }, land: () => A.sfx('WOOD', 0, { volume: .45, rate: (v === 1 ? 1 : 1.25) + n * .06 }) }); } end = Math.max(end, rock(p, z, yaw, at, .09, 300 * sp)); });
    }
  }
  t.setMarks(M, moved ? end : 0); if (end > now && !A.reduce) A.anim((end - now) / sp + 20); t.state = { h: A.handle, b: b.board.slice(), last: b.last, dragged: false };
  let html = ''; for (let i = 0; i < 11; i++) { const p = pos(i); html += T.hit(`data-i="${i}"`, [p.x, 0, p.z, .84, .8, b.board[i] ? .3 : 0], human && (mv.has(i) || (sel != null && legal.includes(sel * 11 + i))), b.board[i] === 1 ? '猟犬' : b.board[i] ? 'ウサギ' : '空いた点'); }
  const code = (k) => +k.slice(1), drag = human ? { can: (k) => mv.has(code(k)), ok: (k, o) => legal.includes(code(k) * 11 + code(o)), start: (k) => { const f = code(k); A.sel = f; t.setMarks([...M.filter((m) => !/can|sel/.test(m.userData.mark)), T.mark('sel', pos(f, .013), { shape: 'spot', r: .4 }), ...dots(f)]); }, drop: (k, o) => { t.state.dragged = true; A.sel = null; A.play(code(k) * 11 + code(o)); return true; }, cancel: () => { A.sel = null; A.redraw(); } } : null;
  T.board(t, A, html, (e) => { if (e.i == null || !human) return; const i = +e.i; if (sel != null && legal.includes(sel * 11 + i)) { A.sel = null; return A.play(sel * 11 + i); } A.sel = mv.has(i) && sel !== i ? i : null; A.redraw(); }, { drag }); return true;
}
export const defs = () => [def];
