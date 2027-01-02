/* クアルトの場面(2026-12-29 作り直し): 寄せ木の盤(素材 quarto.webp: くるみの輪と、桜 2 色の星)に、真ちゅうの縁と藍のフェルトのくぼみが 16。枠には丸と四角の象嵌。
 * 駒は、上の面に木口の年輪、すそに象嵌の帯。穴のある駒は真ちゅうの口金、無い駒は丸い山(四角は四つの面)。残りの駒は、フェルトを張った台に、渡された駒は手前(相手は奥)の丸い台に立つ。
 * 駒の番号 0〜15 の 4 ビット: 1 = 濃い木、2 = 高い、4 = 四角い、8 = 上に穴。マスの間 = 1.12、盤の上の面が y = 0。 */
import * as T from './table3d.mjs';
import * as P from './t3-parts.mjs';
const { THREE, V } = T;
const S = 1.12, B = 2.56, TY = -.52, RT = TY + .13, CT = TY + .11, HR = .455, HD = .085, HT = 1.36, HS = .74, PR = .305, PH = .272;
const cellXZ = (i) => [((i & 3) - 1.5) * S, ((i >> 2) - 1.5) * S];
let G = null, M = null;
/** 上を向いた面は真上から、横の面は木目が縦になるように貼る(旋盤の形は、そのままだと真ん中に放射の模様が出る) */
const wrap = (g, k, ku = .9) => { const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv; for (let i = 0; i < p.count; i++) if (Math.abs(n.getY(i)) > .6) u.setXY(i, p.getX(i) * k + .5, p.getZ(i) * k + .5); else u.setXY(i, Math.atan2(p.getZ(i), p.getX(i)) / 6.283 * ku, p.getY(i) * .45); return g; };
/** 形: side = 胴、top = 木口の面、band = すその帯、rim = 穴の口金 */
function geoOf(id) {
  const k = id >> 1; if (G[k]) return G[k]; const h = id & 2 ? HT : HS, hole = id & 8, r0 = .148, hd = .36, b = .03, q = [0, .35, .7, 1].map((t) => [Math.cos(t * Math.PI / 2) * b, Math.sin(t * Math.PI / 2) * b]), y0 = .13, y1 = .2; let side, top, band;
  const sqr = (d) => T.rounded(T.rectPts(PH * 2, PH * 2), .045, 5);
  if (id & 4) {
    side = T.loft(sqr(), [{ y: 0, d: .02, a: -.6 }, { y: .02, d: 0 }, ...q.map(([c, s], i) => ({ y: h - b + s, d: b - c, a: i / 3 * Math.PI / 2 }))], { uvs: .42, cap: false }); band = T.loft(sqr(), [{ y: y0, d: 0 }, { y: y0 + .006, d: -.004 }, { y: y1 - .006, d: -.004 }, { y: y1, d: 0 }], { uvs: .4, cap: false }); const w = PH - b;
    if (hole) top = T.loft(T.rounded(T.rectPts(w * 2, w * 2), .016, 4), [{ y: h, d: 0, a: 1.57 }], { uvs: 1.4, hole: [T.circlePts(r0 + .012, T.sm(36, 24)).map((p) => [p[0], p[1]])] });
    else { const pos = [], nor = [], uv = [], c = [[-w, -w], [w, -w], [w, w], [-w, w]], H = .055; for (let i = 0; i < 4; i++) { const [A, B2] = [c[i], c[(i + 1) % 4]], n = V((A[0] + B2[0]) / 2, 0, (A[1] + B2[1]) / 2).normalize().multiplyScalar(H).setY(w).normalize(); for (const [x, y, z] of [[A[0], h, A[1]], [0, h + H, 0], [B2[0], h, B2[1]]]) { pos.push(x, y, z); nor.push(n.x, n.y, n.z); uv.push(x * 1.4 + .5, z * 1.4 + .5); } } top = new THREE.BufferGeometry(); top.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); top.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); top.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); }
  } else {
    side = T.lathe([[PR - .02, 0], [PR, .02], ...q.map(([c, s]) => [PR - b + c, h - b + s])], T.sm(56, 32)); band = T.lathe([[PR, y0], [PR + .004, y0 + .006], [PR + .004, y1 - .006], [PR, y1]], T.sm(56, 32)); const w = PR - b;
    top = wrap(hole ? T.lathe([[w, h], [w - .0005, h], [r0 + .012, h]], T.sm(48, 32)) : T.lathe(Array.from({ length: T.sm(8, 5) + 1 }, (_, i) => { const t = i / T.sm(8, 5) * Math.PI / 2; return [Math.cos(t) * w, h + Math.sin(t) * .06]; }), T.sm(48, 32)), 1.4); if (hole) { const n = top.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0); }
    const uv = side.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * .8, side.attributes.position.getY(i) * .42);
  }
  const well = hole ? T.lathe([[r0 - .012, h - .02], [r0 - .013, h - hd], [0, h - hd]], T.sm(32, 22)) : null, rim = hole ? T.lathe([[r0 + .016, h - .002], [r0 + .012, h + .012], [r0, h + .016], [r0 - .01, h + .01], [r0 - .012, h - .03]], T.sm(40, 24)) : null;
  const all = T.merge([side, top, ...(rim ? [rim] : [])]); return (G[k] = { side, top, band, well, rim, all });
}
const pieceMesh = (id) => { const g = new THREE.Group(), q = geoOf(id), m = M[id & 1]; T.mesh(q.side, m.side, { parent: g }); T.mesh(q.top, m.top, { parent: g }); T.mesh(q.band, m.band, { parent: g, cast: false }); if (q.rim) { T.mesh(q.rim, M.brass, { parent: g, cast: false }); T.mesh(q.well, m.well, { parent: g, cast: false }); } return g; };
/** 残りの駒の置き場。横長: 左の台に明るい木、右の台に濃い木(外の列が高い駒)。縦長: 手前の 1 枚の台に 2 列 */
function rackAt(id, port) { const dark = id & 1, tall = id & 2, k = (id >> 2) & 3; if (port) return V((dark ? .33 + k * .66 : -.33 - (3 - k) * .66), RT, B + (tall ? 2.3 : 3.14)); return V((dark ? 1 : -1) * (B + (tall ? 1.83 : .83)), RT, (k - 1.5) * S * .98); }
const dishAt = (mine, port) => V(0, CT, (mine ? 1 : -1) * (B + (port ? .7 : .82)));

