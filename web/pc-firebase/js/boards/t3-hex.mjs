/* ヘックスの場面(2026-12-29): くるみの四角い台に、ひし形のマス。六角の板を 1 枚ずつ並べ、4 つの辺に赤と青の漆の帯をはめる(赤 = 上と下、青 = 左と右)。
 * 作り直し(同じ日、「安っぽい」の指摘): 六角の寄せ木のマス(素材 hexwood.webp)、辺はマスのギザギザにかみ合う 2 色の染め木、紫檀の玉ぶち・真ちゅうの線・くぼみのまわりの三角の象嵌、石は染めた木の六角の駒。
 * 台の大きさと形は、平面の盤と同じ(ユーザーの指摘「盤面小さくなってない?」で直した。斜めから見る角度も浅くして、縦に縮まないようにしている)。
 * 石は六角のまんじゅう形。台のあいている 2 つの角に彫った丸いくぼみから取って置く。つながって勝つと、辺から辺へ順にはねて金の縁が残る。
 * 長さの単位 = となりのマスとの間。盤の上の面が y = 0。縦長の画面は x と z を入れ替えた盤(赤 = 上と下は同じ)。 */
import * as T from './table3d.mjs';
import * as P from './t3-parts.mjs';
import * as K from './t3-dice.mjs';
const { THREE, V, ss } = T, S3 = Math.sqrt(3) / 2, CR = 1 / Math.sqrt(3), RT = -.62, A0 = CR + .075, A1 = A0 + .3, WR = 1.04, SR = .455, SH = .3, COL = ['#a8281c', '#26508f'], DYE = [['#b03525', '#8a261a'], ['#2f5f9f', '#234877']], TY = .058;
const hexPts = (r, port) => Array.from({ length: 6 }, (_, i) => { const a = Math.PI / 3 * i + (port ? 0 : Math.PI / 6); return [Math.cos(a) * r, Math.sin(a) * r]; });
/** 盤の上の場所。port = x と z を入れ替える */
const half = (n) => [(n - 1) * .75 + .98, (n - 1) / 2 * S3 + A1 + .2]; // 台の半分の幅と奥行き
const spot = (n, port) => { const m = (n - 1) / 2; return (i) => { const r = Math.floor(i / n), c = i % n, u = (c - m) + (r - m) / 2, w = (r - m) * S3; return port ? [(c - m) * S3, (r - m) + (c - m) / 2] : [u, w]; }; };
/** 辺から d だけ外へ広げたひし形の 4 つの角(左上・右上・右下・左下) */
function rhomb(n, d, port) { const m = (n - 1) / 2, q = (sr, sc) => { /* 辺の線を d だけ外へ出した交点 */ const z = sr * (m * S3 + d), t = sc * (m + d / S3) + z / S3 / 2; return port ? [z, t] : [t, z]; }; const l = [q(-1, -1), q(-1, 1), q(1, 1), q(1, -1)]; return l; }
/** とがった 2 つの角を、軸の向きに lim の所で切る */
const cut = (pts, lim, port) => { const ax = port ? 1 : 0; let P = pts; for (const sg of [1, -1]) { const o = []; P.forEach((a, i) => { const b = P[(i + 1) % P.length], u = a[ax] * sg, w = b[ax] * sg; if (u <= lim) o.push(a); if ((u <= lim) !== (w <= lim)) { const k = (lim - u) / (w - u); o.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]); } }); P = o; } return P; };
const lim = (n, e) => (n - 1) * .75 + .5 + e;
const grain = (g, k, ox = 0, oy = 0, rot = false) => { const p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) { const x = p.getX(i) + p.getY(i) * .3, z = p.getZ(i); u.setXY(i, (rot ? z : x) * k + ox, (rot ? x : z) * k + oy); } return g; };
let SG = null, SM = null;
// 石: 染めた木の六角の駒。上の面に溝を 1 本彫り、角はすれて少し丸い
const stoneGeo = (port) => { const h = .256, hex = (r) => hexPts(r, port), line = SR - .125; return T.merge([
  T.loft(T.rounded(hex(SR), .06, T.sm(4, 2)), [{ y: 0, d: .03, a: -.8 }, { y: .025, d: .004, a: -.3 }, { y: .04, d: 0 }, { y: h - .05, d: 0 }, { y: h - .02, d: .008, a: .5 }, { y: h - .005, d: .028, a: 1.15 }, { y: h, d: .05, a: 1.57 }], { uvs: .55, hole: [hex(line)] }),
  P.inlay([hex(line)], { y: h - .022, uvs: .55 }), T.loft(T.rounded(hex(line - .024), .02, 2), [{ y: h - .022, d: 0 }, { y: h - .008, d: 0 }, { y: h - .002, d: .004, a: .8 }, { y: h, d: .012, a: 1.57 }], { uvs: .55 })]); };
