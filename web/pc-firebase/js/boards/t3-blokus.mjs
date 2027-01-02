/* ブロックスの場面(2026-12-29): 平面の絵だった盤を、木の盤・木の駒・駒箱の立体にした。
 * 盤 = 楓の小板を 1 マスずつ木目の向きを変えて並べ、紫檀の枠に市松の帯。四隅に、その角から始める人の色の扇と星の象嵌。
 * 駒 = 染めた木の 21 種。マスの境に溝が切ってあり、裏も表も同じ形(裏返すと、本当に裏返る)。
 * 駒箱 = 21 種の形どおりに彫ったくぼみ。駒を押すと箱から浮き、もう一度押すと向きが変わる。盤の上では、置ける所へ吸いつくように浮いて付いてくる。
 * 長さの単位: 1 マス = .5。盤の上の面が y = 0。どの駒がどこにあるかは、盤の色のつながりから読む(同じ色の駒どうしは辺で触れない決まりなので、つながり 1 つ = 駒 1 つ)。 */
import * as T from './table3d.mjs';
import * as P from './t3-parts.mjs';
import * as K from './t3-dice.mjs';
import { orientationsFor, decodeBlokusMove, BLOKUS_MOVE_PASS as PASS } from '../../core/games/blokus.mjs';
const { THREE, V, ss } = T, C = .5, H = .1, TY = -.5, YT = -.09, FL = YT - .12, FR = .62, HOLD = .82, OVER = .34, HP = Math.PI / 2, RB = H - .018; // RB = 盤に置いた駒の真ん中の高さ(下の面取りの分だけ沈めて、盤との間に明るいすき間を出さない)
const DYE = ['#1f4d8c', '#d9930f', '#9c2114', '#25683a'], NEAR = ['#2378e8', '#f09a00', '#e0321c', '#17a34a'];
// 箱の中の並び [駒, 向き, x, y](1 = 1 マス)。となりの駒とは、辺でも角でも触れない
const PACK = {
  h: { w: 11, h: 19, at: [[0, 0, 6, 3], [1, 1, 10, 0], [2, 1, 0, 7], [3, 3, 5, 0], [4, 1, 8, 0], [5, 0, 9, 7], [6, 3, 8, 10], [7, 1, 3, 12], [8, 3, 0, 11], [9, 3, 2, 16], [10, 1, 2, 6], [11, 6, 0, 15], [12, 5, 0, 0], [13, 0, 0, 3], [14, 3, 8, 12], [15, 1, 9, 16], [16, 1, 8, 3], [17, 2, 4, 10], [18, 0, 5, 14], [19, 5, 4, 7], [20, 0, 3, 3]] },
  v: { w: 20, h: 11, at: [[0, 0, 19, 3], [1, 1, 19, 0], [2, 0, 12, 0], [3, 2, 16, 0], [4, 1, 3, 4], [5, 0, 6, 0], [6, 6, 0, 4], [7, 1, 3, 0], [8, 3, 0, 0], [9, 7, 11, 7], [10, 1, 5, 6], [11, 3, 12, 2], [12, 6, 14, 4], [13, 2, 9, 0], [14, 1, 7, 6], [15, 2, 5, 3], [16, 0, 17, 3], [17, 2, 17, 7], [18, 0, 0, 8], [19, 3, 7, 9], [20, 3, 9, 4]] },
};
// ---- 駒の形と向き。向きの番号は規則(core)と同じ。裏返す → 90 度ずつ回す の順
const ORI = Array.from({ length: 21 }, (_, p) => orientationsFor(p)), sig = (l) => l.map((c) => c.join()).join(';'), SIG = new Map();
const norm = (l) => { const x = Math.min(...l.map((c) => c[0])), y = Math.min(...l.map((c) => c[1])); return l.map((c) => [c[0] - x, c[1] - y]).sort((a, b) => a[1] - b[1] || a[0] - b[0]); };
const QO = ORI.map((oris, p) => { const q = []; for (const f of [0, 1]) { let l = oris[0].map(([x, y]) => [f ? -x : x, y]); for (let r = 0; r < 4; r++) { const k = sig(norm(l)), o = oris.findIndex((c) => sig(c) === k); if (!q[o]) { q[o] = T.yaw(r * HP); if (f) q[o].multiply(new THREE.Quaternion().setFromAxisAngle(T.Z, Math.PI)); } l = l.map(([x, y]) => [y, -x]); } } oris.forEach((c, o) => SIG.set(sig(c), [p, o])); return q; });
const dim = (p, o) => { const l = ORI[p][o]; return [Math.max(...l.map((c) => c[0])) + 1, Math.max(...l.map((c) => c[1])) + 1]; };
/** マスの集まりの輪郭(角の点だけ)。[x, z] はマスの単位、時計の向きはそろえてある */
function outline(cells) {
  const on = new Set(cells.map((c) => c.join())), has = (x, y) => on.has(x + ',' + y), next = new Map(); for (const [x, y] of cells) { if (!has(x, y - 1)) next.set(x + ',' + y, [x + 1, y]); if (!has(x + 1, y)) next.set((x + 1) + ',' + y, [x + 1, y + 1]); if (!has(x, y + 1)) next.set((x + 1) + ',' + (y + 1), [x, y + 1]); if (!has(x - 1, y)) next.set(x + ',' + (y + 1), [x, y]); }
  const s = [...next.keys()][0], l = []; let k = s; do { const n = next.get(k); l.push(k.split(',').map(Number)); k = n.join(); } while (k !== s && l.length < 60);
  return l.filter((p, i) => { const a = l[(i + l.length - 1) % l.length], b = l[(i + 1) % l.length]; return (p[0] - a[0]) * (b[1] - p[1]) !== (p[1] - a[1]) * (b[0] - p[0]); });
}
/** 輪郭の点の並び [x, z, 法線, 外へずらす向き]。出っぱった角は半径 r で丸め、へこんだ角はそのまま */
function rim(poly, r, seg = 3) {
  const out = [], N = poly.length; for (let i = 0; i < N; i++) { const a = poly[(i + N - 1) % N], p = poly[i], b = poly[(i + 1) % N], u = [p[0] - a[0], p[1] - a[1]], v = [b[0] - p[0], b[1] - p[1]], lu = Math.hypot(...u), lv = Math.hypot(...v), n0 = [u[1] / lu, -u[0] / lu], n1 = [v[1] / lv, -v[0] / lv];
    if (u[0] * v[1] - u[1] * v[0] < 0) { const o = [n0[0] + n1[0], n0[1] + n1[1]]; out.push([...p, ...n0, ...o], [...p, ...n1, ...o]); continue; }
    const cx = p[0] - (n0[0] + n1[0]) * r, cz = p[1] - (n0[1] + n1[1]) * r, a0 = Math.atan2(n0[1], n0[0]); for (let k = 0; k <= seg; k++) { const t = a0 + HP * k / seg, c = Math.cos(t), q = Math.sin(t); out.push([cx + c * r, cz + q * r, c, q, c, q]); } } return out;
}
const offs = (R, d) => R.map(([x, z, , , a, b]) => [x + a * d, z + b * d]);
/** 駒: マスごとに面取りした木のかたまり(となりとの境は V の溝、外の角は丸い)。裏も表も同じ。木目は長い方へ通る */
const PG = []; function pieceGeo(p) {
  if (PG[p]) return PG[p]; const cells = ORI[p][0], [w, h] = dim(p, 0), on = new Set(cells.map((c) => c.join())), b = .036, e = .013, l = [];
  for (const [x, y] of cells) {
    const n = [on.has(x + ',' + (y - 1)), on.has((x + 1) + ',' + y), on.has(x + ',' + (y + 1)), on.has((x - 1) + ',' + y)], s = C / 2, x0 = -s + (n[3] ? 0 : e), x1 = s - (n[1] ? 0 : e), z0 = -s + (n[0] ? 0 : e), z1 = s - (n[2] ? 0 : e), r = (a, c) => (n[a] || n[c] ? 0 : .045);
    const g = T.loft(T.rounded([[x0, z0], [x1, z0], [x1, z1], [x0, z1]], [r(3, 0), r(0, 1), r(1, 2), r(2, 3)], 3), [{ y: -H, d: b, a: -1.45 }, { y: -H + b * .3, d: b * .34, a: -.8 }, { y: -H + b, d: 0, a: 0 }, { y: H - b, d: 0, a: 0 }, { y: H - b * .3, d: b * .34, a: .8 }, { y: H, d: b, a: 1.45 }], { base: true });
    // となりのマスとくっついている所の横の壁は、見えないので外す
    const pos = g.attributes.position, nor = g.attributes.normal, I = [...g.index.array], out = []; for (let i = 0; i < I.length; i += 3) { const t = I.slice(i, i + 3), hz = t.every((q) => Math.abs(nor.getY(q)) < .01), nx = t.reduce((a, q) => a + nor.getX(q), 0) / 3, nz = t.reduce((a, q) => a + nor.getZ(q), 0) / 3; if (hz && ((nz < -.9 && n[0]) || (nx > .9 && n[1]) || (nz > .9 && n[2]) || (nx < -.9 && n[3]))) continue; out.push(...t); }
    g.setIndex(out); g.translate((x + .5 - w / 2) * C, 0, (y + .5 - h / 2) * C); l.push(g);
  }
  const g = T.merge(l), pos = g.attributes.position, u = g.attributes.uv, ox = T.rnd(p * 3 + 1), oy = T.rnd(p * 7 + 2), along = w >= h; for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), z = pos.getZ(i), y = pos.getY(i); u.setXY(i, ((along ? z : x) + y * .8) * .5 + ox, (along ? x : z) * .34 + oy); } g.computeBoundingSphere(); return PG[p] = g;
}
const wood = (name, color, o = {}) => T.phy(Object.assign({ map: T.tex(name), color, roughness: .42, clearcoat: .35, clearcoatRoughness: .22 }, o));
/** 盤の面: 楓の小板 n×n。木目はとなりどうしで縦横を変え、色もわずかに違う */
function veneer(n) {
  const pos = [], nor = [], uv = [], col = [], ix = [], h = C / 2 - .0085; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const a = pos.length / 3, k = y * n + x, cx = (x + .5 - n / 2) * C, cz = (y + .5 - n / 2) * C, u0 = T.rnd(k + 1), v0 = T.rnd(k * 3 + 50), t = .955 + T.rnd(k * 7 + 9) * .09, q = (x + y) & 1; for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(cx + i * h, 0, cz + j * h); nor.push(0, 1, 0); const s = i * h * .36, w = j * h * .36; uv.push(u0 + (q ? w : s), v0 + (q ? s : w)); col.push(t, t * (.985 + T.rnd(k + 400) * .03), t * (.96 + T.rnd(k + 900) * .06)); } ix.push(a, a + 2, a + 1, a, a + 3, a + 2); }
  const g = new THREE.BufferGeometry(); for (const [k, d, s] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(d, s)); g.setIndex(ix); return g;
}
const quad = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], turn4 = (e, [x, z]) => [[x, z], [-z, x], [-x, -z], [z, -x]][e];
const CORNER = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
/** 枠と象嵌 */
function frame(sc, g, n) {
  const E = n * C / 2, in0 = E + .03, FY = .036, a0 = in0 + .07, a1 = in0 + .41, L = { pale: [], dark: [] };
  g.add(T.mesh(P.moulding(in0 * 2, in0 * 2, [[0, -.05], [0, .03], [.01, .047], [.034, .054], [.058, .048], [.07, FY, 1], [.41, FY, 1], [.42, .052], [.45, .063], [.48, .052], [.49, .03, 1], [.5, .002, 1], [.532, -.016], [.565, -.07], [.58, -.15], [.58, -.2, 1], [.598, -.212, 1], [.618, -.24], [.62, -.28], [.62, TY + .1], [.6, TY + .025], [.575, TY]], { r0: .02, r1: .26, seg: 10, uvs: .2 }), sc.M.rose));
  // 市松の帯 3 列と、両わきの細い線
  const m = Math.round(a0 * 2 / .083) | 1, w = a0 * 2 / m, r0 = in0 + .24 - w * 1.5; for (let e = 0; e < 4; e++) { for (let i = 0; i < m; i++) for (let j = 0; j < 3; j++) L[(i + j) & 1 ? 'dark' : 'pale'].push(quad(-a0 + i * w, -r0 - (j + 1) * w, -a0 + (i + 1) * w, -r0 - j * w).map((q) => turn4(e, q))); for (const r of [r0 - .032, r0 + 3 * w + .014]) L.pale.push(quad(-a0, -r - .018, a0, -r).map((q) => turn4(e, q))); }
  g.add(T.mesh(P.inlay(L.pale, { y: FY + .001, uvs: .6 }), sc.M.pale, { cast: false }), T.mesh(P.inlay(L.dark, { y: FY + .001, uvs: .6 }), sc.M.dark, { cast: false }));
  g.add(T.mesh(P.inlay(CORNER.map(([x, z]) => [[x * a0, z * a0], [x * a1, z * a0], [x * a1, z * a1], [x * a0, z * a1]]), { y: FY + .0016, uvs: .6 }), sc.M.dark, { cast: false }));
}
/** 四隅の扇(枠)と星(始めのマス)。色のある角だけ、その人の色 */
function corners(sc, n, count) {
  const G = new THREE.Group(), E = n * C / 2, a0 = E + .1, FY = .036, put = (l, y, m, u = .8) => G.add(T.mesh(P.inlay(l, { y, uvs: u }), m, { cast: false }));
  CORNER.forEach(([sx, sz], c) => {
    const on = c < count, at = (r, a) => [sx * (a0 + .018 + Math.cos(a) * r), sz * (a0 + .018 + Math.sin(a) * r)], N = 5, wed = (i, r) => [at(0, 0), ...Array.from({ length: 5 }, (_, k) => at(r, (i + k / 4) / N * HP))], A = [], B = []; for (let i = 0; i < N; i++) (i & 1 ? B : A).push(wed(i, .285)); const arc = (r) => Array.from({ length: 17 }, (_, k) => at(r, k / 16 * HP)), o = arc(.31), q = arc(.292);
    put(A, FY + .003, on ? sc.dye[c] : sc.M.mid); put(B, FY + .003, on ? sc.M.pale2 : sc.M.dark2); put(o.slice(0, -1).map((p, i) => [p, o[i + 1], q[i + 1], q[i]]), FY + .003, on ? sc.M.pale2 : sc.M.mid);
    if (on) { const s = P.star(.18, { y: .0012, at: [sx * (E - C / 2), sz * (E - C / 2)] }); G.add(T.mesh(s[0], sc.dye[c], { cast: false }), T.mesh(s[1], sc.deep[c], { cast: false })); }
  });
  return G;
}
/** 駒箱: 形どおりのくぼみ(縁は面取り)を彫った板と、枠。w・h = 板の大きさ */
const TG = new Map(); function trayGeo(kind, w, h) {
  const k = [kind, w, h].join(); if (TG.has(k)) return TG.get(k); const L = PACK[kind], holes = [], walls = [], e = .012, lip = .02;
  for (const [p, o, x, y] of L.at) {
    const poly = rim(outline(ORI[p][o]).map(([a, b]) => [(a + x - L.w / 2) * C, (b + y - L.h / 2) * C]), .05), rg = [[FL, e, 0], [YT - .026, e, .1], [YT - .016, e + lip * .25, .55], [YT - .006, e + lip * .65, 1], [YT, e + lip, 1.4]], N = poly.length, pos = [], nor = [], uv = [], ix = [];
    rg.forEach(([h, d, a], k) => { offs(poly, d).forEach(([u, v], i) => { const c = Math.cos(a); pos.push(u, h, v); nor.push(-poly[i][2] * c, Math.sin(a), -poly[i][3] * c); uv.push(u * .24 + h * .4, v * .24 + h * .4); }); if (k) for (let i = 0; i < N; i++) { const q = (k - 1) * N + i, r = (k - 1) * N + (i + 1) % N; ix.push(q, r, q + N, r, r + N, q + N); } });
    const g = new THREE.BufferGeometry(); for (const [q, l, n] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2]]) g.setAttribute(q, new THREE.Float32BufferAttribute(l, n)); g.setIndex(ix); walls.push(g); holes.push(offs(poly, e + lip));
  }
  const rc = (d) => quad(-w / 2 + d, -h / 2 + d, w / 2 - d, h / 2 - d), V0 = h > w, top = P.plate(rc(0), { y: YT, uvs: .17, rot: V0 ? 0 : HP, off: [.3, .1], holes });
  const g = { top: T.merge([top, ...walls]), floor: P.plate(rc(0), { y: FL, uvs: .2, rot: V0 ? 0 : HP }), line: P.strip(rc(.075), rc(.1), { y: YT + .001, uvs: .5 }), pale: P.strip(rc(.1), rc(.115), { y: YT + .001, uvs: .5 }), rim: P.moulding(w, h, [[0, FL], [0, YT + .03], [.01, YT + .046], [.04, YT + .056], [.075, YT + .048], [.088, YT + .03, 1], [.19, YT + .03, 1], [.2, YT + .012, 1], [.23, YT - .004], [.262, YT - .05], [.28, YT - .12], [.3, YT - .15, 1], [.3, TY + .08], [.284, TY + .02], [.262, TY]], { r0: .02, r1: .2, seg: 8, uvs: .2 }) };
  TG.set(k, g); return g;
}
const defs1 = new Map();
/** n = 盤の 1 辺のマス(20 か 14) */
const defOf = (n) => defs1.get(n) || (defs1.set(n, {
  name: 'blokus' + n, phone: 1536, ink: ['#2b2118', '#463721'], bg: '#c9d0d3', light: { at: [-7, 14, -7.5], key: 2.5, color: '#fff2de', fill: .55, sky: '#fffaf2', ground: '#b8966a', env: .5, span: 11.5, soft: 2.6 }, finish: { up: 1.06 },
  need() { for (const k of ['maple', 'walnut', 'rosewood']) T.tex(k); },
  build(sc) {
    P.ground(sc, TY, 'linen', '#c9d0d3'); const dy = (c, o) => P.dyed(c, Object.assign({ map: T.tex('maple'), grain: 2.8, roughness: .5, clearcoat: .55, clearcoatRoughness: .3 }, o)), mix = (a, b, k) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString();
    sc.M = { rose: wood('rosewood', '#e0b89c'), pale: P.lay(wood('maple', '#fff1d6')), pale2: P.lay(wood('maple', '#fff1d6'), 3), dark: P.lay(wood('walnut', '#47301f')), dark2: P.lay(wood('walnut', '#6a4a36'), 3), mid: P.lay(wood('walnut', '#b58662'), 3), top: wood('walnut', '#ecc7a0', { roughness: .46 }), floor: T.std({ map: T.tex('walnut'), color: '#5b4030', roughness: .7 }) };
    sc.pm = DYE.map((c) => dy(c)); sc.pd = DYE.map((c) => dy(mix(c, '#4b3a2c', .68), { grain: 2 })); sc.dye = DYE.map((c) => P.lay(dy(c), 3)); sc.deep = DYE.map((c) => P.lay(dy(mix(c, '#140c06', .4)), 3));
    const g = sc.brd = new THREE.Group(), E = n * C / 2; g.add(T.mesh(T.flat(E * 2 + .1, E * 2 + .1), T.std({ color: '#3a281b', roughness: .9 }), { at: [0, -.006, 0], cast: false })); g.add(T.mesh(veneer(n), P.dyed('#dcc6a2', { map: T.tex('maple'), vertexColors: true, grain: 1.2, roughness: .56 }), { cast: false })); frame(sc, g, n); sc.add(g); sc.soft = new Set();
  },
  view({ sc }) { const pts = []; for (const [c, w, h, y] of sc.boxes || [[V(0, 0, 0), 11, 11, 0]]) for (const [x, z] of CORNER) pts.push([c.x + x * w / 2, y, c.z + z * h / 2], [c.x + x * w / 2, TY, c.z + h / 2]); return { pitch: 1.2, fov: 16, pts, pad: [.004, .006, .006, .006], key: sc.vk || '' }; },
  cell(ray, t, on, cx, cy) {
    if (!t.ui || t.dragP) return null; const q = on(cx, cy, 0), E = n * C / 2 + .35; if (!q) return null; const x = q.x - t.bc.x, z = q.z - t.bc.z;
    if (t.hold && Math.abs(x) < E && Math.abs(z) < E) { const m = near(t, x, z); return m == null ? null : 'm' + m; }
    if (!t.tc) return null; if (t.hold) { const a = on(cx, cy, HOLD), h = t.homes.get(t.hold.p), [w, d] = dim(t.hold.p, t.hold.o); if (a && Math.abs(a.x - h.p.x) < w * C / 2 + .1 && Math.abs(a.z - h.p.z) < d * C / 2 + .1) return 'p' + t.hold.p; }
    const b = on(cx, cy, FL + 2 * H), L = PACK[t.kind], u = (b.x - t.tc.x) / C + L.w / 2, v = (b.z - t.tc.z) / C + L.h / 2; for (const [p, o, px, py] of L.at) for (const [i, j] of ORI[p][o]) if (u > px + i - .3 && u < px + i + 1.3 && v > py + j - .3 && v < py + j + 1.3) return 'p' + p; return null;
  },
  hover(k, t) {
    if (k[0] === 'p') { const p = t.trayP(+k.slice(1)); if (p) t.soft.add(p); return null; } const pl = t.places.get(+k.slice(1)); if (!pl) return null;
    const g = new THREE.Group(); g.add(new THREE.Mesh(P.inlay(pl.cells.map(([x, z]) => quad(x - C / 2, z - C / 2, x + C / 2, z + C / 2)), { y: .0045 }), t.hm)); const r = rim(outline(pl.sq).map(([a, b]) => [(a - n / 2) * C, (b - n / 2) * C]), .04); g.add(new THREE.Mesh(P.strip(offs(r, .022), offs(r, -.022), { y: .006 }), t.hl)); g.position.copy(t.bc); g.children.forEach((m) => { m.renderOrder = 5; }); return g;
  },
  zoom: 2.6, cancel(t) { t.pickUp(null); },
}), defs1.get(n));
/** 指した所(盤の真ん中から)にいちばん合う置き場所: 指したマスを含む物のうち、駒の真ん中が近い物。無ければ、すぐ近くの物 */
function near(t, x, z, far = .3) { let best = null, bd = 1e9; for (const [m, pl] of t.places) { let dc = 1e9; for (const [a, b] of pl.cells) dc = Math.min(dc, Math.hypot(Math.max(0, Math.abs(a - x) - C / 2), Math.max(0, Math.abs(b - z) - C / 2))); if (dc > far) continue; const d = dc * 3 + Math.hypot(pl.x - x, pl.z - z); if (d < bd) { bd = d; best = m; } } return best; }
/** 運んでいる駒の真ん中にいちばん近い置き場所 */
function nearC(t, x, z) { let best = null, bd = .82; for (const [m, pl] of t.places) { const d = Math.hypot(pl.x - x, pl.z - z); if (d < bd) { bd = d; best = m; } } return best; }
/** 盤の色のつながり → 駒 */
function pieces(b) {
  const n = b.boardSize, seen = new Set(), out = []; for (let i = 0; i < n * n; i++) { const c = b.board[i]; if (c < 0 || seen.has(i)) continue; const l = [], st = [i]; seen.add(i); while (st.length) { const k = st.pop(), x = k % n, y = Math.floor(k / n); l.push([x, y]); for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = x + u, d = y + v, j = d * n + a; if (a >= 0 && d >= 0 && a < n && d < n && b.board[j] === c && !seen.has(j)) { seen.add(j); st.push(j); } } } const f = SIG.get(sig(norm(l))); if (f) out.push({ c, p: f[0], o: f[1], x: Math.min(...l.map((q) => q[0])), y: Math.min(...l.map((q) => q[1])), l }); } return out;
}
const mk = (color, op) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
let aimT = null;
export function render(b, A) {
  const n = b.boardSize, B = window.BLOK; if (!B) return false; const t = T.show(defOf(n), A); if (!t) return false; const ui0 = B.side(b, A), port = t.port, kind = port ? 'v' : 'h', now = performance.now(), sp = A.speed, st = t.state, my = ui0.my, E = n * C / 2, W0 = E * 2 + .06 + FR * 2;
  // ---- 置き場所: 盤と駒箱(横長は右、縦長は下)
  let tray = -1; if (b.me >= 0) { const cur = b.currentColor >= 0 ? b.currentColor : 0; for (let k = 0; k < b.colorCount && tray < 0; k++) if (b.seatOfColor[(cur + k) % b.colorCount] === b.me) tray = (cur + k) % b.colorCount; }
  const L = PACK[kind], tw = port ? Math.max(W0 - .6, L.w * C + .5) : L.w * C + .5, th = port ? L.h * C + .44 : Math.max(W0 - .6, L.h * C + .5), gap = .42, vk = [kind, n, tray >= 0 ? 1 : 0].join();
  if (t.vk !== vk) { t.vk = vk; const tot = tray < 0 ? 0 : port ? W0 + gap + th + .6 : W0 + gap + tw + .6; t.bc = tray < 0 ? V(0, 0, 0) : port ? V(0, 0, (W0 - tot) / 2) : V((W0 - tot) / 2, 0, 0); t.tc = tray < 0 ? null : port ? V(0, 0, (tot - th - .6) / 2) : V((tot - tw - .6) / 2, 0, 0); t.boxes = [[t.bc, W0, W0, .05], ...(t.tc ? [[t.tc, tw + .6, th + .6, YT + .05]] : [])]; t.brd.position.copy(t.bc); }
  if (t.cc !== b.colorCount) { t.cc = b.colorCount; if (t.cg) t.cg.removeFromParent(); t.cg = corners(t, n, b.colorCount); t.applyEnv(t.cg); t.brd.add(t.cg); }
  t.kind = kind; t.ui = my ? ui0 : null; const same = st && st.h === A.handle, reFit = same && st.vk !== vk;
  t.homes = new Map(t.tc ? L.at.map(([p, o, x, y]) => { const [w, h] = dim(p, o); return [p, { p: V(t.tc.x + (x + w / 2 - L.w / 2) * C, FL + H, t.tc.z + (y + h / 2 - L.h / 2) * C), q: QO[p][o], o }]; }) : []);
  const cellXZ = (x, y) => [(x + .5 - n / 2) * C, (y + .5 - n / 2) * C], onB = (p, o, x, y, h = RB) => { const [w, d] = dim(p, o); return { p: V(t.bc.x + (x + w / 2 - n / 2) * C, h, t.bc.z + (y + d / 2 - n / 2) * C), q: QO[p][o] }; };
  // ---- 選んだ駒と、置ける所
  const by = new Map(); if (my) for (const m of A.legal) if (m !== PASS) { const d = decodeBlokusMove(m, n); if (!by.has(d.pieceIdx)) by.set(d.pieceIdx, new Map()); const q = by.get(d.pieceIdx); if (!q.has(d.oriIdx)) q.set(d.oriIdx, []); q.get(d.oriIdx).push({ m, x: d.x, y: d.y }); }
  const sel = A.sel && A.sel.kind === 'blokus' && A.sel.moves === A.view.moves && by.has(A.sel.piece) ? A.sel : null; t.hold = null; const oris = (p) => [...by.get(p).keys()].sort((a, c) => a - c);
  const setHold = (p, o) => { t.hold = p == null ? null : { p, o }; t.places = new Map(); if (p != null) for (const q of by.get(p).get(o)) { const [w, h] = dim(p, o), l = ORI[p][o].map(([a, c]) => [a + q.x, c + q.y]); t.places.set(q.m, { m: q.m, sq: l, cells: l.map(([a, c]) => cellXZ(a, c)), x: (q.x + w / 2 - n / 2) * C, z: (q.y + h / 2 - n / 2) * C, pose: onB(p, o, q.x, q.y, OVER + H) }); } };
  setHold(sel ? sel.piece : null, sel ? (by.get(sel.piece).has(sel.ori) ? sel.ori : oris(sel.piece)[0]) : 0);
  t.pickUp = (p, o) => { if (p == null) A.sel = null; else { const l = oris(p), h = t.homes.get(p).o; A.sel = { kind: 'blokus', moves: A.view.moves, piece: p, ori: o ?? (l.includes(h) ? h : l[0]) }; } A.redraw(); };
  const next = () => { const l = oris(t.hold.p); return l[(l.indexOf(t.hold.o) + 1) % l.length]; }, canTurn = !!t.hold && oris(t.hold.p).length > 1;
  const clack = (ms, k, r) => A.later(ms, () => K.clack('wood', k, r));
  t.turn = () => { if (!t.hold || oris(t.hold.p).length < 2) return; const o = next(), p = t.hold.p; clack(0, .16, 1.35); if (t.dragP) { A.sel = { kind: 'blokus', moves: A.view.moves, piece: p, ori: o }; setHold(p, o); t.setMarks(marks()); T.dirty(); } else t.pickUp(p, o); };
  t.flipTo = () => { if (!t.hold) return; const { p, o } = t.hold, k = sig(norm(ORI[p][o].map(([x, y]) => [-x, y]))), f = oris(p).find((q) => sig(ORI[p][q]) === k); if (f != null && f !== o) t.pickUp(p, f); };
  window.__bkPadRotate = canTurn ? t.turn : null; window.__bkPadFlip = t.hold ? t.flipTo : null;
  // ---- 駒の行き先
  const all = pieces(b), rest = tray >= 0 ? b.remaining[tray] || [] : [], mkP = (c, p) => () => { const q = t.piece(T.mesh(pieceGeo(p), t.pm[c]), '', { foot: 0 }); q.c = c; q.p = p; return q; };
  const old = new Map([...t.pieces.values()].map((p) => [p.slot, p])), w = new Map(), live = same && !reFit && !A.reduce;
  if (t.tc) { w.set('tray', { key: 'tray' + tray + vk, cell: null, pose: { p: t.tc.clone().setY(0), q: T.Q0 }, make: () => { const G = trayGeo(kind, tw, th), g = new THREE.Group(); T.mesh(G.top, t.M.top, { parent: g }); T.mesh(G.floor, t.M.floor, { parent: g, cast: false }); T.mesh(G.rim, t.M.rose, { parent: g }); T.mesh(G.line, t.dye[tray], { parent: g, cast: false }); T.mesh(G.pale, t.M.pale, { parent: g, cast: false }); return t.piece(g, '', { foot: 0 }); } });
    for (const p of rest) { const k = `T${tray}_${p}`, h = t.homes.get(p), q = old.get(k), soft = live && q && (t.soft.has(q) || (t.hold && t.hold.p === p)); w.set(k, { key: `${tray}_${p}`, cell: 'p' + p, pose: soft ? { p: q.g.position.clone(), q: q.g.quaternion.clone() } : { p: h.p, q: h.q }, make: mkP(tray, p) }); } }
  for (const q of all) w.set(`B${q.c}_${q.p}`, { key: `${q.c}_${q.p}`, cell: null, pose: onB(q.p, q.o, q.x, q.y), make: mkP(q.c, q.p) });
  const la = b.lastAction && b.lastAction.type === 'place' ? b.lastAction : null, lastP = la && all.find((q) => q.l.some(([x, y]) => y * n + x === la.cells[0])), one = live && A.view.moves === st.moves + 1; let end = 0;
  T.sync(t, w, { fresh: same && !reFit, speed: sp, reduce: A.reduce, glide: false, plan: (c) => {
    const lk = lastP && `B${lastP.c}_${lastP.p}`, z = one && lk && c.need(lk); if (z) {
      let p = c.take(`T${lastP.c}_${lastP.p}`), e = now; const to = z.pose, up = { p: to.p.clone().setY(OVER + H), q: to.q }; if (p) { p.segs = []; t.soft.delete(p); c.adopt(p, lk, z); } else { p = c.make(lk, z); const [sx, sz] = CORNER[lastP.c]; p.g.position.set(t.bc.x + sx * (E + (port ? .4 : .8)), 1.5, t.bc.z + sz * (E + (port ? 2.6 : sz < 0 ? 2.2 : 2.6))); p.g.quaternion.copy(T.yaw((sx * sz > 0 ? 1 : -1) * .9).multiply(to.q)); }
      const d = p.g.position.distanceTo(up.p); if (d > .12) { const far = d > 1.2, a = p.g.position.clone(), top = Math.max(a.y, 1.05) + (far ? .35 : 0), ax = V(up.p.z - a.z, 0, a.x - up.p.x).normalize(); e = t.go(p, up, { at: now, dur: (far ? Math.min(640, 300 + d * 34) : 170) * sp, hop: 0, ease: (u, x, f, o) => { const h = ss(0, 1, u), k = ss(0, .8, u); x.g.position.lerpVectors(f.p, o.p, h); x.g.position.y = far ? (1 - h) * (1 - h) * f.p.y + 2 * h * (1 - h) * top + h * h * o.p.y : f.p.y + (o.p.y - f.p.y) * h; x.g.quaternion.slerpQuaternions(f.q, o.q, k); if (far) x.g.quaternion.premultiply(tq.setFromAxisAngle(ax, -Math.sin(Math.PI * u) * .16)); } }) + 40 * sp; }
      end = settle(t, p, to, e, sp, lastP); const hit1 = (e - now) / sp + 105; clack(hit1, .3, 1.15); A.land((end - now) / sp - 22); }
    // 駒箱の入れ替え(1 人で 2 色を持つ小さい盤・交代で遊ぶ時): 前の箱が画面の外へ出て、次の箱が来る
    const off = port ? V(0, 0, 9) : V(10, 0, 0), go = (p, a, z, d, o) => t.go(p, z, Object.assign({ at: a, dur: d * sp, hop: 0, ease: 'plain' }, o)), s0 = Math.max(now, end) + 60 * sp, gone = [...c.left].filter((p) => /^(T|tray)/.test(p.slot)), come = c.miss.filter((m) => /^(T|tray)/.test(m[0]));
    if (gone.length && come.length && gone.some((p) => p.slot === 'tray')) { for (const p of gone) { c.left.delete(p); t.soft.delete(p); p.slot = null; p.cell = null; p.segs = []; go(p, s0, { p: p.g.position.clone().add(off), q: p.g.quaternion.clone() }, 300, { land: (q) => t.drop(q) }); } for (const [k, q] of come) { c.need(k); const p = c.make(k, q), z = q.pose; p.g.position.add(off); end = Math.max(end, go(p, s0 + 250 * sp, z, 340)); } }
  } });
  for (const p of t.pieces.values()) if (p.c != null) { const inT = p.slot && p.slot[0] === 'T'; p.g.material = inT && my && !by.has(p.p) ? t.pd[p.c] : t.pm[p.c]; if (!inT) t.soft.delete(p); }
  t.trayP = (p) => { for (const q of t.pieces.values()) if (q.slot === `T${tray}_${p}`) return q; return null; }; const held = t.hold && t.trayP(t.hold.p); if (held) { held.cell = null; t.soft.add(held); }
  // ---- 新しい対局: 駒を 1 つずつ箱に入れる
  if (!same && A.view.moves === 0 && !A.reduce) for (const p of t.pieces.values()) if (p.slot && p.slot[0] === 'T') { const z = { p: p.g.position.clone(), q: p.g.quaternion.clone() }, at = now + (120 + (z.p.x - t.tc.x + z.p.z - t.tc.z + 8) * 42 + T.rnd(p.p) * 90) * sp; p.g.visible = false; const e = t.go(p, z, { at, dur: 300 * sp, hop: 0, ease: (u, x) => { x.g.visible = true; const v = u < .72 ? 1 - (u / .72) ** 2 : 0, r = u < .72 ? 1 : 1 - ((u - .72) / .28) ** 2; x.g.position.set(z.p.x, z.p.y + v * 1.5 + r * .05, z.p.z); x.g.quaternion.setFromAxisAngle(T.Z, r * .07 * (p.p & 1 ? 1 : -1)).multiply(z.q); } }); end = Math.max(end, e); if (p.p % 2) clack((at - now) / sp + 216, .2 + T.rnd(p.p + 4) * .14, .95 + T.rnd(p.p + 9) * .4); }
  // ---- 決着: 勝った人の駒が、始めの角から順に跳ねる
  const win = A.view.outcome && A.view.outcome.winner; if (one && A.view.outcome && win >= 0) { const [cx, cz] = CORNER[Math.max(0, b.seatOfColor.indexOf(win))], l = [...t.pieces.values()].filter((p) => p.slot && p.slot[0] === 'B' && b.seatOfColor[p.c] === win && p.g).map((p) => [p, p.home.p]).sort((x, y) => Math.hypot(x[1].x - t.bc.x - cx * E, x[1].z - t.bc.z - cz * E) - Math.hypot(y[1].x - t.bc.x - cx * E, y[1].z - t.bc.z - cz * E)), s0 = Math.max(end, now) + 180 * sp; l.forEach(([p, z], i) => { const a = s0 + i * 62 * sp, q = p.home; for (let k = 0; k < 2; k++) end = Math.max(end, t.go(p, q, { at: a + k * 360 * sp, dur: 340 * sp, hop: 0, ease: (u, x) => { x.g.position.set(z.x, z.y + 4 * u * (1 - u) * (k ? .3 : .62), z.z); x.g.quaternion.copy(q.q); } })); if (i % 2 === 0) clack((a - now) / sp + 335, .24, .95 + i * .025); }); }
  if (end > now && !A.reduce) A.anim((end - now) / sp + 30);
  // ---- 印
  if (!t.hm) { t.hm = mk('#ffffff', .5); t.hl = mk('#ffffff', 1); t.lm = DYE.map((c, i) => mk(i === 1 ? '#5c2d06' : '#fff4d2', .96)); t.cm = NEAR.map((c) => mk(c, .5)); }
  t.hl.color.set(NEAR[Math.max(0, tray)]); t.hm.color.set(NEAR[Math.max(0, tray)]);
  const marks = () => { const M = []; if (lastP) { const r = rim(outline(lastP.l).map(([a, c]) => [(a - n / 2) * C, (c - n / 2) * C]), .07), m = new THREE.Mesh(P.strip(offs(r, -.066), offs(r, -.096), { y: RB + H + .003 }), t.lm[lastP.c]); m.position.copy(t.bc); m.renderOrder = 4; const g = new THREE.Group(); g.add(m); g.userData.mark = 'cap'; M.push(g); }
    if (t.hold && A.hints) { const s = new Set(); for (const pl of t.places.values()) pl.sq.forEach((q) => s.add(q.join())); const m = new THREE.Mesh(P.inlay([...s].map((k) => { const [x, z] = cellXZ(...k.split(',').map(Number)); return quad(x - .213, z - .213, x + .213, z + .213); }), { y: .003 }), t.cm[tray]); m.position.copy(t.bc); m.renderOrder = 3; const g = new THREE.Group(); g.add(m); g.userData.mark = 'can'; M.push(g); } return M; };
  t.setMarks(marks(), end > now ? end : 0); t.state = { h: A.handle, moves: A.view.moves, vk };
  // ---- 手に持った駒・指した駒の動き(毎コマ、行き先へなめらかに寄せる)
  t.fx = (tm) => { const dt = Math.min(.05, Math.max(.001, (tm - (t.fxAt || tm - 16)) / 1000)), w = 21 / Math.max(.4, sp); t.fxAt = tm; let on = false; const H1 = t.hold && t.trayP(t.hold.p);
    for (const p of [...t.soft]) { if (p.gone || !p.slot || p.slot[0] !== 'T') { t.soft.delete(p); continue; } if (p.segs.length) continue; const h = t.homes.get(p.p); let to = h; if (p === H1) { const pl = t.hk && t.hk[0] === 'm' && t.places.get(+t.hk.slice(1)); to = pl ? pl.pose : { p: V(h.p.x, HOLD, h.p.z), q: QO[p.p][t.hold.o] }; } else if (t.hk === 'p' + p.p) to = { p: V(h.p.x, h.p.y + .11, h.p.z), q: h.q };
      const g = p.g, drag = t.dragP === p, v = p.v || (p.v = { p: V(0, 0, 0), a: 0 }), dq = Math.min(1, Math.abs(g.quaternion.dot(to.q))), ang = 2 * Math.acos(dq), far = drag ? 0 : g.position.distanceTo(to.p); if (drag) v.p.set(0, 0, 0);
      if (A.reduce || (far < .003 && ang < .006 && v.p.length() < .05)) { if (!drag) g.position.copy(to.p); g.quaternion.copy(to.q); v.p.set(0, 0, 0); v.a = 0; if (to === h) t.soft.delete(p); continue; }
      on = true; if (!drag) { const go = tv.copy(to.p), dx = Math.hypot(go.x - g.position.x, go.z - g.position.z); if (dx > .5) go.y = Math.max(go.y, .78); for (const c of ['x', 'y', 'z']) { const [q, u] = damp(g.position[c] - go[c], v.p[c], w, dt); g.position[c] = go[c] + q; v.p[c] = u; } }
      if (ang > 1e-4) { const [q, u] = damp(ang, v.a, w, dt); v.a = u; g.quaternion.slerp(to.q, Math.min(1, Math.max(0, 1 - q / ang))); } }
    const r = document.querySelector('#boardwrap .bk-rot3'); if (r) r.style.opacity = t.hk && t.hk[0] === 'm' || t.dragP ? 0 : 1; return on; };
  // ---- 押す所
  let html = '<i class="bk-aim3" aria-hidden="true"></i>'; if (t.tc) for (const p of rest) { const h = t.homes.get(p), [w1, h1] = dim(p, h.o); html += T.hit(`data-bkpiece="${p}"`, [h.p.x, YT, h.p.z, w1 * C, h1 * C, .1], my && by.has(p), `ピース ${p + 1}${t.hold && t.hold.p === p && canTurn ? '・押すと向きが変わります' : ''}`); }
  if (t.hold) for (const pl of t.places.values()) { const [w1, h1] = dim(t.hold.p, t.hold.o); html += T.hit(`data-m="${pl.m}"`, [t.bc.x + pl.x, 0, t.bc.z + pl.z, w1 * C, h1 * C], true, '置く'); }
  if (canTurn) { const h = t.homes.get(t.hold.p), [w1, h1] = dim(t.hold.p, t.hold.o); html += `<span class="bk-rot3" data-at="${[h.p.x + w1 * C / 2 + .12, HOLD, h.p.z - h1 * C / 2 - .12].map((v) => v.toFixed(3)).join()}">${B.rot}</span>`; }
  if (my && A.legal.has(PASS) && t.tc) html += `<button class="bk-pass3" data-m="${PASS}" data-at="${t.tc.x},0,${t.tc.z}">パス</button>`; const note = B.note(b, A); if (note) html += `<span class="bk-note3" data-at="${t.bc.x},.1,${t.bc.z + E - .55}">${note}</span>`;
  const drag = my ? { can: (k) => k[0] === 'p' && by.has(+k.slice(1)), ok: (k, o) => o[0] === 'm' && t.places.has(+o.slice(1)), lift: .5, grip: (ty) => (ty === 'touch' ? V(0, 0, -.95) : V(0, 0, 0)), start: (k, p) => { const i = +k.slice(1); if (!t.hold || t.hold.p !== i) { const l = oris(i), h = t.homes.get(i).o, o = l.includes(h) ? h : l[0]; A.sel = { kind: 'blokus', moves: A.view.moves, piece: i, ori: o }; const was = t.hold && t.trayP(t.hold.p); setHold(i, o); if (was) t.soft.add(was); } t.dragP = p; t.soft.add(p); t.setMarks(marks()); }, cellAt: (q) => { const m = nearC(t, q.x - t.bc.x, q.z - t.bc.z); return m == null ? null : 'm' + m; }, drop: (k, o) => { t.dragP = null; A.play(+o.slice(1)); return true; }, cancel: (k) => { const p = t.trayP(+k.slice(1)); t.dragP = null; if (p) p.segs = []; A.redraw(); } } : null;
  T.board(t, A, html, (d) => { if (d.bkpiece != null) { if (!my) return; const p = +d.bkpiece; if (t.hold && t.hold.p === p) t.turn(); else if (by.has(p)) { clack(0, .22, 1.2); t.pickUp(p); } return; } if (d.m != null && A.legal.has(+d.m)) A.play(+d.m); }, { drag, keyOf: (d) => (d.bkpiece != null ? 'p' + d.bkpiece : 'm' + d.m) });
  if (held) t.btns.set('p' + t.hold.p, t.btns.get('p' + t.hold.p)); const root = document.querySelector('#boardwrap .t3view'); if (root) root.oncontextmenu = (e) => { e.preventDefault(); if (t.hold) t.turn(); };
  aimT = { t, n }; B.stuck(b, A, my && by.size === 0 && rest.length > 0); A.acts([]); return true;
}
const tq = new THREE.Quaternion(), tv = V(0, 0, 0);
/** 行き過ぎずに寄せるばね(差 x と速さ v → dt 秒後の差と速さ) */
function damp(x, v, w, dt) { const e = Math.exp(-w * dt), k = (v + w * x) * dt; return [(x + k) * e, (v - w * k) * e]; }
/** 置く: 片方の縁が先に着き、パタンと倒れて平らになる */
function settle(t, p, to, at, sp, q) {
  const [w, h] = dim(q.p, q.o), s = q.p % 2 ? 1 : -1, side = w >= h, ext = (side ? w : h) * C / 2 - .02, th = Math.min(.19, .16 / ext), ax = side ? V(0, 0, s) : V(s, 0, 0);
  return t.go(p, to, { at, dur: 215 * sp, hop: 0, ease: (u, x, f, o) => { const k = .5, y0 = f.p.y - o.p.y - ext * Math.sin(th); let a, y; if (u < k) { const v = u / k; a = th * ss(0, .8, v); y = o.p.y + ext * Math.sin(a) + Math.max(0, y0) * (1 - v * v) + ext * (Math.sin(th) - Math.sin(a)) * (1 - v); } else { const v = (u - k) / (1 - k); a = th * (1 - v * v); y = o.p.y + ext * Math.sin(a); } x.g.position.set(o.p.x, y, o.p.z); x.g.quaternion.setFromAxisAngle(ax, a).multiply(o.q); } });
}
/** 相手のカーソルが指す所 */
export function aim(mv) { if (!aimT || mv === PASS) return null; const { t, n } = aimT, d = decodeBlokusMove(mv, n), e = document.querySelector('#boardwrap .bk-aim3'); if (!e || !ORI[d.pieceIdx] || !ORI[d.pieceIdx][d.oriIdx]) return null; const [w, h] = dim(d.pieceIdx, d.oriIdx), [x, y] = T.toRegion(V(t.bc.x + (d.x + w / 2 - n / 2) * C, 0, t.bc.z + (d.y + h / 2 - n / 2) * C)); e.style.left = x * 100 + '%'; e.style.top = y * 100 + '%'; return [e]; }
export const defs = (k, v) => [defOf((v && v.boardSize) || 20)];
