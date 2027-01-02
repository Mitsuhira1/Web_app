/* コリドールの場面(2026-12-29 作り直し): 無垢板の卓に、寄せ木の盤。81 枚のマスは桜と、4 枚はぎのくるみの市松(素材 assets/table3d/yosegi.webp)で、真ん中に星の象嵌。
 * 枠は紫檀に真ちゅうの線と三角の象嵌。着く辺の三角は、着く人の色に染めた木。マスのあいだの溝に、楓の壁を本当に差し込む。
 * まだ使っていない壁は、盤の横(縦長の画面では上下)の台に立ててある。置く時はそこから 1 枚抜いて、溝の上で向きを変えて落とす。
 * 溝を指すと、その向きの壁の見本が出る。台の壁や自分のコマは、つまんで運んでも置ける。
 * 長さの単位 = となりのマスとの間。マスの上の面が y = 0。自分の出発する辺が、いつも手前。 */
import * as T from './table3d.mjs';
import * as P from './t3-parts.mjs';
const { THREE, V, ss } = T, GD = .17, TB = -.5, CW = .845, WL = 1.8, WT = .13, WH = .7, WY = -GD, WTOP = WY + WH, RH = .36, SP = .5, RACK = TB + RH - .19;
const FY = .035, half = (n, port) => (port ? [5.16, 7.62] : [7.68, 5.16]);
/** 向き(r = 自分の席)に合わせた、マス・角の場所 */
const tf = (r, x, y) => (r === 1 ? [8 - x, 8 - y] : r === 2 ? [y, 8 - x] : r === 3 ? [8 - y, x] : [x, y]), tc = (r, x, y) => (r === 1 ? [9 - x, 9 - y] : r === 2 ? [y, 9 - x] : r === 3 ? [9 - y, x] : [x, y]);
const START = [[4, 8], [4, 0], [0, 4], [8, 4]], SIDE = (r, s) => { const [x, y] = tf(r, ...START[s]); return y === 8 ? 0 : y === 0 ? 1 : x === 0 ? 2 : 3; }; // 0 手前・1 奥・2 左・3 右
/** 台の中の i 枚目の壁の場所。横長の画面: 右に手前と右の人、左に奥と左の人。縦長: 下に手前と左、上に奥と右 */
function rackAt(side, i, n, port) { const cnt = n === 2 ? 10 : 5; if (!port) { const x = side === 0 || side === 3 ? 6.42 : -6.42, z = side === 0 || side === 2 ? 4.66 - i * SP : -4.66 + i * SP; return V(x, RACK, z); } const z = side === 0 || side === 2 ? 6.38 : -6.38, x = n === 2 ? (i - (cnt - 1) / 2) * SP * (side ? -1 : 1) : side === 0 || side === 3 ? 4.66 - i * SP : -4.66 + i * SP; return V(x, RACK, z); }
const wood = (name, color, o = {}) => T.phy(Object.assign({ map: T.tex(name), color, roughness: .42, clearcoat: .35, clearcoatRoughness: .22 }, o)), COL = ['#a62d1c', '#27518f', '#2c7440', '#d08f28'];
let WG = null, PG = null, WM = null, PM = [], BR = null;
const paint = (g, c) => { const n = g.attributes.position.count, a = new Float32Array(n * 3), q = new THREE.Color(c); for (let i = 0; i < n; i++) q.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; }, swap = (g) => { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getY(i), u.getX(i)); return g; };
/** 壁: 楓の板。上の面に、くるみの線と真ん中の鋲の象嵌(2 マスぶんの真ん中が分かる)。木目は長い方へ */
const wallGeo = () => WG || (WG = (() => {
  const b = swap(T.loft(T.rounded(T.rectPts(WL, WT), .035, 5), [{ y: 0, d: .02 }, { y: .03, d: 0 }, { y: WH - .05, d: 0 }, { y: WH - .028, d: .005, a: .4 }, { y: WH - .008, d: .018, a: 1 }, { y: WH, d: .034, a: 1.57 }], { uvs: .42 })), t = WH + .0025, w = .014;
  const l = P.inlay([[[-.82, -w], [-.07, -w], [-.07, w], [-.82, w]], [[.07, -w], [.82, -w], [.82, w], [.07, w]], ...[[0, .038]].map(([x, r]) => T.circlePts(r, 20).map(([a, c]) => [x + a, c]))], { y: t, uvs: .3 });
  const g = T.merge([b, l]), nb = b.attributes.position.count, c = paint(g, '#ffffff').attributes.color; const q = new THREE.Color('#5a3018'); for (let i = nb; i < c.count; i++) q.toArray(c.array, i * 3); return g;
})());
/** コマ: ろくろで引いた、色漆の木。すそと首に真ちゅうの輪 */
function pawnGeo() {
  if (PG) return PG; const head = [], r = .222, y = .9, NH = T.sm(20, 12); for (let i = 0; i <= NH; i++) { const a = -Math.PI * .31 + Math.PI * .81 * i / NH; head.push([Math.cos(a) * r, y + Math.sin(a) * r]); }
  const ring = (R, h, t) => T.lathe(Array.from({ length: T.sm(12, 6) + 1 }, (_, i) => { const a = -Math.PI / 2 + i / T.sm(12, 6) * Math.PI; return [R + Math.cos(a) * t, h + Math.sin(a) * t]; }), T.sm(48, 30));
  return PG = { body: T.lathe([...T.curve([[0, 0], [.3, 0, 'c'], [.325, .02], [.33, .05], [.318, .085], [.29, .1, 'c'], [.285, .13], [.268, .165], [.232, .215], [.19, .30], [.16, .42], [.145, .56], [.142, .63, 'c'], [.18, .645], [.192, .665], [.176, .69, 'c']], T.sm(6, 3)), ...head], T.sm(56, 32)), gold: T.merge([ring(.292, .112, .02), ring(.146, .625, .021)]) };
}
const pawnMat = (s) => PM[s] || (PM[s] = P.dyed(COL[s], { roughness: .26, clearcoat: 1, clearcoatRoughness: .06 }));
const pawn = (s) => { const g = new THREE.Group(), G = pawnGeo(); T.mesh(G.body, pawnMat(s), { parent: g }); T.mesh(G.gold, BR || (BR = P.brass()), { parent: g }); return g; };
/** 三角の象嵌の帯。長さ L・幅 w・歯の数 n。原点が真ん中、三角の先は +z。[下地, 三角] */
const teeth = (L, w, n) => { const h = L / n, x0 = -L / 2; return [P.inlay([[[x0, -w / 2], [-x0, -w / 2], [-x0, w / 2], [x0, w / 2]]], { y: 0, uvs: .4, turn: true }), P.inlay(Array.from({ length: n }, (_, i) => [[x0 + i * h, -w / 2], [x0 + (i + 1) * h, -w / 2], [x0 + (i + .5) * h, w / 2 - .012]]), { y: .001, uvs: .6 })]; };
const def = {
  name: 'quoridor', phone: 1536, ink: ['#2b2118', '#463721'], bg: '#e8d9bd', light: { at: [-8, 12.5, -6.5], key: 2.55, color: '#fff0d8', fill: .5, sky: '#fffaf2', ground: '#a98a63', env: .5, span: 11, soft: 2.6 }, finish: { up: 1.08 },
  need() { for (const n of ['walnut', 'maple', 'rosewood', 'yosegi']) T.tex(n); },
  build(sc) {
    P.ground(sc, TB, 'linen', '#e8d9bd'); WM = T.phy({ map: T.tex('maple'), color: '#fffaf0', vertexColors: true, roughness: .36, clearcoat: .4, clearcoatRoughness: .2, emissive: '#c08a58', emissiveIntensity: .42, emissiveMap: T.tex('maple') });
    // 溝の底・マス(81 枚。寄せ木の 16 枚から選び、向きを変える)
    sc.add(T.mesh(T.flat(9.2, 9.2), wood('walnut', '#3c2820', { roughness: .85, clearcoat: 0 }), { at: [0, -GD, 0], cast: false }));
    const g = T.slab(T.rectPts(CW, CW), .05, -GD, 0, .03, { seg: T.sm(5, 2), base: false }), all = [], pos = g.attributes.position; for (let y = 0; y < 9; y++) for (let x = 0; x < 9; x++) {
      const c = g.clone(), u = c.attributes.uv, k = Math.floor(T.rnd(x * 11 + y * 5 + 2) * 8), mid = x === 4 && y === 4, lt = !((x + y) % 2), v = mid ? 15 : lt ? 8 + k % 7 : k, f = mid ? 0 : lt ? (T.rnd(x + y * 13) < .5 ? 2 : 0) : Math.floor(T.rnd(x * 3 + y * 7) * 4);
      for (let i = 0; i < u.count; i++) { let a = pos.getX(i) / CW, b = pos.getZ(i) / CW; for (let q = 0; q < f; q++) [a, b] = [-b, a]; u.setXY(i, (v % 4 + .5 + a * .992) / 4, 1 - (Math.floor(v / 4) + .5 + b * .992) / 4); } c.translate(x - 4, 0, y - 4); all.push(c); }
    sc.add(T.mesh(T.merge(all), wood('yosegi', '#fff6ea', { roughness: .34, clearcoat: .5, clearcoatRoughness: .16 })));
    // ふち: 紫檀。内と外に玉ぶち、あいだの平らな所に象嵌
    const F = FY; sc.add(T.mesh(P.moulding(9.06, 9.06, [[0, -GD], [0, F - .01], [.012, F + .018], [.04, F + .03], [.068, F + .018], [.08, F, 1], [.405, F, 1], [.418, F + .02], [.448, F + .034], [.48, F + .02], [.495, F - .025, 1], [.51, F - .05, 1], [.535, F - .065], [.565, F - .12], [.57, F - .2], [.57, TB + .09], [.55, TB + .03], [.52, TB]], { r0: .03, r1: .26, seg: 10, uvs: .2 }), wood('rosewood', '#e3b99c', { roughness: .32, clearcoat: .6, clearcoatRoughness: .14 })));
    for (const q of [.096, .374]) sc.add(T.mesh(P.moulding(9.06, 9.06, [[q, F + .001], [q + .004, F + .006], [q + .012, F + .006], [q + .016, F + .001]], { r0: .02, r1: .02, seg: 4 }), BR || (BR = P.brass()), { cast: false }));
    // 角: 黒い木の四角に星
    const c0 = 4.53 + .243, eb = P.lay(wood('walnut', '#4a3026')), cs = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => [x * c0, z * c0]); sc.add(T.mesh(P.inlay(cs.map(([x, z]) => [[x - .122, z - .122], [x + .122, z - .122], [x + .122, z + .122], [x - .122, z + .122]]), { y: F + .001 }), eb, { cast: false }));
    const st = cs.map((at) => P.star(.112, { y: F + .002, at })); sc.add(T.mesh(T.merge(st.map((q) => q[0])), P.lay(wood('maple', '#ffffff'), 2), { cast: false })); sc.add(T.mesh(T.merge(st.map((q) => q[1])), P.lay(wood('maple', '#c98a55'), 2), { cast: false }));
    sc.mats = { ground: P.lay(wood('maple', '#fff4e2')), dull: P.lay(wood('maple', '#c9905c')), plain: P.lay(wood('walnut', '#a97f64'), 2) };
  },
  view({ port, sc }) { const n = sc.n || 2, [X, Z] = half(n, port); return { pitch: 1.2, fov: 16, pts: [[-X, 0, -Z], [X, 0, -Z], [-X, 0, Z], [X, 0, Z], [-X, TB, Z], [X, TB, Z]], pad: [.004, .006, .006, .006], key: String(port) + n }; },
  /** 溝の近く = その溝の向きの壁。マスの真ん中 = 進めるマス(コマを選んでいる時・運んでいる時) */
  cell(ray, t, on, cx, cy) {
    const p = on(cx, cy, t.dragW ? .2 : 0), r = t.rot || 0; if (!p) return null; const u = p.x + 4.5, v = p.z + 4.5, back = (f, a, b, m) => { for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) { const [q, w] = f(r, x, y); if (q === a && w === b) return [x, y]; } return null; };
    const gx = Math.max(1, Math.min(8, Math.round(u))), gz = Math.max(1, Math.min(8, Math.round(v))), fx = Math.abs(u - gx), fz = Math.abs(v - gz), inside = u > -.35 && v > -.35 && u < 9.35 && v < 9.35, tight = Math.min(fx, fz) < .16; if (!inside) return null;
    if (t.pawnMode && (t.dragP || !tight || !t.canWall)) { const c = back(tf, Math.max(0, Math.min(8, Math.floor(u))), Math.max(0, Math.min(8, Math.floor(v))), 9); return c && 'm' + (c[1] * 9 + c[0]); }
    if (!t.canWall && !t.dragW) return null; const c = back((q, x, y) => tc(q, x + 1, y + 1), gx, gz, 8); if (!c) return null;
    const horiz = Math.abs(fx - fz) < .07 && t.want && t.want.xy === c.join() ? t.want.h : fz < fx, vert = horiz === (r >= 2); t.want = { xy: c.join(), h: horiz, v: vert, at: performance.now() }; return 'h' + c.join() + ',' + (vert ? 1 : 0);
  },
  hover(k, t) {
    if (k[0] === 'm') { const c = +k.slice(1); return T.mark('hover', t.cellAt(c % 9, Math.floor(c / 9), .012), { w: 1, d: 1 }); } if (k[0] === 'p') { const p = t.b.pawns[+k.slice(1)]; return T.mark('hover', t.cellAt(p.x, p.y, .012), { w: 1, d: 1 }); }
    if (k[0] !== 'h') return null; const [x, y, v = 0] = k.slice(1).split(',').map(Number), w = t.wallPose(x, y, !!v), g = new THREE.Group(); if (t.dragW) t.dragQ = w.q; if (t.gk === [x, y, v].join() && !t.dragW) return g; const ok = t.ok(x, y, !!v), m = ghostWall(ok, .55); m.position.copy(w.p); m.quaternion.copy(w.q); g.add(m); return g;
  },
  cancel(t) { t.ui.set(null); t.A.redraw(); },
};
/** 仮の壁: 指しているだけの時はうすく、押して選んだ時は濃く。置けない所は赤 */
const GM = new Map(); function ghostWall(ok, op) { const k = ok + '_' + op; if (!GM.has(k)) GM.set(k, T.std({ color: ok ? '#ffdb98' : '#d1291f', emissive: ok ? '#7a5426' : '#6b100a', emissiveIntensity: .6, roughness: .6, transparent: true, opacity: op, depthWrite: false })); const m = new THREE.Mesh(wallGeo(), GM.get(k)); m.renderOrder = 5; return m; }
/** 台: 壁を立てる溝のある紫檀の台(溝は本当に彫ってある)。外側に、その人の色の三角の象嵌 */
let RG = new Map(); function rackGeo(cnt) {
  if (RG.has(cnt)) return RG.get(cnt); const L = cnt * SP + .3, W = 2.24, y1 = TB + RH, sw = WT + .035, box = (x, z, w, d, y0, y, r = .02, v = .014) => { const g = T.slab(T.rectPts(w, d), r, y0, y, v, { uvs: .26 }); g.translate(x, 0, z); return g; }, l = [];
  l.push(T.slab(T.rectPts(W + .07, L + .07), .09, TB, TB + .1, .035, { uvs: .26 }), box(0, 0, W - .04, L - .04, TB + .08, RACK, .05));
  const x0 = -WL / 2 - .02, x1 = WL / 2 + .02; l.push(box((-W / 2 + x0) / 2, 0, x0 + W / 2, L, TB + .08, y1, .04, .02), box((W / 2 + x1) / 2, 0, W / 2 - x1, L, TB + .08, y1, .04, .02)); // 両わき
  const z = (i) => (i - (cnt - 1) / 2) * SP, e = z(cnt - 1) + sw / 2; for (const q of [-1, 1]) l.push(box(0, q * (e + L / 2) / 2, x1 - x0 + .02, L / 2 - e, TB + .08, y1 - .012)); for (let i = 0; i < cnt - 1; i++) l.push(box(0, z(i + .5), x1 - x0 + .02, SP - sw, TB + .08, y1 - .012));
  const g = { body: T.merge(l), L, W, x: (W / 2 + x1) / 2 }; RG.set(cnt, g); return g;
}
function racks(t, b, r, port) {
  if (t.rackG) t.root.remove(t.rackG); const G = t.rackG = new THREE.Group(), cnt = b.n === 2 ? 10 : 5, R = rackGeo(cnt), Mx = t.mats, dye = (s) => t['dy' + s] || (t['dy' + s] = P.lay(P.dyed(COL[s], { map: T.tex('maple'), roughness: .3 }), 2)), rose = t.rose || (t.rose = wood('rosewood', '#e3b99c', { roughness: .34, clearcoat: .5, clearcoatRoughness: .16 }));
  for (let s = 0; s < b.n; s++) {
    const side = SIDE(r, s), a = rackAt(side, 0, b.n, port), z = rackAt(side, cnt - 1, b.n, port), c = a.clone().add(z).multiplyScalar(.5), g = new THREE.Group(); g.position.set(c.x, 0, c.z); if (port) g.rotation.y = Math.PI / 2 * (c.z > 0 ? -1 : 1); else if (c.x < 0) g.rotation.y = Math.PI; // 局所座標: x+ が盤の外側、z が並び
    g.add(T.mesh(R.body, rose)); const [u, v] = teeth(R.L - .12, .125, cnt * 4), h = new THREE.Group(); h.add(T.mesh(u, Mx.ground, { cast: false }), T.mesh(v, dye(s), { cast: false })); h.position.set(R.x, TB + RH + .001, 0); h.rotation.y = Math.PI / 2; g.add(h); G.add(g);
  }
  // 枠の象嵌: 着く辺は、着く人の色。ほかの辺は、くるみ
  const goal = [[[0, 0], [9, 0]], [[0, 9], [9, 9]], [[9, 0], [9, 9]], [[0, 0], [0, 9]]], own = {}; for (let s = 0; s < b.n; s++) { const [p, q] = goal[s].map((c) => tc(r, ...c)); own[p[1] === q[1] ? (p[1] ? 'b' : 't') : p[0] ? 'r' : 'l'] = s; }
  for (const [k, x, z, ry] of [['b', 0, 1, 0], ['t', 0, -1, Math.PI], ['r', 1, 0, Math.PI / 2], ['l', -1, 0, -Math.PI / 2]]) { const [u, v] = teeth(9.06, .244, 27), h = new THREE.Group(), s = own[k], d = 4.53 + .243; h.add(T.mesh(u, s == null ? Mx.dull : Mx.ground, { cast: false }), T.mesh(v, s == null ? Mx.plain : dye(s), { cast: false })); h.position.set(x * d, FY + .001, z * d); h.rotation.y = ry; G.add(h); }
  t.applyEnv(G); t.add(G);
}
export function render(b, A) {
  const Q = window.QUORI; if (!Q) return false; const t = T.show(def, A); if (!t) return false; const ui = t.ui = Q.ui(b, A), r = b.me >= 0 ? b.me : 0, port = t.port, now = performance.now(), sp = A.speed, st = t.state, turnQ = T.yaw(Math.PI / 2);
  if (t.n !== b.n) { t.n = b.n; } t.rot = r; t.b = b; t.canWall = ui.canWall; t.pawnMode = ui.pawnSel; t.dragP = t.dragW = null; t.dragQ = null; t.want = t.want || null; t.ok = (x, y, v) => A.legal.has(ui.code({ x, y, vertical: v }));
  const rk = [b.n, r, port].join(); if (t.rk !== rk || !t.rackG) { t.rk = rk; racks(t, b, r, port); }
  const cellAt = t.cellAt = (x, y, h = 0) => { const [a, c] = tf(r, x, y); return V(a - 4, h, c - 4); }, wallPose = t.wallPose = (x, y, v, h = WY) => { const [a, c] = tc(r, x + 1, y + 1); return { p: V(a - 4.5, h, c - 4.5), q: v === (r >= 2) ? T.Q0 : turnQ, floor: -GD }; };
  const stock = (s, i) => ({ p: rackAt(SIDE(r, s), i, b.n, port), q: port ? turnQ : T.Q0, floor: TB + RH }), mkWall = () => t.piece(T.mesh(wallGeo(), WM), '', { foot: 0 }), wk = (w, v) => 'W' + ui.code({ x: w.x, y: w.y, vertical: v });
  const wants = (bd, sel) => { const m = new Map(); bd.pawns.forEach((p, s) => m.set('p' + s, { key: 'p' + s, cell: 'p' + s, pose: { p: cellAt(p.x, p.y, sel === s ? .2 : 0), q: T.Q0, floor: 0 }, make: () => t.piece(pawn(s), '', { foot: .84 }) })); for (const [l, v] of [[bd.hWalls, false], [bd.vWalls, true]]) for (const w of l) m.set(wk(w, v), { key: 'wall', cell: null, pose: wallPose(w.x, w.y, v), make: mkWall }); bd.wallsLeft.forEach((n, s) => { for (let i = 0; i < n; i++) m.set('S' + s + '_' + i, { key: 'wall', cell: s === b.me ? 'stock' : null, pose: stock(s, i), make: mkWall }); }); return m; };
  let fresh = st && st.h === A.handle && st.b.n === b.n && t.pieces.size > 0; const la = b.lastAction, one = fresh && la && A.view.moves === st.moves + 1;
  if (fresh && st.rk !== rk) { T.sync(t, wants(st.b, null), { fresh: false }); fresh = one; } let end = 0;
  T.sync(t, wants(b, ui.pawnSel ? b.me : null), { fresh, speed: sp * .55, reduce: A.reduce, plan: !one ? null : (c) => {
    if (la.type === 'wall') {
      const k = wk(la, la.vertical), w = c.need(k), p = c.take('S' + la.seat + '_' + b.wallsLeft[la.seat]); if (!w || !p) { if (w) c.miss.push([k, w]); return; } c.adopt(p, k, w); const z = w.pose, up = (h) => ({ p: V(z.p.x, h, z.p.z), q: z.q, floor: -GD }); let e = now;
      if (st.dragged) e = t.go(p, up(.3), { at: e, dur: 90 * sp, hop: 0, ease: 'plain' }); else { const a = p.g.position; e = t.go(p, { p: V(a.x, a.y + .95, a.z), q: p.g.quaternion.clone(), floor: TB + RH }, { at: e, dur: 190 * sp, hop: 0, ease: 'plain' }); e = t.go(p, up(.85), { at: e, dur: 370 * sp, hop: .45, ease: 'plain' }); }
      const d0 = st.dragged ? .3 : .85; end = t.go(p, z, { at: e, dur: 150 * sp, hop: 0, ease: (u, x) => { x.g.position.set(z.p.x, u < .74 ? d0 + (WY - d0) * (u / .74) ** 2 : WY + Math.sin((u - .74) / .26 * Math.PI) * .035, z.p.z); x.g.quaternion.copy(z.q); } }); A.land((e - now) / sp + 105); return;
    }
    const w = wants(b, null).get('p' + la.seat), p = [...t.pieces.values()].find((q) => q.slot === 'p' + la.seat); if (!p || !w) return; const o = st.b.pawns[la.seat], a = cellAt(o.x, o.y), z = w.pose, dist = Math.hypot(a.x - z.p.x, a.z - z.p.z), ax = V(z.p.z - a.z, 0, a.x - z.p.x).normalize(), far = dist > 1.2; p.segs = []; if (!st.dragged && p.g.position.distanceTo(a) > .5) p.g.position.copy(a);
    const e = t.go(p, z, { at: now, dur: (st.dragged ? 140 : far ? 560 : 360) * sp, hop: st.dragged ? 0 : far ? 1.3 : .42, ease: far ? 'plain' : 'hand' }); A.land((e - now) / sp - 25); end = t.go(p, z, { at: e, dur: 240 * sp, hop: 0, ease: (u, x) => { x.g.position.copy(z.p); x.g.quaternion.setFromAxisAngle(ax, Math.sin(u * Math.PI * 3) * (st.dragged ? .03 : .075) * (1 - u)); } });
    if (A.view.outcome && !A.reduce) for (let n = 0; n < 3; n++) { const s = end + (n ? 0 : 120 * sp); end = t.go(p, z, { at: s, dur: 360 * sp, hop: 0, ease: (u, x) => { x.g.position.set(z.p.x, 4 * u * (1 - u) * (n === 1 ? .95 : .6), z.p.z); x.g.quaternion.copy(T.yaw(n === 1 ? u * Math.PI * 2 : 0)); } }); A.sfx('WOOD', (end - now) / sp - 15, { volume: .5, rate: 1.1 + n * .1 }); }
  } });
  // 新しい対局: 壁を台へ 1 枚ずつ立てていき、最後にコマを置く
  if (!fresh && A.view.moves === 0 && !A.reduce) { const D0 = (p, at, h, d) => { const z = { p: p.g.position.clone(), q: p.g.quaternion.clone(), floor: p.floor }; p.g.visible = false; t.ground(p); return t.go(p, z, { at, dur: d * sp, hop: 0, ease: (u, x) => { x.g.visible = true; x.g.position.set(z.p.x, z.p.y + (u < .7 ? h * (1 - (u / .7) ** 2) : Math.sin((u - .7) / .3 * Math.PI) * h * .035), z.p.z); } }); }; const cnt = b.n === 2 ? 10 : 5;
    for (const p of [...t.pieces.values()]) { const m = /^S(\d)_(\d+)$/.exec(p.slot || ''); if (m) { const at = now + (90 + +m[2] * (b.n === 2 ? 58 : 90) + +m[1] * 22) * sp; end = Math.max(end, D0(p, at, 1.7, 260)); if (m[1] === '0') A.sfx('WOOD', (at - now) / sp + 180, { volume: .3, rate: 1.15 + T.rnd(+m[2]) * .2 }); } }
    for (const p of t.pieces.values()) if (/^p/.test(p.slot || '')) { const s = +p.slot[1], at = now + (150 + cnt * (b.n === 2 ? 58 : 90) + s * 130) * sp; end = Math.max(end, D0(p, at, 1.5, 300)); A.sfx('WOOD', (at - now) / sp + 205, { volume: .55, rate: .95 + s * .06 }); } }
  // ---- 印
  const M = [], gh = ui.ghost; t.gk = gh ? [gh.x, gh.y, gh.vertical ? 1 : 0].join() : ''; if (la && la.type === 'wall') { const w = wallPose(la.x, la.y, la.vertical, WTOP + .005), m = T.mark('cap', w.p, { w: 1.7 / .93, d: .062 / .93, color: COL[la.seat], op: 1 }); m.quaternion.copy(w.q); M.push(m); } else if (la) {
    // 動いたコマの足もとの輪と、動いてきた道の点
    const p = b.pawns[la.seat], z = cellAt(p.x, p.y, .01), c = '#fff0c4'; M.push(T.mark('last', z, { shape: 'spot', r: .415, color: c, op: .95 })); const f = la.from == null ? null : typeof la.from === 'number' ? [la.from % 9, Math.floor(la.from / 9)] : Array.isArray(la.from) ? la.from : [la.from.x, la.from.y];
    if (f) { const a = cellAt(...f, .01), L = a.distanceTo(z), n = Math.round((L - .42) / .19); M.push(T.mark('last', a, { shape: 'spot', r: .2, color: c, op: .8 })); for (let i = 1; i < n; i++) { const d = .2 + (L - .62) * i / n; M.push(T.mark('from', a.clone().lerp(z, d / L), { shape: 'spot', r: .032, color: c, op: .85 })); } }
  }
  if (gh) { const w = wallPose(gh.x, gh.y, gh.vertical), ok = A.legal.has(ui.mv), m = new THREE.Group(), q = ghostWall(ok, .82); q.position.copy(w.p); q.quaternion.copy(w.q); m.add(q); m.userData.mark = 'ghost'; M.push(m); }
  const me = b.pawns[r], legal = [...A.legal].filter((m) => m < 100), dots = () => legal.map((m) => { const x = m % 9, y = Math.floor(m / 9), jump = Math.abs(x - me.x) + Math.abs(y - me.y) > 1; return T.mark('can', cellAt(x, y, .012), { shape: 'spot', r: jump ? .27 : .16, ring: jump, color: '#fff1d2', op: .82 }); }); if (ui.pawnSel) M.push(T.mark('sel', cellAt(me.x, me.y, .012), { w: 1, d: 1 }), ...dots());
  t.setMarks(M, end > now ? end : 0); if (end > now && !A.reduce) A.anim((end - now) / sp + 30); t.state = { h: A.handle, b, moves: A.view.moves, rk, dragged: false };
  // 運んでいる壁は、指した溝の向きへくるっと回す
  t.fx = () => { if (t.dragW && t.dragQ) t.dragW.g.quaternion.slerp(t.dragQ, .28); return !!t.dragW; };
  // ---- 押す所
  let html = ''; if (ui.canWall) for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const p = wallPose(x, y, false).p; html += T.hit(`data-qdhit="${x},${y}"`, [p.x, 0, p.z, .5, .5], true, '壁の場所'); } if (ui.canWall) { const c = b.n === 2 ? 10 : 5, p = rackAt(SIDE(r, b.me), 0, b.n, port).add(rackAt(SIDE(r, b.me), c - 1, b.n, port)).multiplyScalar(.5), l = c * SP; html += T.hit('data-qdstock="1"', [p.x, 0, p.z, port ? l : 2, port ? 2 : l], true, '残りの壁'); }
  b.pawns.forEach((p, s) => { const c = cellAt(p.x, p.y); html += T.hit(`data-qpawn="${s}"`, [c.x, 0, c.z, .8, .8, .5], ui.mine && s === b.me, 'コマ').replace('class="t3b"', `class="t3b${ui.mine && s === b.me ? ' qd-pawn me' : ''}"`); });
  if (ui.pawnSel) for (const m of legal) { const c = cellAt(m % 9, Math.floor(m / 9)); html += T.hit(`data-m="${m}"`, [c.x, 0, c.z, .94, .94], true, '進む'); }
  if (!A.view.outcome && b.turn !== b.me && A.view.legal) for (const m of A.view.legal) { if (m < 100) { const c = cellAt(m % 9, Math.floor(m / 9)); html += T.hit(`data-m="${m}"`, [c.x, 0, c.z, .6, .6], false); } else { const i = m - 100, v = i % 2, k = (i - v) / 2, w = wallPose(k % 8, Math.floor(k / 8), !!v), hz = w.q === T.Q0; html += T.hit(`data-m="${m}"`, [w.p.x, 0, w.p.z, hz ? WL : WT, hz ? WT : WL], false); } }
  const mvOf = (o) => { if (o[0] === 'm') return +o.slice(1); const [x, y, v] = o.slice(1).split(',').map(Number); return ui.code({ x, y, vertical: !!v }); };
  const drag = ui.mine ? { can: (k) => k === 'stock' || k === 'p' + b.me, ok: (k, o) => (k === 'stock' ? o[0] === 'h' && o.split(',').length === 3 : o[0] === 'm') && A.legal.has(mvOf(o)), lift: .55, start: (k, p) => { if (k === 'stock') { t.dragW = p; t.dragQ = p.g.quaternion.clone(); t.pawnMode = false; t.setMarks(M.filter((m) => !/can|sel|ghost/.test(m.userData.mark))); } else { t.dragP = p; t.pawnMode = true; t.setMarks([...M.filter((m) => !/can|sel|ghost/.test(m.userData.mark)), ...dots()]); } }, drop: (k, o) => { t.state.dragged = true; ui.set(null); t.dragW = t.dragP = null; A.play(mvOf(o)); return true; }, cancel: () => { t.dragW = t.dragP = null; ui.set(null); A.redraw(); } } : null;
  T.board(t, A, html, (d) => { const w = t.want; ui.tap(d, !!(d.qdhit && w && w.xy === d.qdhit && performance.now() - w.at < 500 && w.v)); }, { drag, keyOf: (d) => (d.qdhit ? 'q' + d.qdhit : d.qdstock ? 'stock' : d.qpawn != null ? 'p' + d.qpawn : 'm' + d.m) });
  for (const [k, e] of [...t.btns]) if (k[0] === 'q') { t.btns.set('h' + k.slice(1) + ',0', e); t.btns.set('h' + k.slice(1) + ',1', e); } // 溝の向きごとの名前
  ui.acts(); return true;
}
export const defs = () => [def];