const def = {
  name: 'quarto', phone: 1536, ink: ['#2b2118', '#463721'], bg: '#e6ddcb', light: { at: [-5.4, 10.5, 5.2], key: 2.35, color: '#fff4e2', fill: .6, ground: '#d6ab7a', env: .5, span: 8, soft: 2.4 },
  need() { for (const k of ['walnut', 'maple', 'rosewood', 'quarto', 'endgrain', 'felt']) T.tex(k); T.tex('felt-n', { color: false, rep: [1.6, 1.6] }); },
  build(sc) {
    P.ground(sc, TY, 'linen', '#e6ddcb'); G = {}; const w = (name, rep, color, o = {}) => T.phy(Object.assign({ map: T.tex(name, { rep: [rep, rep] }), color, roughness: .36, clearcoat: .4, clearcoatRoughness: .18 }, o)), end = T.tex('endgrain'), brass = P.brass();
    M = [{ side: w('maple', 1, '#fff4de'), top: T.phy({ map: end, color: '#fffaf0', roughness: .42, clearcoat: .3, clearcoatRoughness: .2 }), band: w('walnut', 1, '#7a5644'), well: T.std({ map: T.tex('maple'), color: '#a88a64', roughness: .8 }) }, { side: w('walnut', 1, '#7d5442', { clearcoat: .55, clearcoatRoughness: .12 }), top: T.phy({ map: end, color: '#7a4a34', roughness: .36, clearcoat: .5, clearcoatRoughness: .14 }), band: w('maple', 1, '#fff1d8'), well: T.std({ map: T.tex('walnut'), color: '#4a3026', roughness: .8 }) }]; M.brass = brass;
    const rose = w('rosewood', 1, '#e3b99c', { roughness: .32, clearcoat: .6, clearcoatRoughness: .14 }), felt = T.std({ map: T.tex('felt', { rep: [1.6, 1.6] }), normalMap: T.tex('felt-n', { color: false, rep: [1.6, 1.6] }), color: '#3a66a4', roughness: .95, envMapIntensity: .35 });
    // 盤: 寄せ木の面(くぼみ 16)と、紫檀の枠
    const I = 2.26, o = T.rounded(T.rectPts(I * 2, I * 2), .002, 1), holes = []; for (let i = 0; i < 16; i++) { const [x, z] = cellXZ(i); holes.push(T.circlePts(HR + .018, 48).map((p) => [p[0] + x, p[1] + z])); }
    const face = T.loft(o, [{ y: 0, d: 0, a: 1.57 }], { hole: holes }), fu = face.attributes.uv, fp = face.attributes.position; for (let i = 0; i < fu.count; i++) fu.setXY(i, fp.getX(i) / (I * 2) + .5, .5 - fp.getZ(i) / (I * 2)); sc.add(T.mesh(face, T.phy({ map: T.tex('quarto', { clamp: true }), color: '#fffaf2', roughness: .32, clearcoat: .55, clearcoatRoughness: .14 })));
    const f = .02, prof = [[0, -.03], [0, f], [.01, f + .012], [.03, f + .012], [.04, f, 1], [.215, f, 1], [.226, f + .016], [.25, f + .026], [.274, f + .012], [.286, f - .03, 1], [.294, f - .05, 1], [.316, f - .07], [.336, f - .12], [.34, f - .2], [.34, TY + .16], [.33, TY + .1], [.30, TY + .06, 1], [.30, TY, 1]].map(([a, y, c]) => [a - .04, y, c]); sc.add(T.mesh(P.moulding(I * 2 + .08, I * 2 + .08, prof, { r0: .02, r1: .26, seg: 10, uvs: .24 }), rose));
    // 枠の象嵌: 丸と四角(駒の形)が 1 つおき。間は真ちゅうの線
    const c0 = I + .1275, n = 27, st = c0 * 2 / n, sq = [], ci = [], cx = []; for (let e = 0; e < 4; e++) for (let i = 0; i < n; i++) { const a = -c0 + i * st, [x, z] = [[a, -c0], [c0, a], [-a, c0], [-c0, -a]][e]; if (i % 2) ci.push(T.circlePts(.046, 24).map((p) => [p[0] + x, p[1] + z])); else (e + i) % 1 || sq.push([[x - .042, z - .042], [x + .042, z - .042], [x + .042, z + .042], [x - .042, z + .042]]); }
    for (const [l, m] of [[sq, w('maple', 1, '#d28f55')], [ci, w('maple', 1, '#fff4de')], [cx, null]]) if (m) sc.add(T.mesh(P.inlay(l, { y: f + .001, uvs: .8 }), P.lay(m), { cast: false }));
    for (const q of [.012, .182]) sc.add(T.mesh(P.moulding(I * 2 + .08, I * 2 + .08, [[q - .002, f + .001], [q + .001, f + .005], [q + .008, f + .005], [q + .011, f + .001]], { r0: .02, r1: .02, seg: 4 }), brass, { cast: false }));
    // くぼみ: 真ちゅうの縁・木の壁・藍のフェルト
    const rim = T.lathe([[HR + .034, .0], [HR + .03, .012], [HR + .018, .017], [HR + .006, .012], [HR, -.004], [HR - .001, -.02]], T.sm(56, 36)), wall = T.lathe([[HR, -.018], [HR - .003, -HD]], T.sm(48, 32)), fl = P.inlay([T.circlePts(HR - .002, 48).map((p) => [p[0], p[1]])], { y: -HD, uvs: .5 }), at = [...Array(16).keys()].map(cellXZ), put = (g) => T.merge(at.map(([x, z], i) => { const c = g.clone(); c.translate(x, 0, z); if (g === fl) { const u = c.attributes.uv; for (let k = 0; k < u.count; k++) u.setXY(k, u.getX(k) + i * .37, u.getY(k) + i * .23); } return c; }));
    sc.add(T.mesh(put(rim), brass, { cast: false })); sc.add(T.mesh(put(wall), w('walnut', 1, '#6b4a3a'), { cast: false })); sc.add(T.mesh(put(fl), felt, { cast: false }));
    // 残りの駒の台: 紫檀の額ぶちに、藍のフェルト
    const tray = (w1, d1) => { const g = new THREE.Group(), e = .15, a = w1 - e * 2, b = d1 - e * 2; T.mesh(P.moulding(a, b, [[0, RT - .02], [0, RT + .02], [.012, RT + .045], [.04, RT + .055], [.07, RT + .04], [.08, RT + .015, 1], [.105, RT + .005, 1], [.13, RT - .02], [.145, TY + .05], [.13, TY]], { r0: .06, r1: .2, seg: 8, uvs: .3 }), rose, { parent: g }); T.mesh(P.moulding(a, b, [[.082, RT + .013], [.086, RT + .021], [.098, RT + .019], [.102, RT + .008]], { r0: .1, r1: .1, seg: 6 }), brass, { parent: g, cast: false }); const m = T.flat(a + .02, b + .02), u = m.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * a * .5, u.getY(i) * b * .5); T.mesh(m, felt, { parent: g, cast: false, at: [0, RT, 0] }); sc.add(g); return g; };
    sc.wide = [-1, 1].map((s) => { const g = tray(2.06, S * 4 + .34); g.position.set(s * (B + 1.33), 0, 0); return g; }); { const g = tray(5.62, 1.86); g.position.set(0, 0, B + 2.72); sc.tall = g; }
    // 渡す駒の台: ろくろで引いた皿
    const dish = wrap(T.lathe(T.curve([[0, 0, 1], [.58, 0, 1], [.63, .02], [.655, .06], [.65, .1], [.62, .128], [.585, .13], [.56, .118, 1], [.5, .112]], 5), 64), .8), dr = T.lathe([[.575, .127], [.57, .137], [.555, .137], [.548, .12]], 56), df = P.inlay([T.circlePts(.555, 48).map((p) => [p[0], p[1]])], { y: .11, uvs: .5 });
    sc.dish = [0, 1].map(() => { const g = new THREE.Group(); T.mesh(dish, rose, { parent: g }); T.mesh(dr, brass, { parent: g, cast: false }); T.mesh(df, felt, { parent: g, cast: false }); sc.add(g); return g; });
  },
  view({ port }) { const p = [[-B, 0, -B], [B, 0, -B], [-B, TY, B], [B, TY, B]]; if (port) return { pitch: 1.04, fov: 20, pts: [...p, [-2.82, TY, B + 3.62], [2.82, TY, B + 3.62], [0, 1.0, -B - .74], [-1, HT * .6, -B - .3], [1, HT * .6, -B - .3]], pad: [.004, .01, .008, .01], key: 'p' }; const x = B + 2.36; return { pitch: .98, fov: 18, pts: [...p, [-x, TY, B - .1], [x, TY, B - .1], [-x, RT + HT, -B + .2], [x, RT + HT, -B + .2], [0, TY, B + 1.42], [0, CT + HT, -B - .82]], pad: [.0, .006, .01, .006], key: 'w' }; },
  cell(ray, t, on, cx, cy) {
    let p = on(cx, cy, 0); if (!p) return null; if (Math.abs(p.x) < B && Math.abs(p.z) < B) { const c = Math.floor(p.x / S + 2), r = Math.floor(p.z / S + 2); return c < 0 || c > 3 || r < 0 || r > 3 ? null : 'c' + (r * 4 + c); }
    p = on(cx, cy, RT + .2); let k = null, bd = .5; for (let i = 0; i < 16; i++) { const q = rackAt(i, t.port), d = Math.hypot(p.x - q.x, p.z - q.z); if (d < bd) { bd = d; k = 'r' + i; } } return k;
  },
  hover(k, t) {
    const i = +k.slice(1); if (k[0] === 'r') { const p = rackAt(i, t.port); return T.mark('hover', p.setY(RT + .012), { shape: 'spot', r: .45 }); } if (k[0] !== 'c' || t.b.chosenPiece < 0) return null;
    const [x, z] = cellXZ(i), g = new THREE.Group(); g.add(T.mark('hover', V(x, .008, z), { shape: 'spot', r: HR + .1 })); if (!t.dragging3) { const id = t.b.chosenPiece, m = P.ghost(geoOf(id).all, M[id & 1].side, 'q' + (id & 1)); m.position.set(x, -HD, z); g.add(m); } return g;
  },
};
export function render(b, A) {
  const t = T.show(def, A); if (!t) return false; const Q = window.TWELVE; Q.prep(b, A); t.b = b; const port = t.port, me = b.me >= 0 ? b.me : A.mySeat, legal = A.legal, placing = b.phase === 'place' && b.chosenPiece >= 0;
  t.wide.forEach((g) => { g.visible = !port; }); t.tall.visible = port; [0, 1].forEach((m) => t.dish[m].position.copy(dishAt(m, port)).setY(TY));
  const mk = (id) => () => t.piece(pieceMesh(id), '', { foot: .98, blobOp: .55 });
  const wants = (b) => { const w = new Map(); for (let id = 0; id < 16; id++) { const c = b.board.indexOf(id); let pose, cell = null; if (c >= 0) { const [x, z] = cellXZ(c); pose = { p: V(x, -HD, z), floor: -HD }; } else if (id === b.chosenPiece && !(c >= 0)) { pose = { p: dishAt(b.turn === me, port), floor: CT + .004 }; cell = 'x'; } else if (b.usedMask & (1 << id)) continue; else { pose = { p: rackAt(id, port), floor: RT }; cell = 'r' + id; } pose.q = T.yaw(0); w.set('q' + id, { key: 'q' + id, pose, cell, make: mk(id) }); } return w; };
  const st = t.state, fresh = st && st.h === A.handle && t.pieces.size > 0 && st.port === port, moved = fresh && A.view.moves === st.mv + 1, now = performance.now(), sp = A.speed; let end = 0;
  // 動いた駒は 1 つだけ(台へ渡す / 盤へ置く)。ほかはそのまま
  let mover = -1; if (moved) mover = b.phase === 'place' ? b.chosenPiece : b.lastCell >= 0 && st.b.board[b.lastCell] < 0 ? b.board[b.lastCell] : b.chosenPiece; const want = wants(b); let hold = null; if (mover >= 0) { hold = want.get('q' + mover); const p = [...t.pieces.values()].find((q) => q.slot === 'q' + mover); if (p && hold && !A.reduce) { t.finish(); p.key = 'moving'; } else hold = null; }
  T.sync(t, want, { fresh, speed: sp, reduce: A.reduce, plan: !hold ? null : (c) => { const p = c.take('q' + mover), w = c.need('q' + mover); if (!p || !w) return; c.adopt(p, 'q' + mover, w); const far = Math.hypot(p.g.position.x - w.pose.p.x, p.g.position.z - w.pose.p.z); end = t.go(p, w.pose, { at: now, dur: (st.dragged ? 170 : 360 + far * 30) * sp, hop: st.dragged ? .06 : 1.25 }); } });
  if (end) { A.anim((end - now) / sp + 50); A.land(Math.max(0, (end - now) / sp - 25)); }
  const Mk = []; if (b.lastCell >= 0) { const [x, z] = cellXZ(b.lastCell); Mk.push(T.mark('last', V(x, .008, z), { shape: 'spot', r: HR + .1, thin: .115 })); }
  if (placing && A.canPlay) { const p = dishAt(b.turn === me, port); Mk.push(T.mark('able', V(p.x, CT + .012, p.z), { shape: 'spot', r: .53, ring: true, thin: .09, color: '#35cfe8', op: 1 })); }
  t.fx = null; if (b.winLine && b.winLine.length) { // そろった 4 つ: 端から順にはねて、金の輪が残る
    const l = b.winLine, k = A.handle + ':' + l.join(), first = t.won !== k && !A.reduce; t.won = k; const T0 = Math.max(now, end) + 120 * sp, rs = l.map((i) => { const [x, z] = cellXZ(i), m = T.mark('win', V(x, .012, z), { shape: 'spot', r: HR + .12 }); Mk.push(m); return m; });
    if (first) { A.anim((T0 - now) / sp + 1350); l.forEach((i, n) => { const p = [...t.pieces.values()].find((q) => q.slot === 'q' + b.board[i]); if (p) t.go(p, p.home, { at: T0 + n * 140 * sp, dur: 460 * sp, hop: .85, ease: 'plain' }); rs[n].visible = false; }); t.fx = (tn) => { let live = false; rs.forEach((m, n) => { const u = (tn - T0) / (140 * sp) - n - 2; m.visible = u > 0; if (u < 1) live = true; }); return live; }; }
  }
  t.setMarks(Mk, end); t.state = { h: A.handle, mv: A.view.moves, b, me, port, dragged: false };
  let html = ''; for (let i = 0; i < 16; i++) { const [x, z] = cellXZ(i), on = placing && legal.has(i); html += T.hit(`data-quarto-cell="${i}"${on ? ` data-m="${i}"` : ''}`, [x, 0, z, S, S], on, `${(i >> 2) + 1}行${(i & 3) + 1}列` + (b.board[i] < 0 ? '・空きマス' : '・' + Q.qName(b.board[i]))); }
  for (let i = 0; i < 16; i++) if (!(b.usedMask & (1 << i)) && i !== b.chosenPiece) { const p = rackAt(i, port), on = b.phase === 'pick' && legal.has(i); html += T.hit(`data-quarto-rack="${i}"${on ? ` data-m="${i}"` : ''}`, [p.x, p.y, p.z, .66, .66, i & 2 ? HT : HS], on, Q.qName(i) + 'を渡す'); }
  if (b.chosenPiece >= 0) { const p = dishAt(b.turn === me, port); html += T.hit('data-quarto-chosen="1"', [p.x, p.y, p.z, .7, .7, b.chosenPiece & 2 ? HT : HS], placing && A.canPlay, '渡された駒・' + Q.qName(b.chosenPiece)); }
  const drag = A.canPlay ? { lift: .5, can: (k) => k === 'x' && placing, ok: (k, to) => to[0] === 'c' && legal.has(+to.slice(1)), start: () => { t.dragging3 = true; }, cellAt: (p, t) => { const c = Math.floor(p.x / S + 2), r = Math.floor(p.z / S + 2); return c < 0 || c > 3 || r < 0 || r > 3 ? null : 'c' + (r * 4 + c); }, drop: (k, to) => { t.dragging3 = false; t.state.dragged = true; A.play(+to.slice(1)); return true; }, cancel: () => { t.dragging3 = false; } } : null;
  T.board(t, A, html, (d) => { if (A.canPlay && d.m != null && legal.has(+d.m)) A.play(+d.m); }, { drag, keyOf: (d) => (d.quartoCell != null ? 'c' + d.quartoCell : d.quartoRack != null ? 'r' + d.quartoRack : 'x') }); Q.acts(b, A); return true;
}
export const defs = () => [def];