const defs0 = {};
const defOf = (n, port) => defs0[n + (port ? 'p' : '')] || (defs0[n + (port ? 'p' : '')] = {
  name: 'hex' + n + (port ? 'p' : ''), n, phone: 1536, /* 大きさごとに別の場面(同じ名前だと、大きさを変えた時に前のカメラのままになる) */ ink: ['#2b2118', '#463721'], bg: '#c3d0d8', light: { at: [-5.6, 11, -4.8], key: 2.35, color: '#fff2df', fill: .55, sky: '#fff8ee', ground: '#b99b74', env: .46, span: n * .95 + 1.5, soft: 2.8 },
  need() { for (const k of ['walnut', 'maple', 'rosewood', 'hexwood']) T.tex(k); },
  build(sc) {
    P.ground(sc, RT, 'linen', '#c3d0d8'); const wood = (name, rep, color, o = {}) => T.phy(Object.assign({ map: T.tex(name, { rep: [rep, rep] }), color, roughness: .34, clearcoat: .5, clearcoatRoughness: .16 }, o)), wal = wood('walnut', 1, '#c79c80'), rose = wood('rosewood', 1, '#e3b99c', { clearcoat: .6 }), brass = P.brass(), sw = ([x, z]) => (port ? [z, x] : [x, z]);
    // 台: くるみの板と、紫檀の玉ぶち。あいている 2 つの角に丸いくぼみ(左下 = 自分、右上 = 相手)
    const [hw, hd] = half(n), z0 = hd - .26 - WR, x1 = -hw + .26 + WR, x2 = z0 / Math.sqrt(3) - (n - 1) / 2 - (A1 + .2 + WR) / S3, x0 = x1 * .62 + x2 * .38, wells = [1, -1].map((s) => (port ? [-z0 * s, -x0 * s] : [x0 * s, z0 * s])), ring = (r, [cx, cz]) => Array.from({ length: 56 }, (_, i) => { const a = -i / 56 * Math.PI * 2; return [cx + Math.cos(a) * r, cz + Math.sin(a) * r]; });
    const [BW, BD] = port ? [hd, hw] : [hw, hd], e = .13; sc.add(T.mesh(grain(T.loft(T.rounded(T.rectPts((BW - e) * 2 + .04, (BD - e) * 2 + .04), .14, 6), [{ y: -.012, d: 0, a: 1.57 }], { uvs: 1, hole: wells.map((w) => ring(WR + .02, w)) }), .13, .2, .1, !port), wal));
    sc.add(T.mesh(P.moulding((BW - e) * 2, (BD - e) * 2, [[0, -.02], [.004, .016], [.03, .034], [.07, .036], [.104, .016], [.12, -.03], [.124, -.06, 1], [.13, -.075, 1], [.13, RT + .2], [.115, RT + .12, 1], [.09, RT + .1], [.08, RT + .05], [.05, RT]], { r0: .13, r1: .26, seg: 8, uvs: .2 }), rose));
    // くぼみ: 真ちゅうの縁と、まわりに三角の象嵌の輪
    const wellG = T.lathe([[0, -.5], [WR * .62, -.49], [WR * .82, -.4], [WR * .93, -.24], [WR * .97, -.07], [WR * .985, -.02], [WR, -.012]].reverse(), T.sm(72, 48)), wellM = wood('walnut', 1, '#8a6550', { roughness: .5, clearcoat: .2, clearcoatRoughness: .4 }), rimG = T.lathe([[WR + .035, -.012], [WR + .03, .004], [WR + .015, .01], [WR, .004], [WR - .008, -.02]], T.sm(72, 48)), N = 36, ang = (i, r, [cx, cz]) => { const a = i / N * Math.PI * 2; return [cx + Math.cos(a) * r, cz + Math.sin(a) * r]; }, tri = [[], []];
    for (const w of wells) for (let i = 0; i < N; i++) { tri[0].push([ang(i, WR + .052, w), ang(i + 1, WR + .052, w), ang(i + .5, WR + .16, w)]); tri[1].push([ang(i + .5, WR + .16, w), ang(i + 1, WR + .052, w), ang(i + 1.5, WR + .16, w)]); }
    sc.add(T.mesh(P.inlay(tri[0], { y: -.0105, uvs: .8 }), P.lay(wood('maple', 1, '#ffeccc')), { cast: false })); sc.add(T.mesh(P.inlay(tri[1], { y: -.0105, uvs: .8 }), P.lay(wood('walnut', 1, '#5d4030')), { cast: false }));
    // マスを並べる一段高い地板(黒檀)と、ふちの真ちゅうの線
    const poly = (d, l) => cut(rhomb(n, d, port), lim(n, l), port), body = poly(A1 + .012, .32); sc.add(T.mesh(T.loft(T.rounded(body, .02, 2), [{ y: -.02, d: 0 }, { y: .018, d: 0 }, { y: .028, d: .01, a: .8 }, { y: .03, d: .022, a: 1.57 }], { uvs: .4 }), wood('walnut', 1, '#3b271e')));
    { const a = poly(A1 - .032, .273), c = poly(A1 - .012, .294); sc.add(T.mesh(P.inlay(a.map((p, i) => [p, a[(i + 1) % a.length], c[(i + 1) % a.length], c[i]]), { y: .034 }), P.lay(P.brass({ roughness: .34 }), 2), { cast: false })); }
    // 4 つの辺: マスのギザギザにかみ合う染め木。明るい板と暗い板を交互に
    const D = A1 - .042, gp = .022, co = rhomb(n, D, false), m = (n - 1) / 2, cen = (r, c) => [(c - m) + (r - m) / 2, (r - m) * S3], up = (p, q, k) => [p[0] + q[0] * k, p[1] + q[1] * k], tone = [[[], []], [[], []]], dia = [], cc = (P0) => cut(P0.map(sw), lim(n, .262), port);
    [[[1, 0], [0, -1], (i) => cen(0, i)], [[.5, S3], [S3, -.5], (i) => cen(i, n - 1)], [[-1, 0], [0, 1], (i) => cen(n - 1, n - 1 - i)], [[-.5, -S3], [-S3, .5], (i) => cen(n - 1 - i, 0)]].forEach(([u, v, at], k) => {
      const who = (k % 2 === 0) !== port ? 0 : 1, sharp0 = k % 2 === 0, out = (p) => { const h = m * S3 + D - (p[0] * v[0] + p[1] * v[1]); return up(p, v, h); };
      for (let i = 0; i < n; i++) { const C = at(i), ap = up(C, v, CR + gp / S3), val = (s) => up(up(C, u, .5 * s), v, CR / 2 + gp / S3), end = (s, sharp) => { if (sharp) { const q = up(up([0, 0], u, .5 * s), v, CR / 2); return up(C, q, 1 + gp / S3 / CR); } const q = [u[0] * s * .5 + v[0] * S3, u[1] * s * .5 + v[1] * S3]; return up(C, q, .5 + gp); };
        const a = i === 0 ? end(-1, sharp0) : val(-1), b = i === n - 1 ? end(1, !sharp0) : val(1), oa = i === 0 ? co[k] : out(a), ob = i === n - 1 ? co[(k + 1) % 4] : out(b); tone[who][0].push(cc([a, ap, out(ap), oa])); tone[who][1].push(cc([ap, b, ob, out(ap)]));
        if (i < n - 1) { const q = up(b, v, .30); dia.push([up(q, v, -.15), up(q, u, .068), up(q, v, .15), up(q, u, -.068)].map(sw)); } }
    });
    COL.forEach((c, w) => tone[w].forEach((l, k) => sc.add(T.mesh(P.inlay(l.filter((p) => p.length > 2), { y: .031, uvs: .7, turn: k }), P.lay(P.dyed(DYE[w][k], { roughness: .4, clearcoat: .55, clearcoatRoughness: .2 })), { cast: false })))); sc.add(T.mesh(P.inlay(dia, { y: .0315, uvs: .9 }), P.lay(wood('maple', 1, '#fff0d2'), 2), { cast: false }));
    // 六角の寄せ木のマス。3 枚に 1 枚が、桜の 6 枚はぎ
    const xz = spot(n, port), base = T.loft(T.rounded(hexPts(CR - .014, port), .02, 2), [{ y: .02, d: 0 }, { y: .048, d: 0 }, { y: .056, d: .006, a: .8 }, { y: .058, d: .015, a: 1.57 }], { uvs: 1 }), list = [];
    for (let i = 0; i < n * n; i++) { const [x, z] = xz(i), g = base.clone(), r = Math.floor(i / n), c = i % n, dk = (((r - c) % 3) + 3) % 3 === 0, k = Math.floor(T.rnd(i + 5) * 8) + (dk ? 8 : 0), p = g.attributes.position, uv = g.attributes.uv; for (let j = 0; j < p.count; j++) { const [a, b] = sw([p.getX(j), p.getZ(j)]); uv.setXY(j, (a / 1.17 + .5 + k % 4) / 4, 1 - (b / 1.17 + .5 + Math.floor(k / 4)) / 4); } g.translate(x, 0, z); list.push(g); }
    sc.add(T.mesh(T.merge(list), T.phy({ map: T.tex('hexwood', { clamp: true }), color: '#fffaf2', roughness: .34, clearcoat: .5, clearcoatRoughness: .16 })));
    // くぼみの中の石は動かないので、まとめて描く
    SG = stoneGeo(port); SM = COL.map((c) => P.dyed(c, { roughness: .5, clearcoat: .3 })); sc.sg = SG;
    sc.bowls = [-1, 1].map((_, j) => { const w = wells[1 - j], s = j ? 1 : -1, p = V(w[0], -.52, w[1]), g = new THREE.Group(); g.position.copy(p); g.add(T.mesh(wellG, wellM, { at: [0, .52, 0] })); g.add(T.mesh(rimG, brass, { at: [0, .52, 0], cast: false })); const N = 8, im = new THREE.InstancedMesh(SG, SM[0], N), o = new THREE.Object3D(); let k = 0; for (const [c, r, y, a0] of [[4, .6, .13, .3], [3, .47, .41, .1], [1, .02, .69, 0]]) for (let i = 0; i < c; i++) { const a = a0 + i / c * Math.PI * 2 + s; o.position.set(Math.cos(a) * r, y + T.rnd(k + 3) * .02, Math.sin(a) * r); o.rotation.set((T.rnd(k + s) - .5) * .22, T.rnd(k * 3 + s) * 6, (T.rnd(k + 9 + s) - .5) * .22); o.updateMatrix(); im.setMatrixAt(k++, o.matrix); } im.castShadow = im.receiveShadow = true; g.add(im); sc.add(g); return { at: p, im }; });
    sc.ring = T.loft(T.rounded(hexPts(CR - .03, port), .04, 3), [{ y: .057, d: 0 }, { y: .087, d: .01, a: .6 }, { y: .095, d: .035, a: 1.57 }, { y: .095, d: .075, a: 1.57 }, { y: .062, d: .09 }], { cap: false }); sc.gold = P.gold(); sc.dot = T.flat(.17, .17);
  },
  view({ sc }) { const [hw, hd] = half(n), [X, Z] = port ? [hd, hw] : [hw, hd]; return { pitch: 1.36, fov: 16, pts: [[-X, 0, -Z], [X, 0, -Z], [-X, 0, Z], [X, 0, Z], [-X, RT, Z], [X, RT, Z]], pad: [.002, .004, .002, .004], key: String(port) + n }; },
  cell(ray, t, on, cx, cy) { const p = on(cx, cy, .04); if (!p) return null; let b = null, bd = CR * CR; for (let i = 0; i < n * n; i++) { const [x, z] = t.xz(i), d = (x - p.x) ** 2 + (z - p.z) ** 2; if (d < bd) { bd = d; b = i; } } return b == null ? null : 'i' + b; },
  hover(k, t) { const [x, z] = t.xz(+k.slice(1)), g = P.ghost(SG, SM[t.turn], 'hex' + t.turn); g.position.set(x, TY, z); return g; },
});
/** 勝ったつながりを、始めの辺に近い順に並べる(つながりの上を 1 歩ずつ) */
function order(win, n, red) { const W = new Set(win), side = (i) => (red ? i < n : i % n === 0), out = [], seen = new Set(); let q = win.filter(side); q.forEach((i) => seen.add(i)); while (q.length) { out.push(q); const nx = []; for (const i of q) { const r = Math.floor(i / n), c = i % n; for (const [a, b] of [[0, 1], [0, -1], [1, 0], [-1, 0], [1, -1], [-1, 1]]) { const R = r + a, C = c + b, j = R * n + C; if (R >= 0 && R < n && C >= 0 && C < n && W.has(j) && !seen.has(j)) { seen.add(j); nx.push(j); } } } q = nx; } return out; }
export function render(b, A) {
  const port = window.MOBUI.upright(), n = b.n, def = defOf(n, port), t = T.show(def, A); if (!t) return false; window.BOARDKIT.pair(A, '赤(上下)', '#C8463C', '青(左右)', '#3F78C4');
  t.turn = Math.max(0, A.view.toMove); t.flip = A.turned; const base = spot(n, port), xz = t.xz = (i) => base(t.flip ? n * n - 1 - i : i), me = Math.max(0, A.mySeat), mine = (s) => (s === me ? 1 : 0); for (const s of [0, 1]) t.bowls[mine(s)].im.material = SM[s];
  const st = t.state, fresh = st && st.h === A.handle, added = fresh ? b.cells.map((v, i) => (v && !st.cells[i] ? i : -1)).filter((i) => i >= 0) : [], moved = fresh && added.length === 1 && added[0] === b.last, now = performance.now(), sp = A.speed; let end = 0, land = 0;
  const w = new Map(); b.cells.forEach((v, i) => { if (!v) return; const [x, z] = xz(i); w.set('c' + i, { key: 's' + v, cell: null, make: () => t.piece(T.mesh(SG, SM[v - 1]), '', { foot: 1.02, blobOp: .5 }), pose: { p: V(x, TY, z), q: T.yaw(0), floor: TY } }); });
  T.sync(t, w, { fresh, speed: sp, reduce: A.reduce, plan: !fresh || A.reduce ? null : (c) => {
    if (moved) { const s = b.cells[b.last] - 1, o = t.bowls[mine(s)], h = c.need('c' + b.last), p = c.make('c' + b.last, h); t.put(p, { p: o.at.clone().add(V(0, .75, 0)), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(.25, 1.1, -.2)) }); land = end = t.go(p, h.pose, { at: now, dur: 470 * sp, hop: 1.5 }); }
    // 待った: 石を鉢へ返す
    for (const p of [...c.left]) { c.left.delete(p); const o = t.bowls[mine(+p.key[1] - 1)]; p.slot = null; end = Math.max(end, t.go(p, { p: o.at.clone().add(V(0, .6, 0)), q: T.yaw(1) }, { at: now, dur: 420 * sp, hop: 1.4, ease: 'fly', land: (z) => { t.drop(z); K.clack('wood', .3, 1.2); } })); }
  } });
  if (moved && !A.reduce) A.land((land - now) / sp - 15);
  const M = []; if (b.last >= 0 && b.cells[b.last]) { const [x, z] = xz(b.last), m = T.mark('can', V(x, TY + .259, z), { shape: 'spot', r: .085, color: '#fff6e2', op: .95 }); if (moved && !A.reduce) { m.visible = false; } t.dot = m; M.push(m); }
  t.fx = null; const fx = []; if (moved && !A.reduce) { const m = t.dot, la = land; fx.push((q) => { m.visible = q >= la; return q < la; }); }
  if ((b.win || []).length) { const lv = order(b.win, n, b.cells[b.win[0]] === 1), k = A.handle + ':' + b.win.join(), first = t.won !== k && !A.reduce && fresh; t.won = k; const T0 = Math.max(now, land) + 120 * sp, gap = Math.min(110, 1100 / lv.length) * sp;
    lv.forEach((l, j) => l.forEach((i) => { const [x, z] = xz(i), g = new THREE.Group(), r = T.mesh(t.ring, t.gold, { cast: false }); g.add(r); g.position.set(x, 0, z); M.push(g); if (!first) return; g.visible = false; const p = [...t.pieces.values()].find((q) => q.slot === 'c' + i), a = T0 + j * gap; if (p) t.go(p, p.home, { at: a, dur: 420 * sp, hop: .85, ease: 'plain' }); fx.push((q) => { const u = (q - a - 190 * sp) / (260 * sp); g.visible = u > 0; const s = 1 + .22 * Math.max(0, 1 - Math.max(0, u)); r.scale.set(s, 1, s); return u < 1; }); }));
    if (first) { lv.forEach((l, j) => A.sfx('PEG', (T0 - now + j * gap) / sp + 40, { volume: .55, rate: .9 + j * .05 })); end = Math.max(end, T0 + lv.length * gap + 650 * sp); } }
  if (fx.length) t.fx = (q) => fx.map((f) => f(q)).some(Boolean);
  t.setMarks(M); if (end > now && !A.reduce) A.anim((end - now) / sp + 40); t.state = { h: A.handle, cells: b.cells.slice() };
  const legal = new Set(A.view.human ? A.view.legal : []); let html = ''; for (let i = 0; i < n * n; i++) { const [x, z] = xz(i); html += T.hit(`data-i="${i}"`, [x, 0, z, port ? S3 : 1, port ? 1 : S3], legal.has(i), `${Math.floor(i / n) + 1}-${i % n + 1}`); }
  T.board(t, A, html, (d) => { if (d.i != null && legal.has(+d.i)) A.play(+d.i); }); return true;
}
export const defs = () => [defOf(9, false)];
